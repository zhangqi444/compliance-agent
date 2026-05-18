// SecureFrame portal automation helpers.
//
// Requires:
//   - launcher.js running (provides the CDP endpoint at http://localhost:9333)
//   - User already logged into SF in the launched Chromium window
//
// Usage in your own scripts:
//   const lib = require('./lib');
//   const { page, browser } = await lib.connect();
//   const fields = await lib.inspectForm(page);
//   await lib.fillSimple(page, 'description', 'My company description');
//   await lib.fillAntdSelect(page, 'entityType', 'C Corporation');
//   const { ok, toasts, errors } = await lib.clickSave(page);
//   await lib.disconnect(browser);

const { chromium } = require('playwright');

const DEFAULT_CDP_URL = 'http://localhost:9333';

// ── Connection ─────────────────────────────────────────────────────────────

/**
 * Connect to a launched Chromium via CDP. Returns { browser, context, page }.
 * Disconnect does NOT kill the browser — that stays alive for other scripts.
 */
async function connect(cdpUrl = DEFAULT_CDP_URL) {
  const browser = await chromium.connectOverCDP(cdpUrl);
  const contexts = browser.contexts();
  if (contexts.length === 0) throw new Error('no browser contexts available');
  const context = contexts[0];
  const pages = context.pages();
  if (pages.length === 0) throw new Error('no pages available');
  return { browser, context, page: pages[0] };
}

async function disconnect(browser) {
  // browser.close() on a CDP-connected browser disconnects without killing the browser process.
  await browser.close().catch(() => {});
}

// ── Auth verification ──────────────────────────────────────────────────────

/**
 * Check whether the current page is authenticated SF (not the login screen).
 * Returns { authenticated, url, sessionUserId }.
 */
async function verifyAuth(page) {
  const state = await page.evaluate(() => ({
    url: location.href,
    onLogin: /\/login/.test(location.href),
    sessionUserId: window.sessionStorage.getItem('CURRENT_COMPANY_USER'),
  }));
  return {
    authenticated:
      !state.onLogin && state.sessionUserId && state.sessionUserId !== 'undefined',
    ...state,
  };
}

// ── Form inspection ────────────────────────────────────────────────────────

/**
 * Dump all visible form fields with labels, ids, and current values.
 * Useful for figuring out what to fill before writing a fill script.
 */
async function inspectForm(page) {
  return page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('input, textarea, select'));
    return all
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && el.type !== 'hidden';
      })
      .map((el) => {
        let label = '';
        if (el.id) {
          const lbl = document.querySelector(`label[for="${el.id}"]`);
          if (lbl) label = lbl.textContent.trim();
        }
        if (!label) {
          const closestLabel = el.closest('label');
          if (closestLabel) label = closestLabel.textContent.trim();
        }
        if (!label) {
          let p = el.parentElement;
          for (let i = 0; i < 3 && p && !label; i++) {
            const lbl = p.querySelector('label, [class*="label" i]');
            if (lbl && !lbl.contains(el)) label = lbl.textContent.trim();
            p = p.parentElement;
          }
        }
        if (!label) label = el.placeholder || el.name || el.id || '(no label)';

        return {
          type: el.type || el.tagName.toLowerCase(),
          label: label.slice(0, 80),
          id: el.id || null,
          name: el.name || null,
          placeholder: el.placeholder || null,
          required: el.required || el.getAttribute('aria-required') === 'true',
          currentValue: el.type === 'password' ? '[hidden]' : (el.value || '').slice(0, 100),
          disabled: el.disabled,
        };
      });
  });
}

// ── Field filling ──────────────────────────────────────────────────────────

/**
 * Fill a simple text / textarea / email / url input via Playwright's .fill()
 * (which triggers React's onChange properly).
 *
 * Returns { status: 'filled' | 'skip' | 'mismatch' | 'error', readBack, reason }.
 * Skips if the field is already filled (does NOT overwrite).
 */
async function fillSimple(page, fieldId, value, { overwrite = false } = {}) {
  try {
    const locator = page.locator(`#${fieldId}`);
    if ((await locator.count()) === 0) {
      return { status: 'skip', reason: 'not found' };
    }
    const current = await locator.inputValue().catch(() => '');
    if (!overwrite && current && current.trim().length > 0) {
      return { status: 'skip', reason: `already filled: "${current.slice(0, 40)}"` };
    }
    await locator.fill(value);
    await locator.evaluate((el) => el.blur());
    const after = await locator.inputValue().catch(() => '');
    return {
      status: after === value ? 'filled' : 'mismatch',
      wrote: value,
      readBack: after,
    };
  } catch (e) {
    return { status: 'error', message: e.message.slice(0, 120) };
  }
}

/**
 * Fill an Ant Design Select combobox. SF's portal uses these heavily.
 *
 * CAVEAT — this pattern is UNRELIABLE. Symptoms of partial fill:
 *   - .ant-select-selection-item visually shows the value
 *   - But document.getElementById(inputId).value is still empty
 *   - And a Save attempt fires a "Required" validation error
 *
 * Verify by attempting a Save and checking for validation errors. If the
 * Save fails on the field, fall back to asking the user to click it manually.
 *
 * Returns { status, readBack, attemptedOption, visibleOptions }.
 */
