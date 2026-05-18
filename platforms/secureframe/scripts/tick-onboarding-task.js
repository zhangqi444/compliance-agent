// Tick a task as complete in SecureFrame's Vitally onboarding hub.
//
// Why this exists: SF's onboarding plan lives in Vitally (secureframe.hub.vitally.io).
// The plan is a checklist of phase-by-phase tasks (Getting Started → Connect
// Integrations → ... → Implementation Phase Concluded). The agent should be able
// to tick a task as complete once the corresponding portal-side work is done.
//
// IMPORTANT — read first:
// - Vitally is a SEPARATE platform from app.secureframe.com (different domain,
//   different auth model — signed-token URL with scope: externalUser).
// - Tokens expire ~24h after issue. Pass a fresh URL via --url each session.
// - Anonymous JWT scope CANNOT read individual tasks/docs — must be externalUser.
// - This script uses the already-launched Playwright Chromium (launcher.js)
//   because the signed token works in any browser — no fresh login needed,
//   so cookie/session state doesn't matter.
//
// Usage:
//   node tick-onboarding-task.js --url <signed-token-url> --title "Set up Company Details"
//   node tick-onboarding-task.js --url <signed-token-url> --title "Log into Secureframe" --dry-run
//
// Exit codes:
//   0 = ticked successfully (or already-complete; idempotent)
//   1 = error (URL missing, task title not found, Vitally rendering issue)
//   2 = task found but not completable (some tasks are auto-counted by Vitally)

const { chromium } = require('playwright');

// ── Args ───────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const getArg = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};

const VITALLY_URL = getArg('url', null);
const TASK_TITLE = getArg('title', null);
const CDP_URL = getArg('cdp', 'http://localhost:9333');
const DRY_RUN = args.includes('--dry-run');

if (!VITALLY_URL || !TASK_TITLE) {
  console.error('Usage: node tick-onboarding-task.js --url <vitally-signed-url> --title "<task title>" [--dry-run] [--cdp http://localhost:9333]');
  process.exit(1);
}

// ── Vitally CSS class names (subject to change as Vitally updates their UI) ──
// These are scoped CSS-module class names. Match by prefix because the suffix
// changes per build. Captured here so future agent sessions can verify against
// the current page if the selectors break.
const VITALLY_SELECTORS = {
  // Row container for one task
  taskRow: '.task__TaskInner__o1VC9',
  // Class added to the row when the task is completed
  completedRow: 'completed__TaskInner__',
  // The clickable task title (opens detail panel — NOT what we want for ticking)
  taskTitleButton: 'button.taskName__TaskInner__zYUMA',
  // The checkbox button (the circle to the left of the title)
  checkboxButton: 'button.taskBtn__TaskInner__', // prefix match
};

(async () => {
  console.log(`[tick] connecting to CDP at ${CDP_URL}...`);
  const browser = await chromium.connectOverCDP(CDP_URL);
  const context = browser.contexts()[0];
  const page = await context.newPage();

  console.log(`[tick] navigating to Vitally hub...`);
  await page.goto(VITALLY_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3500); // SPA hydration

  // BEFORE state
  const before = await page.evaluate(({ title, selectors }) => {
    const titleBtns = Array.from(document.querySelectorAll(selectors.taskTitleButton));
    const target = titleBtns.find((b) => (b.textContent || '').trim() === title);
    if (!target) {
      const all = titleBtns.map((b) => (b.textContent || '').trim()).slice(0, 30);
      return { error: 'task title not found', availableTitles: all };
    }
    const row = target.closest(selectors.taskRow);
    if (!row) return { error: 'row not found' };
    const completed = new RegExp(selectors.completedRow).test(row.className || '');
    return { foundTitle: true, completed };
  }, { title: TASK_TITLE, selectors: VITALLY_SELECTORS });

  console.log('[tick] BEFORE:', JSON.stringify(before));

  if (before.error) {
    console.error(`[tick] ERROR: ${before.error}`);
    if (before.availableTitles) {
      console.error(`[tick] Available titles on page: ${JSON.stringify(before.availableTitles, null, 2)}`);
    }
    await page.close();
    await browser.close().catch(() => {});
    process.exit(1);
  }

  if (before.completed) {
    console.log('[tick] Task is already completed — nothing to do (idempotent).');
    await page.close();
    await browser.close().catch(() => {});
    process.exit(0);
  }

  if (DRY_RUN) {
    console.log('[tick] --dry-run set: would click checkbox but stopping here.');
    await page.close();
    await browser.close().catch(() => {});
    process.exit(0);
  }

  // Click the checkbox button in the task row
  console.log('[tick] clicking checkbox...');
  const clickResult = await page.evaluate(({ title, selectors }) => {
    const titleBtns = Array.from(document.querySelectorAll(selectors.taskTitleButton));
    const target = titleBtns.find((b) => (b.textContent || '').trim() === title);
    const row = target.closest(selectors.taskRow);
    const rowButtons = Array.from(row.querySelectorAll('button'));

    // The checkbox is the row button that:
    //  - is NOT the title button (taskName__)
    //  - has an icon (SVG)
    //  - is typically the first button in the row
    const checkbox = rowButtons.find((b) => {
      const cls = b.className || '';
      return cls.startsWith('taskBtn__TaskInner__') ||
        (!cls.includes('taskName__TaskInner__') && b.querySelector('svg'));
    });

    if (!checkbox) {
      return {
        error: 'no checkbox found',
        candidates: rowButtons.map((b, i) => ({
          idx: i,
          text: (b.textContent || '').trim().slice(0, 30),
          classes: (b.className || '').slice(0, 80),
        })),
      };
    }

    checkbox.click();
    return { clicked: true, clickedClasses: (checkbox.className || '').slice(0, 80) };
  }, { title: TASK_TITLE, selectors: VITALLY_SELECTORS });

  if (clickResult.error) {
    console.error('[tick] ERROR: could not find checkbox button');
    console.error(JSON.stringify(clickResult, null, 2));
    await page.close();
    await browser.close().catch(() => {});
    process.exit(2);
  }

  await page.waitForTimeout(2500);

  // AFTER state
  const after = await page.evaluate(({ title, selectors }) => {
    const titleBtns = Array.from(document.querySelectorAll(selectors.taskTitleButton));
    const target = titleBtns.find((b) => (b.textContent || '').trim() === title);
    const row = target?.closest(selectors.taskRow);
    return {
      completed: row && new RegExp(selectors.completedRow).test(row.className || ''),
    };
  }, { title: TASK_TITLE, selectors: VITALLY_SELECTORS });

  console.log('[tick] AFTER:', JSON.stringify(after));

  if (after.completed) {
    console.log(`[tick] ✓ Task "${TASK_TITLE}" is now marked complete.`);
  } else {
    console.error(`[tick] ✗ Click happened but task is still not marked complete. Vitally may have rejected the click or rendered differently.`);
  }

  await page.close();
  await browser.close().catch(() => {});
  process.exit(after.completed ? 0 : 1);
})().catch((err) => {
  console.error('[tick] fatal:', err.message);
  process.exit(1);
});
