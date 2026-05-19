// Open a Loom orientation video in the launched Chromium, close the signup modal,
// click the Transcript tab, extract the full transcript to stdout.
//
// Why: SF's onboarding tasks include orientation Loom videos. The agent should be
// able to "watch" them by reading the transcript, then summarize the content for
// the user — faster than playing the video.
//
// Usage:
//   node read-onboarding-loom.js --url https://www.loom.com/share/<id>
//
// Output: prints the time-stamped transcript segments. Loom hides transcripts
// behind a signup modal — this script dismisses it, then reads from the page text.

const { chromium } = require('playwright');
const fs = require('fs');

const args = process.argv.slice(2);
const getArg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };

const LOOM_URL = getArg('url', null);
const CDP = getArg('cdp', 'http://localhost:9333');

if (!LOOM_URL) {
  console.error('Usage: node read-onboarding-loom.js --url <loom-share-url> [--cdp http://localhost:9333]');
  process.exit(1);
}

(async () => {
  const browser = await chromium.connectOverCDP(CDP);
  const context = browser.contexts()[0];
  const page = await context.newPage();

  console.log('[loom] navigating to', LOOM_URL);
  await page.goto(LOOM_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5500); // Loom hydration is slow

  // Close the "Share ideas. Skip the emails." signup modal aggressively (it intercepts clicks)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const modal = Array.from(document.querySelectorAll('div, section, dialog'))
        .find(el => /Share ideas|Sign up and cut/i.test(el.textContent || '') && el.getBoundingClientRect().width > 100);
      if (!modal) return;
      const close = modal.querySelector('button[aria-label*="close" i]') ||
        Array.from(modal.querySelectorAll('button')).find(b => {
          const r = b.getBoundingClientRect();
          const mr = modal.getBoundingClientRect();
          return r.width < 50 && r.height < 50 && Math.abs(r.right - mr.right) < 80;
        });
      if (close) (close.tagName === 'BUTTON' ? close : close.closest('button')).click();
    });
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(400);
  }

  // Click the Transcript tab (bottom-left)
  await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('button, [role="tab"]'))
      .filter(el => (el.textContent || '').trim() === 'Transcript');
    if (tabs.length) tabs[tabs.length - 1].click();
  });
  await page.waitForTimeout(2000);

  // Loom renders transcript in body innerText after the Transcript tab is clicked.
  // Extract by grepping for `\n0:NN\n` time-prefixed lines (the actual transcript format).
  const fullText = await page.evaluate(() => document.body.innerText);

  // Find the transcript segment: starts at a "0:00" line and continues until end-of-text or next big section
  const lines = fullText.split('\n').map(l => l.trim());
  const segments = [];
  let inTranscript = false;
  let currentTime = null;
  let currentText = [];

  for (const line of lines) {
    if (/^\d{1,2}:\d{2}$/.test(line)) {
      if (currentTime) {
        segments.push({ t: currentTime, text: currentText.join(' ').trim() });
      }
      currentTime = line;
      currentText = [];
      inTranscript = true;
    } else if (inTranscript && line && line.length > 5 && !/Loom|Record|Comment|Activity|Search/.test(line)) {
      currentText.push(line);
    } else if (inTranscript && /Record a Loom|Subtitled|Activity/.test(line)) {
      break; // end of transcript region
    }
  }
  if (currentTime) segments.push({ t: currentTime, text: currentText.join(' ').trim() });

  // Filter out empty segments
  const cleaned = segments.filter(s => s.text.length > 5);

  console.log('---TRANSCRIPT---');
  for (const s of cleaned) {
    console.log(`${s.t}  ${s.text}`);
  }
  console.log(`---END (${cleaned.length} segments)---`);

  // Optional: write to file for further processing
  const outFile = getArg('out', null);
  if (outFile) {
    fs.writeFileSync(outFile, cleaned.map(s => `${s.t}\t${s.text}`).join('\n'));
    console.log(`wrote ${cleaned.length} segments to ${outFile}`);
  }

  await page.close();
  await browser.close().catch(() => {});
})().catch(e => { console.error('ERR:', e.message); process.exit(1); });