async function fillAntdSelect(page, inputId, exactOptionText, { searchText = null } = {}) {
  try {
    // Find the .ant-select wrapper
    const wrapperHandle = await page.evaluateHandle((id) => {
      const input = document.getElementById(id);
      return input ? input.closest('.ant-select') : null;
    }, inputId);

    const wrapper = wrapperHandle.asElement();
    if (!wrapper) return { status: 'no-wrapper-found' };

    // Skip if already correct
    const currentSelection = await wrapper.evaluate((w) => {
      const item = w.querySelector('.ant-select-selection-item');
      return item ? item.textContent.trim() : null;
    });
    if (currentSelection === exactOptionText) {
      return { status: 'already-correct', value: currentSelection };
    }

    // Scroll into view + click selector (force bypasses Castle overlay)
    await wrapper.scrollIntoViewIfNeeded();
    const selector = await wrapper.$('.ant-select-selector');
    await selector.click({ force: true });
    await page.waitForTimeout(500);

    // Clear any existing search text + type
    await page.keyboard.press('Meta+A').catch(() => {});
    await page.keyboard.press('Backspace').catch(() => {});
    await page.keyboard.type(searchText || exactOptionText, { delay: 40 });
    await page.waitForTimeout(700);

    // Click the matching option (Playwright locator click, not JS click —
    // JS click fires synthetic events that React Select sometimes ignores)
    const optionLocator = page
      .locator(`.ant-select-item-option:has-text("${exactOptionText}")`)
      .first();
    await optionLocator.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null);
    await optionLocator.click({ force: true });
    await page.waitForTimeout(600);

    // Commit
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(300);

    const after = await page.evaluate((id) => {
      const input = document.getElementById(id);
      const wrap = input?.closest('.ant-select');
      const item = wrap?.querySelector('.ant-select-selection-item');
      return item ? item.textContent.trim() : null;
    }, inputId);

    return {
      status: after === exactOptionText ? 'filled-visible' : 'mismatch',
      readBack: after,
      caveat: 'verify via Save attempt — visible state may not equal form state',
    };
  } catch (e) {
    return { status: 'error', message: e.message.slice(0, 120) };
  }
}

// ── Save + verify ──────────────────────────────────────────────────────────

/**
 * Click the Save button, wait for toast / errors, return result.
 *
 * Castle's invisible overlay intercepts normal clicks — uses force:true.
 * If that fails, falls back to JS .click() via evaluate.
 *
 * Returns { ok, clickResult, toasts, errors, apiResponses, consoleErrors }.
 */
async function clickSave(page, { saveButtonText = 'Save', timeoutMs = 4000 } = {}) {
  const apiResponses = [];
  const consoleErrors = [];

  const onResponse = (r) => {
    const u = r.url();
    if (/secureframe\.com\/(api|graphql)/.test(u)) {
      apiResponses.push({ url: u.slice(0, 100), status: r.status() });
    }
  };
  const onConsole = (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 120));
  };
  page.on('response', onResponse);
  page.on('console', onConsole);

  let clickResult;
  try {
    const btn = page
      .locator(`button:has-text("${saveButtonText}")`)
      .filter({ hasNotText: 'Cancel' })
      .first();
    await btn.click({ force: true });
    clickResult = 'playwright force-click';
  } catch (e) {
    const jsResult = await page.evaluate((text) => {
      const btns = Array.from(document.querySelectorAll('button'));
      const save = btns.find((b) => (b.textContent || '').trim() === text && !b.disabled);
      if (!save) return { error: 'no Save button' };
      save.click();
      return { ok: true };
    }, saveButtonText);
    clickResult = `JS click: ${JSON.stringify(jsResult)}`;
  }

  await page.waitForTimeout(timeoutMs);

  const feedback = await page.evaluate(() => {
    const visibleText = (sel) =>
      Array.from(document.querySelectorAll(sel))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .map((el) => (el.textContent || '').trim())
        .filter((t) => t && t.length < 300);
    return {
      toasts: visibleText(
        '[class*="toast" i], [class*="snackbar" i], [class*="notification" i], [role="alert"], [role="status"]'
      ),
      errors: visibleText(
        '[class*="error" i], [class*="invalid" i], [role="alert"][class*="error" i]'
      ),
    };
  });

  page.off('response', onResponse);
  page.off('console', onConsole);

  const ok =
    feedback.errors.length === 0 &&
    (feedback.toasts.some((t) => /saved/i.test(t)) ||
      apiResponses.some((r) => r.status >= 200 && r.status < 300));

  return {
    ok,
    clickResult,
    toasts: feedback.toasts,
    errors: feedback.errors,
    apiResponses,
    consoleErrors,
  };
}

module.exports = {
  DEFAULT_CDP_URL,
  connect,
  disconnect,
  verifyAuth,
  inspectForm,
  fillSimple,
  fillAntdSelect,
  clickSave,
};
