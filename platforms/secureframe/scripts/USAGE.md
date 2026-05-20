# SecureFrame portal automation — usage

These scripts let the compliance agent drive the SecureFrame portal (`app.secureframe.com`) for tasks that the [REST API doesn't cover](../README.md#full-path-inventory-cached-2026-05-15): company settings, key personnel, billing config, security email, policy publication, personnel settings.

## Why this exists

The SF portal uses [Castle anti-bot fingerprinting](../README.md#sso--castle-anti-bot). It blocks headless browsers, Playwright-launched Chromiums with imported cookies, and most stealth wrappers. The only reliably-working path:

1. Launch a fresh Chromium via Playwright (`launchPersistentContext`)
2. Have the user log in **fresh inside that window** (Google SSO, Microsoft SSO, or password)
3. Castle accepts the resulting session because the login flow was real
4. Subsequent automation scripts connect to that same Chromium via CDP

The persistent profile (`~/.compliance-agent-chrome`) means the user only logs in once per machine.

## Setup (one-time)

```bash
cd platforms/secureframe/scripts
npm init -y
npm install playwright
npx playwright install chromium
```

(You can also use the global Playwright if you already have it.)

## Run

**Terminal 1 — launcher (keeps the browser alive):**

```bash
node launcher.js
```

A visible Chromium window opens, pointed at `https://app.secureframe.com/login`. Log in fresh. The CDP endpoint becomes available at `http://localhost:9333`.

Leave this process running. To stop, `Ctrl-C` (closes the browser).

**Terminal 2 — automation scripts (connect to the same browser):**

```bash
node inspect.js --navigate https://app.secureframe.com/company-settings/details
```

Or write your own script using `lib.js`:

```js
const lib = require('./lib');

(async () => {
  const { browser, page } = await lib.connect();

  await page.goto('https://app.secureframe.com/company-settings/details', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Verify still authenticated
  const auth = await lib.verifyAuth(page);
  if (!auth.authenticated) {
    console.error('not authenticated — log in via the launcher window');
    process.exit(1);
  }

  // Inspect form structure (find out what fields exist)
  const fields = await lib.inspectForm(page);
  console.log('Fields:', fields.map((f) => f.id || f.label));

  // Fill simple fields
  await lib.fillSimple(page, 'description', 'Your company description.');
  await lib.fillSimple(page, 'securityEmail', 'security@yourdomain.com');

  // Fill Ant Design Select (unreliable — see caveat)
  await lib.fillAntdSelect(page, 'entityType', 'C Corporation');

  // Save and check
  const result = await lib.clickSave(page);
  console.log('Save result:', result);

  await lib.disconnect(browser);
})();
```

## The Ant Design Select gotcha

SF's combobox fields (entity type, country of incorporation, state of incorporation, etc.) are built on Ant Design Select. The fill helper has this hard-won knowledge baked in, but the pattern is **unreliable**:

- `.ant-select-selection-item` visually shows the chosen value
- BUT `document.getElementById(inputId).value` stays empty
- The form silently fails at Save time with a "Required" validation error

**Always verify Ant Select fills by attempting a Save.** If validation errors mention the field, fall back to asking the user to click the dropdown manually in the launcher window — humans are reliable here in a way automation isn't.

## What goes through the API vs the browser vs the user

The agent's [task routing principle](../../../AGENTS.md#task-routing-api-vs-browser-vs-manual) decides:

| Surface | Use for |
|---------|---------|
| **REST API** | Compliance objects: controls, tests, evidence, vendors, risks, users, integrations |
| **Browser automation (these scripts)** | Company settings, key personnel, billing config, security email, policy publication, personnel settings, audit-log views |
| **Manual user flow** | Initial login (always), Ant Select fills that the automation can't reliably commit, MFA-gated actions, signing legal docs, anything the user explicitly retains |

## Files

- [`launcher.js`](./launcher.js) — Long-running Playwright launcher with persistent profile
- [`lib.js`](./lib.js) — Reusable helpers: connect, verifyAuth, inspectForm, fillSimple, fillAntdSelect, clickSave
- [`inspect.js`](./inspect.js) — Example script: navigate + inspect form structure
- [`tick-onboarding-task.js`](./tick-onboarding-task.js) — Tick a task as complete in the Vitally onboarding hub (separate platform from `app.secureframe.com` — see below)
- [`read-onboarding-loom.js`](./read-onboarding-loom.js) — Read the transcript of a Loom orientation video (closes signup modal, clicks Transcript tab, extracts time-stamped segments). Lets the agent "watch" the video in seconds.

## Ticking onboarding tasks (Vitally hub)

SF's onboarding plan lives in **Vitally** (`secureframe.hub.vitally.io`), not the main app. It's a separate auth model: signed-token URLs (`?token=eyJ...&scope=externalUser`) that expire in ~24h.

`tick-onboarding-task.js` does the navigate + find task + click checkbox + verify flow:

```bash
# Tick "Set up Company Details" as complete
node tick-onboarding-task.js \
  --url "https://secureframe.hub.vitally.io/docs/<HUB_ID>?token=eyJ..." \
  --title "Set up Company Details"

# Dry run (find task, verify state, but don't click)
node tick-onboarding-task.js --url <signed-url> --title "Log into Secureframe" --dry-run

# Batch — one navigation, tick multiple tasks (much faster than one-shot per task)
node tick-onboarding-task.js \
  --url <signed-url> \
  --titles "Review and Assign Roles ( RBAC ),Assign Personnel to Groups,Employee Onboarding"
```

The script is idempotent — re-running on an already-completed task exits 0 without re-clicking.

For batch mode, each task's status (`ticked` / `already-done` / `not-found` / `no-checkbox` / `failed`) is reported in a SUMMARY at the end. Exit 0 only if every task reached `ticked` / `already-done` / `dry-run`.

**Vitally CSS class names** (subject to change as Vitally updates their UI) are documented in the script's `VITALLY_SELECTORS` constant. If selectors break, update them there and the script keeps working.

**Token lifecycle**: tokens are session-scoped, expire ~24h after issue. To get a fresh one:
1. Open the Vitally hub URL in the user's authenticated browser
2. Copy the full URL (with `?token=…` query string) from the address bar
3. Pass to the script via `--url`

This is the **only** Vitally-specific script for now. If/when other tasks need Vitally-side automation (like reading the phase % programmatically, or detecting new tasks), they go in this directory too.

## Future scripts (added when a real round needs them)

- Personnel sync (read user list, assign roles)
- Policy publication (multi-step: upload PDF, set effective date, click Publish)
- Evidence attachment (POST via REST is preferred; browser only for portal-only evidence types)
- Test refresh (cron-triggered batch refresh of stale tests)
- Vitally phase status snapshot (read all phase % + per-task completion state into a JSON file for the tracker)

Add only after a manual round has been done at least once.
