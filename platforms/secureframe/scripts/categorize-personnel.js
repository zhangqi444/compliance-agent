// Categorize personnel via SF's Personnel page "Categorize personnel" modal.
//
// The modal exposes THREE radio options (not 4 as you might guess):
//   - "In scope employee"        — employees who touch production/scope
//   - "In scope contractor"      — contractors who touch production/scope
//   - "Out of scope contractor"  — contractors NOT in audit scope (advisors, external)
//
// NOTE: "Non-personnel" is a SEPARATE flow (top tab on Personnel page + Unlinked
// Accounts page), NOT an option in this modal. To mark someone Non-personnel,
// use the row's kebab menu or the Unlinked Accounts page.
//
// To deactivate a person (e.g., they left the company), use the row's kebab
// menu → Deactivate. Not handled by this script.
//
// Usage:
//   node categorize-personnel.js \
//     --name "Chaoge" --type "In scope employee"
//
//   node categorize-personnel.js \
//     --name "Jeremy Zee" --type "Out of scope contractor"
//
// Batch (one per line, format: <name>|<type>):
//   echo "Chaoge|In scope employee
//   Ruming Z|In scope employee
//   Jeremy Zee|Out of scope contractor" | node categorize-personnel.js --batch

const { chromium } = require('playwright');

const args = process.argv.slice(2);
const getArg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };

const NAME = getArg('name', null);
const TYPE = getArg('type', null);
const BATCH = args.includes('--batch');
const CDP = getArg('cdp', 'http://localhost:9333');

const VALID_TYPES = ['In scope employee', 'In scope contractor', 'Out of scope contractor'];

async function readBatch() {
  const stdin = await new Promise((resolve) => {
    let buf = '';
    process.stdin.on('data', (chunk) => { buf += chunk; });
    process.stdin.on('end', () => resolve(buf));
  });
  return stdin
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => {
      const [name, type] = l.split('|').map(s => s.trim());
      return { name, type };
    });
}

async function categorize(page, { name, type }) {
  if (!VALID_TYPES.includes(type)) {
    return { name, status: 'invalid-type', valid: VALID_TYPES };
  }

  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(300);

  // Find row + click "Assign type"
  const click = await page.evaluate((n) => {
    const rows = Array.from(document.querySelectorAll('tr'))
      .filter(r => new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(r.textContent || ''));
    if (rows.length === 0) return { error: 'no row' };
    const btn = Array.from(rows[0].querySelectorAll('button, a'))
      .find(el => /assign type/i.test((el.textContent || '').trim()));
    if (!btn) return { error: 'no Assign-type button (probably already categorized)' };
    btn.click();
    return { ok: true };
  }, name);

  if (click.error) return { name, status: 'skip', reason: click.error };

  await page.waitForTimeout(900);

  // Click matching radio
  const radio = await page.evaluate((typeName) => {
    const labels = Array.from(document.querySelectorAll('label, [role="radio"]'))
      .filter(el => el.getBoundingClientRect().width > 0);
    const target = labels.find(el => (el.textContent || '').trim() === typeName);
    if (!target) return { error: `no radio matching "${typeName}"` };
    const input = target.querySelector('input[type="radio"]');
    (input || target).click();
    return { ok: true };
  }, type);

  if (radio.error) {
    await page.keyboard.press('Escape');
    return { name, status: 'radio-not-found' };
  }

  await page.waitForTimeout(400);

  // Click Save
  const save = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button'))
      .find(b => (b.textContent || '').trim() === 'Save' && !b.disabled && b.getBoundingClientRect().width > 0);
    if (!btn) return { error: 'no enabled Save' };
    btn.click();
    return { ok: true };
  });

  if (save.error) {
    await page.keyboard.press('Escape');
    return { name, status: 'save-not-found' };
  }

  await page.waitForTimeout(1500);
  return { name, type, status: 'ok' };
}

(async () => {
  let tasks = [];
  if (BATCH) {
    tasks = await readBatch();
  } else if (NAME && TYPE) {
    tasks = [{ name: NAME, type: TYPE }];
  } else {
    console.error('Usage: node categorize-personnel.js --name "<name>" --type "<type>"');
    console.error('  or:  echo "<name>|<type>" | node categorize-personnel.js --batch');
    console.error('Valid types: ' + VALID_TYPES.join(', '));
    process.exit(1);
  }

  const browser = await chromium.connectOverCDP(CDP);
  const context = browser.contexts()[0];
  const page = await context.newPage();
  await page.goto('https://app.secureframe.com/personnel', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  const results = [];
  for (const t of tasks) {
    const r = await categorize(page, t);
    console.log(JSON.stringify(r));
    results.push(r);
  }

  await page.close();
  process.exit(results.every(r => r.status === 'ok') ? 0 : 1);
})().catch(e => { console.error('ERR:', e.message); process.exit(1); });
