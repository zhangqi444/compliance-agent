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
|--------|----------|-------|
| List frameworks | `GET /frameworks` | Returns enabled frameworks with control + requirement counts. |
| List controls | `GET /controls?page=N&per_page=100` | Paginate to get all. |
| Inspect control | `GET /controls/:id` | Includes tests, evidence, framework requirements. |
| List controls for a framework | `GET /frameworks/:id/controls` | Pre-filtered. |
| Attach evidence | `POST /controls/:id/evidence` | Body: artifact + metadata (author, date, source link). |
| List integrations | `GET /integrations` | Surfaces unconnected platforms (HRIS, SSO, endpoint, etc.). |
| Search | `GET /search?q=...` | Cross-resource search. |

Verify against the live OpenAPI before scripting — the surface evolves.

## Portal access (browser)

| URL | Use |
|-----|-----|
| `https://app.secureframe.com/frameworks` | Framework status overview |
| `https://app.secureframe.com/controls` | Control list, evidence attachment UI |
| `https://app.secureframe.com/integrations` | Connection management |
| `https://app.secureframe.com/policies` | Policy publication |
| `https://app.secureframe.com/personnel` | Personnel records, training, access reviews |

### SSO caveat

- The portal redirects to SSO login on every page.
- **Headless cookie-import doesn't work today** — sessions are bound to browser state the import path doesn't replicate.
- Symptom: headless screenshots from `curl`, Playwright, or browse-style tools all return identical SSO redirect pages (~174 KB — easy tell when verifying).
- **Use a CDP-bridged browser** (real Chrome with `--remote-debugging-port`), or **stick to the REST API** for anything programmatic.

## Onboarding-doc access (Vitally hub)

SecureFrame publishes onboarding and implementation docs on `secureframe.hub.vitally.io`.

- **Index URL**: `https://secureframe.hub.vitally.io/docs/<HUB_ID>` (HUB_ID is org-specific; get it from your Implementation Specialist's welcome email)
- **Doc fetches require signed-token URLs**: `?token=eyJ…` with `scope: externalUser` in the JWT.
- The anonymous JWT scope you get from the bare index URL **cannot read individual docs.**
- **To get a working URL**: open the doc in your authenticated browser, copy the URL from the address bar — the signed token is in the query string. The token expires; re-copy when it does.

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

## Common gotchas

1. **"Unhealthy" ≠ broken.** Most unhealthy controls are unhealthy because a required integration (HRIS, SSO, endpoint management) isn't connected. Wire integrations first, then re-evaluate the count.
2. **Framework overlap.** A single L1 fix often satisfies multiple framework requirements. Always cross-reference via `GET /controls/:id/framework_requirements` before counting the work as done once.
3. **Test ≠ Evidence.** A "test" is the automated/manual check; "evidence" is the artifact attached. A control with green tests but stale evidence will fail an audit.
4. **JSON:API envelope, custom auth.** Response shape looks JSON:API standard, but auth and pagination break the convention. Trust the OpenAPI spec, not your JSON:API instincts.
5. **Portal screenshots fail silently.** Headless screenshots return identical ~174 KB SSO login pages — looks fine until you open the file. Always verify by file-size diversity, or just use the REST API.
6. **Token rotation.** API keys shared verbally in chat should be rotated after the session that introduced them. The agent should remind the user.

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
