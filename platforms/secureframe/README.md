# Platform: SecureFrame

SecureFrame adapter for `compliance-agent`. Read [`../AGENTS.md`](../AGENTS.md) first — that's the generic agent contract. This file is the platform-specific layer.

## Authentication

- **Base URL**: `https://api.secureframe.com`
- **Auth header**: `Authorization: <ACCESS_KEY> <SECRET_KEY>` — space-separated, single header.
  **NOT Bearer, NOT Basic.** This is the #1 source of "why is my request 401-ing."

  ```http
  GET /controls HTTP/1.1
  Host: api.secureframe.com
  Authorization: <ACCESS_KEY_UUID> <SECRET_KEY_HEX>
  ```

  Both keys are issued from the SecureFrame portal under Settings → API Keys.

- **Where credentials live**: environment variables only.

  ```bash
  export SECUREFRAME_ACCESS_KEY=...
  export SECUREFRAME_SECRET_KEY=...
  ```

  Never commit. Rotate after any session that exposed them in chat or logs.

## API surface

- **OpenAPI spec**: scrape from the Scalar viewer on the developer portal. ~232 KB, ~49 paths, ~22 resource types as of 2026-05.
- **Response envelope**: JSON:API-style (`{ data: [...], meta: {...} }`) — but **auth and pagination break the JSON:API convention.** Trust the OpenAPI spec, not your JSON:API instincts.

### Pagination

- Use `?page=N&per_page=100`.
- **NOT** `page[size]=100` despite the JSON:API-looking envelope (`page[size]` silently returns the default 25).
- Aggregate until `meta.total_count` is reached.

### Core endpoints (manual-use cheat sheet)

| Action | Endpoint | Notes |
| -------- | ---------- | ------- |
| List frameworks | `GET /frameworks` | Returns enabled frameworks with control + requirement counts. |
| List controls | `GET /controls?page=N&per_page=100` | Paginate to get all. |
| Inspect control | `GET /controls/:id` | Includes tests, evidence, framework requirements. |
| List controls for a framework | `GET /frameworks/:id/controls` | Pre-filtered. |
| Attach evidence | `POST /controls/:id/evidence` | Body: artifact + metadata (author, date, source link). |
| List integrations | `GET /integrations` | Surfaces unconnected platforms (HRIS, SSO, endpoint, etc.). |
| Search | `GET /search?q=...` | Cross-resource search. |

Verify against the live OpenAPI before scripting — the surface evolves.

### Full path inventory (cached 2026-05-15)

Aggregate this list before promising automation. 49 paths covering 22 resource types:

```
cloud_resources · cloud_resources/{id} · cloud_resources/{id}/framework_asset_scopes
comments · comments/{id}
controls · controls/{id}
custom_connections/{id}/data
devices · devices/{id} · devices/{id}/framework_asset_scopes
evidences/{id}
frameworks · frameworks/{id}
framework_requirements · framework_requirements/{id}
integration_connections · integration_connections/{id} · integration_connections/{id}/archive
knowledge_base_answers · knowledge_base_answers/{id}
knowledge_base_questions · knowledge_base_questions/{id}
repositories · repositories/{id} · repositories/{id}/framework_asset_scopes
risks · risks/{id}
security_questionnaires
test_exports/{id}
tests · tests/{id} · tests/{id}/evidences · tests/{id}/exports
tprm/vendors · tprm/vendors/{id} · tprm/vendors/{id}/archive
trust_center_requests · trust_center_requests/{id}
user_accounts · user_accounts/{id} · user_accounts/{id}/link
user_security_settings
users · users/{id} · users/{user_id}/evidences
vendors · vendors/{id} · vendors/{id}/archive
```

**Notably absent — portal-only territory:**

- `companies` / `company_settings` — company name, address, phone, configurations
- `key_personnel` — ISM, Board of Directors, security team
- `billing` — billing email, EIN, VAT
- `security_email` — confidential reporting channel
- `audit_logs` (read-only in portal)
- `policies` (publish is portal-only; read may exist via knowledge_base)

