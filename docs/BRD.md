# Business Requirements Document — `compliance-agent`

**Status:** Round 1 draft · 2026-05-17
**Owner:** repo maintainer
**Reviewers:** open

> This BRD captures the *why* and *what* of `compliance-agent`. For *how*, see [`ARCHITECTURE.md`](../ARCHITECTURE.md) and [`AGENTS.md`](../AGENTS.md). For *progress*, see the [Round Log](../AGENTS.md#round-log).

## 1. Background

Compliance work fails in a predictable way:

- Engineering ships the right control (mTLS, audit logs, encryption at rest, …).
- The evidence trail never makes it into the compliance management platform.
- Auditors see "no recent evidence" on the control even though the underlying system is solid.
- Teams panic-fix the trail right before the audit, often with stale or misleading artifacts.

This pattern repeats across every compliance framework (SOC 2, HIPAA, ISO 27001, ISO 42001, PCI DSS, FedRAMP, …) and every compliance platform (SecureFrame, Vanta, Drata, Tugboat Logic, …). It is **the** dominant failure mode in modern compliance programs.

AI agents are now capable enough to bridge this gap in real time — but doing so requires:

- A consistent **operating discipline** (compliance is high-stakes, low-feedback — the default LLM "move fast and summarize" motion is dangerous here).
- **Platform-specific knowledge** that doesn't appear in public docs (auth quirks, pagination conventions, portal SSO behavior, onboarding-doc access patterns).
- A **framework-agnostic model** so the same agent works for SOC 2 as it does for ISO 42001.

No open-source project exists today that combines these three. This repo fills that gap.

## 2. Goals

| # | Goal | Success criterion |
|---|------|-------------------|
| G1 | Reduce the engineering-to-evidence gap to near-zero for any framework, on any platform. | An engineer shipping an L1 change can attach matching L3 evidence in the same session, without leaving their AI tool. |
| G2 | Cross-platform support — same agent works against SecureFrame today, Vanta / Drata / etc. tomorrow. | Adding a new platform requires ≤ 1 file (`platforms/<name>.md`) and zero changes to core principles. |
| G3 | Cross-framework support — same agent handles SOC 2, HIPAA, ISO 27001, ISO 42001, etc. | The L1/L2/L3 model and framework taxonomy in `AGENTS.md` cover any framework an auditor might ask about without per-framework code changes. |
| G4 | Cross-AI-tool portability — Claude Code today, Codex / Gemini / others later. | A new AI-tool wrapper is a thin file that loads `AGENTS.md`; no logic duplication. |
| G5 | Open-source, contribution-friendly. | Anyone can add a platform, framework, or AI-tool wrapper following the [contribution flow](../AGENTS.md#contributing-a-new-platform-or-framework). MIT-licensed. |
| G6 | Operating discipline that prevents audit-trail corruption. | The 8 [Operating Principles](../AGENTS.md#operating-principles) gate every risky action with explicit user approval. |
| G7 | Built without premature scaffolding. | Every file in the repo traces to a real round (one real compliance task done end-to-end). No "just in case" abstractions. |

## 3. Non-goals

| # | Non-goal | Why |
|---|----------|-----|
| NG1 | A compliance-as-a-service hosted product. | Out of scope; this is a local agent toolkit. |
| NG2 | A general-purpose audit tool. | Scope is the engineering-to-evidence bridge, not full audit lifecycle. |
| NG3 | Replacing compliance management platforms. | The agent integrates with platforms, not replaces them. |
| NG4 | Policy authoring or content generation. | Templates only when added; never AI-generated regulatory text. |
| NG5 | Auditor-facing communications. | The agent never emails auditors or files attestations on behalf of humans. |
| NG6 | A platform-agnostic CLI before 3+ platforms exist. | Premature abstraction. |

## 4. Stakeholders & users

| Role | Needs |
|------|-------|
| **Engineering team** | Wants to ship secure code without compliance work eating their week. |
| **Compliance owner / DPO** | Wants the evidence trail to be complete and current without chasing engineers. |
| **Implementation Specialist (vendor-side)** | Wants the customer to make onboarding-milestone progress without hand-holding every integration. |
| **Auditor** | Wants to see fresh, traceable evidence with commit links and clear L1→L3 mapping. (Not a direct user of the agent; downstream beneficiary.) |
| **OSS contributors** | Want a clean contribution path to add new platforms, frameworks, or AI-tool wrappers. |

## 5. Functional requirements

### FR1 — Operating principles
The agent MUST follow the 8 [Operating Principles](../AGENTS.md#operating-principles) for every compliance task: don't rush · step by step · plan first · dive deep · track progress visibly · wait for approval before risky actions · document as you go · surface confusion never hide it.

### FR2 — Three-layer model
The agent MUST trace every compliance gap to root cause across L1 (Engineering), L2 (Operational), and L3 (Platform Evidence) before recommending a fix. A green L1 is not sufficient — L3 freshness must be checked.

### FR3 — Platform adapter contract
Each compliance platform adapter MUST answer five capability questions: Discover, Inspect, Attach, Status, Search. Documented in `platforms/<name>.md`.

### FR4 — Framework taxonomy
The agent MUST recognize the major compliance framework families (trust services, healthcare, information security management, AI governance, privacy, payment, government, regional) and apply framework-appropriate evidence patterns.

### FR5 — Risky-action gating
The agent MUST require explicit user approval before any state-changing action outside the local working directory (evidence attachment, control status changes, vendor communications, `git push`, …).

### FR6 — Secrets handling
Platform credentials MUST live in environment variables only. The agent MUST refuse to commit secrets even when asked, and MUST remind the user to rotate credentials that appeared in chat.

### FR7 — Documentation discipline
Every code or design change MUST update at least one of: `AGENTS.md`, `CLAUDE.md`, `ARCHITECTURE.md`, `README.md`, `platforms/<name>.md`, `docs/BRD.md` — per the checklist in [`CLAUDE.md`](../CLAUDE.md#documentation-update-rule).

### FR8 — Round-based growth
New capability MUST land via a "round" — one real compliance task done end-to-end. Reusable patterns are harvested into the repo **only after they've been reused at least once.** Each round logs an entry in the [Round Log](../AGENTS.md#round-log).

### FR9 — Cross-AI portability
The portable contract MUST live in `AGENTS.md`. AI-tool-specific wrappers (`claude/`, future `codex/`, `gemini/`) MUST be thin — load and reference the contract, do not duplicate it.

## 6. Non-functional requirements

| # | Requirement | Rationale |
|---|-------------|-----------|
| NFR1 | Open-source under MIT license. | Maximum permissiveness; aligns with goal G5. |
| NFR2 | No hosted services or external dependencies. | Runs entirely in the user's AI tool of choice; no vendor lock-in to this project. |
| NFR3 | Repo readable in < 30 minutes for a new contributor. | Onboarding friction blocks contributions. Maintained by keeping each doc focused and pointing at related docs instead of duplicating. |
| NFR4 | Zero secrets in repo at any commit. | Audit trail integrity. Enforced by `.gitignore`, secrets-rotation reminders, and an explicit FR6. |
| NFR5 | Cross-platform install (macOS, Linux, Windows + WSL). | Common dev environments. |
| NFR6 | AI-tool agnostic. | A change that locks the agent to Claude Code is a regression. |

## 7. Constraints

| # | Constraint | Source |
|---|-----------|--------|
| C1 | Operating principles are non-negotiable. | Compliance work is high-stakes, low-feedback — defaults cannot be relaxed. |
| C2 | Local commits are free; pushes require explicit user approval. | OP #6 (wait for approval before risky actions). |
| C3 | Real API keys must never appear in any committed file. | OP #6 + NFR4. Includes example/illustrative code. |
| C4 | Platform-specific knowledge that is org-specific (Implementation Specialist contacts, branding, state-snapshot numbers) lives only in local, gitignored files. | Open-source positioning — no per-customer leakage. |
| C5 | No automated commits or pushes by the agent without explicit user approval per session. | OP #6. |

## 8. Out of scope (this BRD)

- Specific framework deep-dives. Per-framework details land in `frameworks/<name>.md` on demand.
- Specific platform deep-dives. Per-platform details land in `platforms/<name>.md` on demand.
- Round PRDs. Each non-trivial round may get its own `docs/round-N-PRD.md` if scope warrants; not required for trivial rounds.
- Pricing, monetization, or hosted-service plans. Out of scope for an open-source toolkit.

## 9. Open questions

| # | Question | Decision needed by |
|---|----------|--------------------|
| Q1 | Do we publish the repo immediately or wait until 2+ platforms exist? | First push (currently held locally). |
| Q2 | When should `codex/` and `gemini/` wrappers land? Round-driven (when a user runs a Codex/Gemini compliance task) or pre-emptive (to maximize discoverability)? | Round 3 or sooner. |
| Q3 | Should `docs/round-N-PRD.md` be required for every round, or only non-trivial ones? | After Round 2 retro. |
| Q4 | License: MIT chosen. Reconsider if any contribution requires a stronger copyleft? | Re-evaluate annually or on first major contribution. |

## 10. Revision history

| Date | Round | Change |
|------|-------|--------|
| 2026-05-17 | 1 | Initial BRD draft. |
