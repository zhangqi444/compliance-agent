// SecureFrame portal launcher — Playwright + persistent profile + fresh login bypasses Castle.
//
// Why this exists: app.secureframe.com uses Castle anti-bot fingerprinting that rejects
// headless browsers AND Playwright-launched Chromiums when they try to use IMPORTED cookies.
// But Castle does NOT block a Playwright-launched headed Chromium when the user logs in
// FRESH inside it. The session cookies that result from that fresh login are then trusted.
//
// One-time setup:
//   npm install playwright
//   npx playwright install chromium
//
// Usage:
//   node launcher.js                    # opens SF login page on default CDP port 9333
//   node launcher.js --port 9334        # use a different CDP port
//   node launcher.js --url <url>        # navigate to a specific page
//
// After launch:
//   - A visible Chromium window opens, pointed at SF login
//   - User logs in manually (Google SSO, Microsoft SSO, or email+password)
//   - Subsequent automation scripts connect via chromium.connectOverCDP('http://localhost:9333')
//   - Login persists across launches because user-data-dir is reused
//
// To stop: kill the node process. The browser closes with it.

const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

// ── Parse args ─────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const getArg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};

const CDP_PORT = parseInt(getArg('port', '9333'), 10);
const INITIAL_URL = getArg('url', 'https://app.secureframe.com/login');
const USER_DATA_DIR = getArg('profile-dir', path.join(os.homedir(), '.compliance-agent-chrome'));
const STATUS_FILE = getArg('status-file', '/tmp/compliance-agent-launcher.status');

// ── Launch ─────────────────────────────────────────────────────────────────
(async () => {
  console.log(`[launcher] user-data-dir: ${USER_DATA_DIR}`);
  console.log(`[launcher] CDP port: ${CDP_PORT}`);
  console.log(`[launcher] initial url: ${INITIAL_URL}`);

  fs.writeFileSync(STATUS_FILE, 'starting');

  const context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false,
    args: [
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
    ],
    viewport: null,
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  });

  const pages = context.pages();
  const page = pages.length > 0 ? pages[0] : await context.newPage();
  await page.goto(INITIAL_URL, { waitUntil: 'domcontentloaded' });

  fs.writeFileSync(STATUS_FILE, 'ready');
  console.log(`[launcher] ready. CDP at http://localhost:${CDP_PORT}`);
  console.log('[launcher] log in via the visible window. Browser will stay alive.');
  console.log('[launcher] connect from other scripts: chromium.connectOverCDP("http://localhost:' + CDP_PORT + '")');

  context.on('close', () => {
    fs.writeFileSync(STATUS_FILE, 'closed');
    process.exit(0);
  });

  // Sleep forever; closes on SIGTERM/SIGINT.
  await new Promise(() => {});
})().catch((err) => {
  fs.writeFileSync(STATUS_FILE, `error: ${err.message}`);
  console.error('[launcher]', err);
  process.exit(1);
});
