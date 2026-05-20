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
//   # Batch (one navigation, multiple ticks — much faster than one-shot per task):
//   node tick-onboarding-task.js --url <signed-token-url> --titles "A,B,C"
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
const TASK_TITLES_CSV = getArg('titles', null);
const CDP_URL = getArg('cdp', 'http://localhost:9333');
const DRY_RUN = args.includes('--dry-run');

const TITLES = TASK_TITLES_CSV
  ? TASK_TITLES_CSV.split(',').map((s) => s.trim()).filter(Boolean)
  : TASK_TITLE ? [TASK_TITLE] : [];

if (!VITALLY_URL || TITLES.length === 0) {
  console.error('Usage:');
  console.error('  node tick-onboarding-task.js --url <vitally-signed-url> --title "<task title>" [--dry-run] [--cdp http://localhost:9333]');
  console.error('  node tick-onboarding-task.js --url <vitally-signed-url> --titles "A,B,C"');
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

  const results = []; // { title, status: 'ticked'|'already-done'|'not-found'|'no-checkbox'|'failed' }

  for (const title of TITLES) {
    // BEFORE state for this task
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
    }, { title, selectors: VITALLY_SELECTORS });

    console.log(`[tick] "${title}" BEFORE:`, JSON.stringify(before));

    if (before.error) {
      console.error(`[tick] ERROR for "${title}": ${before.error}`);
      if (before.availableTitles && TITLES.length === 1) {
        console.error(`[tick] Available titles on page: ${JSON.stringify(before.availableTitles, null, 2)}`);
      }
      results.push({ title, status: 'not-found' });
      continue;
    }

    if (before.completed) {
      console.log(`[tick] "${title}" already completed (idempotent skip).`);
      results.push({ title, status: 'already-done' });
      continue;
    }

    if (DRY_RUN) {
      console.log(`[tick] --dry-run: would click "${title}".`);
      results.push({ title, status: 'dry-run' });
      continue;
    }

    const clickResult = await page.evaluate(({ title, selectors }) => {
      const titleBtns = Array.from(document.querySelectorAll(selectors.taskTitleButton));
      const target = titleBtns.find((b) => (b.textContent || '').trim() === title);
      const row = target.closest(selectors.taskRow);
      const rowButtons = Array.from(row.querySelectorAll('button'));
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
      return { clicked: true };
    }, { title, selectors: VITALLY_SELECTORS });

    if (clickResult.error) {
      console.error(`[tick] no checkbox for "${title}":`, JSON.stringify(clickResult, null, 2));
      results.push({ title, status: 'no-checkbox' });
      continue;
    }

    await page.waitForTimeout(1800);

    const after = await page.evaluate(({ title, selectors }) => {
      const target = Array.from(document.querySelectorAll(selectors.taskTitleButton))
        .find((b) => (b.textContent || '').trim() === title);
      const row = target?.closest(selectors.taskRow);
      return { completed: row && new RegExp(selectors.completedRow).test(row.className || '') };
    }, { title, selectors: VITALLY_SELECTORS });

    if (after.completed) {
      console.log(`[tick] ✓ "${title}" ticked.`);
      results.push({ title, status: 'ticked' });
    } else {
      console.error(`[tick] ✗ "${title}" click happened but row not marked complete.`);
      results.push({ title, status: 'failed' });
    }
  }

  console.log('\n[tick] SUMMARY:');
  console.log(JSON.stringify(results, null, 2));

  const allOk = results.every((r) => r.status === 'ticked' || r.status === 'already-done' || r.status === 'dry-run');
  await page.close();
  await browser.close().catch(() => {});
  process.exit(allOk ? 0 : 1);
})().catch((err) => {
  console.error('[tick] fatal:', err.message);
  process.exit(1);
});
