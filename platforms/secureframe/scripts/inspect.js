// Inspect whatever page is currently open in the launched Chromium.
// Useful for figuring out form structure before writing a fill script.
//
// Usage:
//   node inspect.js                              # inspect current page
//   node inspect.js --navigate <url>             # navigate first, then inspect

const lib = require('./lib');

(async () => {
  const args = process.argv.slice(2);
  const getArg = (n, d) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : d;
  };
  const navigateTo = getArg('navigate', null);

  const { browser, page } = await lib.connect();

  if (navigateTo) {
    await page.goto(navigateTo, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(1500);
  }

  const auth = await lib.verifyAuth(page);
  const fields = await lib.inspectForm(page);

  const sections = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('h1, h2, h3, h4'))
      .filter((h) => h.getBoundingClientRect().width > 0)
      .map((h) => h.textContent.trim().slice(0, 100))
      .filter((t) => t && t.length < 100);
  });

  const tabs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('[role="tab"], [class*="tab" i] button'))
      .filter((t) => t.getBoundingClientRect().width > 0)
      .map((t) => ({
        text: (t.textContent || '').trim().slice(0, 40),
        selected:
          t.getAttribute('aria-selected') === 'true' ||
          /selected|active/i.test(t.className || ''),
      }))
      .filter((t) => t.text && t.text.length < 40);
  });

  console.log(
    JSON.stringify(
      {
        url: page.url(),
        title: await page.title(),
        auth,
        sections,
        tabs,
        fieldCount: fields.length,
        fields,
      },
      null,
      2
    )
  );

  await lib.disconnect(browser);
})().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