If a task touches any of the above, plan for portal-driven work (per OP #10 — verify API capabilities before promising automation).

## Portal access (browser)

| URL | Use |
|-----|-----|
| `https://app.secureframe.com/dashboard` | Landing page after login |
| `https://app.secureframe.com/frameworks` | Framework status overview |
| `https://app.secureframe.com/controls` | Control list, evidence attachment UI |
| `https://app.secureframe.com/integrations` | Connection management |
| `https://app.secureframe.com/policies` | Policy publication |
| `https://app.secureframe.com/personnel` | Personnel records, training, access reviews |
| `https://app.secureframe.com/company-settings/details` | **Company Details** tab — entity type, country/state of incorporation, address, EIN, founded year, description, ISM, work mode, security/billing emails, public-facing URLs (terms, privacy, careers, security commitment, update URL). Discovered Round 4. |
| `https://app.secureframe.com/company-settings/configurations` | Configurations tab (sibling of `/details`) — billing info, key personnel, Labs, SecurityScorecard, session timeout. *Probable path — verified by avatar menu reference, not yet directly navigated.* |

**Discovery note**: SF is a React SPA. Many URL guesses (`/settings`, `/company`, `/admin/company`, `/account`) return HTTP 200 with the SPA shell but the client-side router falls back to `/dashboard`. The valid paths are discovered by clicking through the portal (Avatar dropdown, side nav) and reading the resulting URL. **Add newly-discovered paths to this table as you find them** — the table is the canonical reference for the agent.

### SSO + Castle anti-bot

The portal has **two layers** of protection: SSO redirect AND Castle anti-bot fingerprinting. The first is obvious; the second is the one that wastes hours.

- **Layer 1 — SSO redirect**: every page redirects to `app.secureframe.com/login` unless an active session exists. The redirect happens server-side, so even initial page-load returns the login HTML.
- **Layer 2 — Castle anti-bot**: the SPA loads `vendor-castle-*.js` and fingerprints the request. Even with a valid `_secureframe_session` cookie imported into a headless Chromium, **the SPA's calls to `/api/me` return 401 repeatedly**, `sessionStorage.CURRENT_COMPANY_USER` stays `"undefined"`, and the client-side router falls back to `/login`. Anti-bot-stealth wrappers (Playwright with launch-time evasion patches) are detected the same way.

**Diagnostic symptoms** (in order of usefulness):

- HTTP 200 on the initial page load BUT immediate client-side redirect to `/login` after ~1 second
- Console: `Failed to load resource: status 401` (multiple) for `/api/me` / `/api/session`
- `sessionStorage.CURRENT_COMPANY_USER === "undefined"` even with `_secureframe_session` cookie present
- Headless screenshots return identical ~174 KB SSO-redirect pages — easy tell when verifying

**Mitigations**, in order of preference:

1. **Stick to the REST API** for anything programmatic — covers most read paths but **NOT** company settings, key personnel, billing config, or security email (those are portal-only — see API path inventory below).
2. **CDP-bridged real Chrome** (real Chrome launched with `--remote-debugging-port`, NOT a Playwright-launched Chrome). Castle may still fingerprint this differently from a normal-launched Chrome; verify empirically.
3. **User-driven portal work** with the agent doing verification via REST API afterward. Most reliable for portal-only operations.

**What does NOT work** (don't waste time):

- Cookie import from real Chrome to headless Chromium via standard pickers
- Launching a fresh Playwright Chromium (even with anti-bot stealth) — Castle catches the User-Agent and behavior pattern
- Pair-agent flows that share a headless browser with another agent — same browser, same fingerprint, same rejection

## Onboarding-doc access (Vitally hub)

SecureFrame publishes onboarding and implementation docs on `secureframe.hub.vitally.io`.

- **Index URL**: `https://secureframe.hub.vitally.io/docs/<HUB_ID>` (HUB_ID is org-specific; get it from your Implementation Specialist's welcome email)
- **Doc fetches require signed-token URLs**: `?token=eyJ…` with `scope: externalUser` in the JWT.
- The anonymous JWT scope you get from the bare index URL **cannot read individual docs.**
- **To get a working URL**: open the doc in your authenticated browser, copy the URL from the address bar — the signed token is in the query string. The token expires; re-copy when it does.

### Ticking onboarding tasks programmatically

Once you've completed a task in the SF portal (e.g. "Set up Company Details"), you also need to tick it in the Vitally onboarding doc so the phase % advances and the Implementation Specialist sees progress.

Use [`scripts/tick-onboarding-task.js`](./scripts/tick-onboarding-task.js):

```bash
node platforms/secureframe/scripts/tick-onboarding-task.js \
  --url "https://secureframe.hub.vitally.io/docs/<HUB_ID>?token=eyJ..." \
  --title "Set up Company Details"
```

The script is idempotent (re-running on an already-ticked task is a no-op). Handles the Vitally CSS class structure (`.task__TaskInner__o1VC9` row, `.taskBtn__TaskInner__` checkbox button) and verifies the `.completed__TaskInner__` class lands on the row after the click. See [`scripts/USAGE.md`](./scripts/USAGE.md#ticking-onboarding-tasks-vitally-hub) for full docs.

## Implementation Specialist

SecureFrame assigns each customer an Implementation Specialist who runs onboarding cadence (typically bi-weekly: first call 60 min, follow-ups 30 min).

Onboarding progression milestones:

1. Getting Started
2. Connect Integrations — Part 1 (cloud, dev tools)
3. Connect Integrations — Part 2 (HRIS, SSO, endpoint, communication, password manager, task management)
4. Set up Personnel
5. Publish Policies
6. Configure Personnel Settings
7. Kickstart Compliance Program
8. Implementation Phase Concluded

The agent should know which phase the user's org is in before recommending integrations or evidence attachments.

## AWS integration — the customer-editable permissions slot

When SF connects to an AWS account, it deploys (via CloudFormation StackSet) a role named `SecureframeOrgRole-<random-id>` with two policies attached:

| Policy | Type | Manager | Purpose |
|--------|------|---------|---------|
| `SecurityAudit` | AWS-managed | AWS | Base read permissions across most AWS services. SF's foundation. |
| `SecureframeAdditionalPermissions` | Inline on the role | **Customer (editable)** | Anything SF needs that isn't in `SecurityAudit`. SF seeds this slot from their CloudFormation template; customers extend it via the IAM Console or CLI. |

The inline policy has a single statement with `Sid: PermissionsNotIncludedInSecurityAudit`, a list of Actions, `Resource: "*"`, `Effect: Allow`. SF's template seeds it with ~11 actions; over time SF discovers more permissions they need and updates the template — but **existing customers' inline policies don't auto-update** because the slot is customer-managed.

### Symptom: missing-permission errors

SF surfaces these as "Partially successful" sync status with a "View errors" link. The error format:

```
operation error <SERVICE>: <API>, https response error StatusCode: 400,
RequestID: <uuid>, api error AccessDeniedException: User: arn:aws:sts::<ACCOUNT>:assumed-role/SecureframeOrgRole-<ID>/aws-go-sdk-<NUM>
is not authorized to perform: <ACTION> on resource: <ARN>
because no resource-based policy allows the <ACTION> action
```

Parse out: `<ACCOUNT>` (the AWS account ID), `<ID>` (the SF role suffix, identifies which SF customer install), `<ACTION>` (the IAM action that needs adding).

### Fix paths

| Path | Use when | Effort |
|------|----------|--------|
| **A. Per-account CLI patch** (`scripts/patch-permissions-slot.sh`) | Narrow gap, known accounts, one or two missing actions | ~30 sec per account |
| **B. Redeploy SF's CloudFormation StackSet** (via SF portal → AWS integration → Update template) | Widespread gap (most/all accounts in your AWS org), or you want SF's template to be source of truth | ~5 min, propagates to all accounts |
| **C. Console** (IAM → role → SecureframeAdditionalPermissions → Edit → add action → Save) | One-off, no CLI access, no IaC tracking needed | ~5 clicks |

Per the agent's [task routing principle](../../AGENTS.md#task-routing--api-vs-browser-vs-manual): treat the inline-policy edit as a **vendor procedure**, not a "local infra mutation" (the slot is explicitly designed by SF for customer edits). It's distinct from ad-hoc Terraform drift on application infra, which should always go through CI/CD.

### IAM propagation timing

After patching the policy, AWS IAM changes propagate in **~30 sec to 2 min**. Don't re-trigger SF sync immediately — wait, then retry, or just let SF's next auto-sync (~hourly) pick it up.

### Real example (this repo)

In Round 7 we patched `kms:GetKeyRotationStatus` across 3 AWS accounts (dev/gamma/prod) for one customer using `patch-permissions-slot.sh`. The action was added in alphabetical order between `es:` and `ses:` in the existing single-statement policy. SF synced to "Successful" within a few minutes.

## Personnel & Unlinked Accounts (Phase 3 work)

The Personnel page (`/personnel`) auto-populates from connected integrations (especially Google Workspace HRIS). Each entry needs a **Type** assignment plus optional **scope** designation.

### Categorize Personnel — 3 modal options (NOT 4)

SF's "Categorize personnel" modal exposes three radio choices:

| Choice | Meaning |
|--------|---------|
| **In scope employee** | Employee who touches in-scope systems. Default for engineers/leadership. |
| **In scope contractor** | Contractor who touches production. Auditor reviews their access. |
| **Out of scope contractor** | Contractor NOT in audit scope (advisors, external consultants, design-only). |

**Not** in the modal: `Non-personnel`, `Deactivate`. Those are separate flows:

- **Non-personnel** — set via the row's kebab menu (3 dots) → "Move to non-personnel". Also available as a separate tab on the Personnel page.
- **Deactivate** — kebab menu → "Deactivate". Removes from active personnel without deleting the record.

Script: [`scripts/categorize-personnel.js`](./scripts/categorize-personnel.js) handles the 3-modal-option flow via `--name "<full name>" --type "<one of the 3>"` or `--batch` from stdin.

### Unlinked Accounts — significantly more complex than it looks

The "Link Unlinked Accounts" Vitally task is **one task** but SF's Unlinked Accounts page (`/personnel/unlinked-accounts`) typically lists 10-30+ accounts found across connected integrations (GitHub, AWS, Slack, Zoom, etc.). Each row has two actions:

| Action | What it does | Form-fill required? |
|--------|--------------|---------------------|
| **Link to existing** | Match the unlinked account to a person already in Personnel | Yes — picker dialog, search/select |
| **Mark non-personnel** | Create a new Non-personnel entry from this account | **Yes — full form**: First name, Last name, **Work email (Required)**, Connected account |

The `Work email (Required)` field on Mark Non-personnel is a frequent footgun for service accounts (CI bots, AWS admin roles, API keys) that don't HAVE a work email. Three approaches:

1. **Synthesize**: invent `bota-admin@<domain>`, `bedrock@<domain>` etc. SF accepts. But these emails don't resolve.
2. **Single placeholder**: create `compliance-noreply@<domain>` alias and reuse. SF may reject duplicates across rows.
3. **Skip**: leave service accounts in Unlinked Accounts; document as known-service-account list outside SF; auditor reviews the list directly.

Most defensible: **#3**. The `Work email Required` field is intended for cases where the non-personnel IS a person (external auditor, vendor contact). Forcing it on service accounts creates fake-email proliferation.

### Personnel page tabs

| Tab | Purpose |
|-----|---------|
| Active | Default view — active personnel with assignments |
| Inactive | Deactivated personnel (kept for audit history, no task assignments) |
| Non-personnel | Service accounts, contractors with no compliance scope, external auditors |
| Auditors | Auditor-firm personnel (separate from regular non-personnel) |

## Personnel access roles & Onboarding settings (Phase 5 work)

Phase 5 in SF's onboarding plan is **Configure Personnel Settings** — six tasks covering RBAC roles, group assignments, employee onboarding config, email notifications, invites, and background checks. Two patterns surfaced as reliably automatable.

### Personnel access roles — detail page Edit form

The Personnel index (`/personnel`) lists a row per person but the Access role column there is **read-only**. To change it, click into the row → `/personnel/{uuid}/view/details` → click `Edit` button → `/personnel/{uuid}/view/edit`. The edit form contains an "Access role" combobox with three options:

| Option | Use |
|--------|-----|
| **Admin** | Full SF access within the org. Default for security/compliance leads. |
| **Auditor** | Read-only audit view. For auditor firm members invited via the Auditors tab. |
| **Super Admin** | Owner-level. Includes billing + destructive actions. Usually reserved for one person. |

Defaults: no Access role (N/A) — personnel still appear in compliance tasks (training, policy acknowledgment) but cannot log into the SF portal as admins. Assign Admin to anyone who needs to manage controls/policies/evidence; leave others as N/A (least privilege).

**Success signal**: after clicking Save, the URL flips back from `/view/edit` to `/view/details`. More reliable than DOM polling for confirmation text — the URL change is atomic and synchronous with the server-side write.

```js
// After Save click, wait then check:
const ok = page.url().endsWith('/view/details');
```

### Personnel Settings — auto-save (no Save button)

`/personnel/personnel-settings/{roles|groups|onboarding|email-filtering|email-notifications}` is structured as 5 tabs of forms. **The Onboarding tab (and likely most settings tabs) auto-saves on selection change** — there is no `Save` / `Apply` button after the controls.

Implication: don't grep for a Save button after picking an option. Instead, give the network a beat (≥800ms), close any popup with `Escape`, reload the page, and re-read the field to confirm persistence.

Example — set "Groups with Agent installation" to Employees:

```
1. open Personnel Settings → Onboarding tab
2. click "Groups with Agent installation" combobox
3. click "Employees" option in popup
4. press Escape (close popup)
5. wait 1s
6. reload page
7. re-read the field — should show "Employees" tag
```

If a Save button IS present (e.g., on Roles tab when creating a custom role), the auto-save assumption is wrong for that surface — read the form before assuming.

### AntD Select reliability split: small enums work, large user pickers fail

Cumulative experience across Rounds 4/8/9:

| Combobox kind | Reliability | Example |
|---------------|-------------|---------|
| **Small enum** (≤5 options, known list) | High — direct click works | Access role (3), Country (~250 but static), Personnel type (3) |
| **Async user picker** (search-as-you-type, async results) | **Low** — Playwright `locator(...).click({timeout:5000})` times out consistently | Policy Owner, Group Member adder, Vendor contact |

Theory: large pickers debounce the search input and lazy-render results in a portaled overlay outside the form's DOM subtree, so the selector that matches "this combobox's option" doesn't see them at all. Fall back to manual user clicks for async pickers.

### Vitally Phase 5 task split

Of the 6 Phase 5 Vitally tasks, only 3 are pure SF state changes the agent can flip directly:

| Vitally task | Type | Agent can automate? |
|--------------|------|---------------------|
| Review and Assign Roles (RBAC) | SF state (Personnel detail edit form) | Yes — via the access-role pattern above |
| Assign Personnel to Groups | SF state (auto-populated from personnel type) | Mostly yes — verify groups exist |
| Employee Onboarding | SF state (Onboarding tab auto-save) | Yes |
| Access your own Employee Onboarding | User self-action (log in as personnel, walk through training) | **No** — blocked on policies being Published |
| Set Email Notifications + Invite Personnel | Mixed (defaults review + outbound invites) | Partial — invites should wait for published policies |
| Initiate Background Checks | Vendor onboarding (no SF-native vendor) | **No** — needs external vendor selection |

Phase 5 closure is honestly ~50%, not 100% — don't tick the un-actionable ones to inflate the percentage.

## Policy lifecycle (Phase 4 work)

SF auto-seeds policy templates when frameworks are enabled. Typical counts:

| Frameworks enabled | Policies seeded |
|--------------------|-----------------|
| SOC 2 only | ~18 |
| + HIPAA | ~22 (adds HIPAA-specific + addendums) |
| + ISO 27001 | ~27 (adds ISMS-* policies) |
| + ISO 42001 | ~32 (adds AI Policy + AIMS Manual) |

All start as **Draft**. To publish each:

1. **Read** the SF template (5-15 pages of legal/policy language per policy)
2. **Customize** placeholders ({{Company Name}}, addresses, designated officers, security email, etc.)
3. **Assign Owner** — accountable person (typically the ISM for most security-related policies)
4. **Set Acceptance** — which Personnel groups must acknowledge (e.g. all Employees for Code of Conduct, Engineering only for Secure Development Policy)
5. **Publish** — locks the version; future edits create new versions

### Realistic effort

20-60 min per policy if reviewed properly. **For 32 policies: 10-30 hours.** Not a one-session activity.

### Defer-to-Implementation-Specialist is a legitimate pattern

Customers in early onboarding shouldn't pre-empt Bhoomika's policy review on the next call — that's literally what the Implementation Specialist is for. The agent should surface this option rather than trying to bulk-publish.

**Anti-pattern**: bulk-publishing all 32 as-is. SF's templates have generic language that may not match the customer's actual operations (e.g. "physical office security" for fully-remote teams; "background check process" when one doesn't exist yet). Audit-time discovery of policy-vs-practice mismatches is expensive.

## Common gotchas

1. **"Unhealthy" ≠ broken.** Most unhealthy controls are unhealthy because a required integration (HRIS, SSO, endpoint management) isn't connected. Wire integrations first, then re-evaluate the count.
2. **Framework overlap.** A single L1 fix often satisfies multiple framework requirements. Always cross-reference via `GET /controls/:id/framework_requirements` before counting the work as done once.
3. **Test ≠ Evidence.** A "test" is the automated/manual check; "evidence" is the artifact attached. A control with green tests but stale evidence will fail an audit.
4. **JSON:API envelope, custom auth.** Response shape looks JSON:API standard, but auth and pagination break the convention. Trust the OpenAPI spec, not your JSON:API instincts.
5. **Portal screenshots fail silently.** Headless screenshots return identical ~174 KB SSO login pages — looks fine until you open the file. Always verify by file-size diversity, or just use the REST API. See "SSO + Castle anti-bot" above for the full diagnostic.
6. **Token rotation.** API keys shared verbally in chat should be rotated after the session that introduced them. The agent should remind the user.
7. **SF onboarding sequence is enforced.** The portal's "Getting Started" wizard tracks 8 phases (Getting Started → Connect Integrations Part 1 → Part 2 → Set up Personnel → Publish Policies → Configure Personnel Settings → Kickstart Compliance Program → Implementation Concluded). Evidence-attachment work happens in phase 7. Trying to do it earlier produces inaccurate gap reports because most "unhealthy" controls are missing-integration, not missing-evidence. See OP #9 in `../AGENTS.md`.
8. **Platform UI fields ≠ framework requirements.** SecureFrame's Vitally docs and portal surfaces specific task labels (e.g. "Board of Directors") that look like hard framework requirements but are SF's *interpretation* of broader framework controls. Always cross-check the source framework before pushing a user to act. SF's own help articles often spell out the substitutes ("executive oversight committee for pre-Series startups").

## Per-org state snapshot

Recommended local note (not committed) tracking how the agent's view of the platform compares to reality. Refresh whenever a round materially changes platform state.

| Item | Count | Notes |
|------|-------|-------|
| Frameworks enabled | _N_ | List the framework IDs and their control / requirement counts. |
| Unique controls | _N_ | Total across all frameworks. |
| Control families in use | _N_ | The agent should know these (e.g. ORG, AC, NET, PI, CM, …). |
| Control health | _healthy / at_risk / unhealthy / not_tested_ | Most unhealthy are missing-integration, not technical. |
| Integrations connected | _N_ | Note which categories are still unwired. |

Store this in a local file (excluded by `.gitignore`) per org so the agent can diff between sessions.

## Adapter capability coverage

Mapping to the generic [platform adapter contract](../AGENTS.md#platform-adapter-contract).

| Capability | SecureFrame coverage |
|------------|----------------------|
| Discover | `GET /controls?filter[name]=...` or `GET /search?q=...` |
| Inspect | `GET /controls/:id` (includes tests, evidence, requirements) |
| Attach | `POST /controls/:id/evidence` |
| Status | `GET /frameworks/:id` (returns health buckets) |
| Search | `GET /search?q=...` |

Round 1 satisfies these manually. Scripts and CLI helpers land in later rounds, only after the manual flow has been repeated.
