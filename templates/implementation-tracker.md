# Compliance Implementation Tracker

> **Template.** Copy this to your project's compliance docs directory and fill in. Live tracker for compliance program execution — updated every session. For analytical state (coverage percentages, control mapping) use a separate Gap Analysis doc. For program scope and framework design use separate Design docs. For evidence artifacts use the compliance platform directly. See the [4-doc model](../AGENTS.md#document-hierarchy) in `AGENTS.md`.

**Owner**: _name + email_
**Last updated**: _YYYY-MM-DD_
**Frameworks in scope**: _list (e.g. SOC 2 Type II, HIPAA, ISO 27001, ISO 42001)_
**Platform in use**: _e.g. SecureFrame_ — Implementation Specialist: _name (email)_

---

## 1. Current state snapshot

*Refresh when platform state materially changes. Per-session reads via cached API discovery are fine in between.*

| Item | Value | Notes |
|------|-------|-------|
| Active platform | _e.g. SecureFrame / Vanta / Drata_ | |
| **Onboarding phase** | _e.g. Getting Started — 29%_ | Per [OP #9](../AGENTS.md#9-follow-the-platforms-prescribed-sequence): no evidence-attachment work until onboarding is materially complete. |
| Frameworks enabled in platform | _list with control + requirement counts_ | |
| Total unique controls | _N_ | |
| Control health | _N healthy / N at-risk / N unhealthy / N not-tested_ | Most "unhealthy" = missing-integration, not missing-evidence |
| Integrations connected | _N (list categories)_ | List which categories are still unwired |
| API path inventory | _N paths / N resource types_ | Cache path if useful; note portal-only territory |
| Implementation Specialist | _name (email)_ | Cadence: _e.g. bi-weekly, 60min first, 30min follow-ups_ |
| Company branding in platform | _legal entity name_ | |

## 2. Identity & key personnel

| Role | Name | Email | Status |
|------|------|-------|--------|
| **Legal entity** | _name (DBA: _)_ | — | — |
| **Information Security Manager (ISM)** | _name_ | _email_ | _e.g. To be assigned in platform_ |
| **Privacy Officer / DPO** | _name (or unassigned)_ | _email_ | Required for GDPR; can default to ISM as interim |
| **Board / oversight** | _names + roles_ | _emails_ | Note independence: pre-Series companies can substitute with executive-oversight committee + ≥1 independent member, or document a substitute structure |
| **Engineering owner** | _name_ | _email_ | |
| **Operations owner** | _name (or TBD)_ | _email_ | |

## 3. Email aliases plan

Per [session-start checklist](../AGENTS.md#compliance-alias-kit) — set up in your domain provider as a batch (~10 min).

| Alias | Status | First needed in |
|-------|--------|-----------------|
| `security@<domain>` | _[ ] / [x]_ | Platform → Security email field (SOC 2 confidential reporting channel) |
| `billing@<domain>` | _[ ] / [x]_ | Platform → Billing email field |
| `privacy@<domain>` | _[ ] / [x]_ | Privacy policy publication; GDPR data-subject requests |
| `legal@<domain>` | _[ ] / [x]_ | First vendor DPA |
| `support@<domain>` | _[ ] (optional)_ | When customer-facing |
| `compliance@<domain>` | _[ ] (optional)_ | When compliance team grows beyond 1 person |

## 4. Decision log

| Date | Decision | Rationale | Status |
|------|----------|-----------|--------|
| _YYYY-MM-DD_ | _what was decided_ | _why (link operating principle if relevant)_ | _active / deferred / superseded / done_ |

## 5. Active punch list — _current phase name_

Items in flight this round/week. Move to "Done" subsection when complete; don't delete (audit trail).

- [ ] _Item 1_ — _owner_ — _link, ETA, or notes_
- [ ] _Item 2_ — _owner_

### Done
- [x] _Previous item_ — completed _YYYY-MM-DD_

## 6. Next-phase preview

What lands next per the platform's prescribed sequence. Pre-inspect early so the moment the previous phase closes, you know what to do.

- [ ] _Task 1_ — _short description + any pre-inspection notes (e.g. Loom URL, help article links)_
- [ ] _Task 2_

## 7. Deferred decisions

| Decision | Why deferred | Revisit when |
|----------|---------------|--------------|
| _decision_ | _why not now_ | _trigger that says "look at this again"_ |

## 8. Session log

| Date | Session focus | Outcome |
|------|---------------|---------|
| _YYYY-MM-DD_ | _what you worked on_ | _what shipped, what's blocked, what's next_ |

## 9. Cross-references

- Gap analysis: _path_
- Per-framework design docs: _paths_
- System design (full platform context): _path_
- Platform portal: _URL_
- Vendor onboarding doc (if applicable): _URL (note any signed-token requirements + expiry)_
- compliance-agent OSS skill: <https://github.com/zhangqi444/compliance-agent>

---

## Notes on using this template

- **Don't put gap-analysis content here.** If you find yourself writing coverage percentages or control mappings, that belongs in a separate Gap Analysis doc.
- **Don't put framework design here.** If you find yourself writing about which framework requirements apply to your product, that belongs in a per-framework Design doc.
- **Don't put evidence artifacts here.** Attach those in the compliance platform directly; the tracker can link to the platform but shouldn't duplicate evidence.
- **Do** keep this doc live. Every session updates the session log (§8), the active punch list (§5), and any new decisions (§4).
- **Do** treat the platform as the source of truth for L3 state. This doc is the source of truth for L1+L2 work-in-flight only.
