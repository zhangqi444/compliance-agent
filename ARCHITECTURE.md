# ARCHITECTURE.md

Structural model for `compliance-agent`. For *what* the agent does, see [`AGENTS.md`](./AGENTS.md). This file describes *how the repo is organized* so contributors and tools can navigate it.

## Directory layout

```
compliance-agent/
├── README.md                  Public entry point.
├── LICENSE                    MIT.
├── AGENTS.md                  Portable agent contract (any AI tool).
├── CLAUDE.md                  Claude Code repo context (delta on AGENTS.md).
├── ARCHITECTURE.md            This file.
├── .gitignore                 Secrets, discovery artifacts, OS/editor noise.
│
├── docs/                      Long-form docs (BRD, future PRDs, ADRs).
│   └── BRD.md                 Business Requirements Document.
│
├── platforms/                 Per-platform adapter specs + automation scripts.
│   └── secureframe/           First adapter (Round 1 spec; Round 4 added automation scripts).
│       ├── README.md          Platform spec (auth, API surface, portal, gotchas).
│       └── scripts/           Playwright automation (launcher + lib + inspect).
│
├── frameworks/                Per-framework deep-dive (added on demand).
│                              Empty in Round 1 — taxonomy lives in AGENTS.md until a real task needs more.
│
├── templates/                 Skeleton docs the agent points users at.
│   └── implementation-tracker.md  Live tracker template (added Round 3).
│                              See "Document hierarchy" in AGENTS.md for the 4-doc model
│                              (design / gap analysis / tracker / evidence) this template fits into.
│
└── claude/                    Claude-Code-specific wrapper.
    └── skills/
        └── compliance/
            └── SKILL.md       /compliance entry point.

Future AI-tool wrappers (codex/, gemini/) follow the same pattern.
```

## Architectural backbone — the three-layer model

The entire agent is organized around one universal model. Every compliance control, every task, every script the agent ever runs maps to one of three layers:

```
┌─────────────────────────────────────────────────────────────┐
│  L1 — Engineering                                           │
│  "Does the system do the thing?"                            │
│  Owner: Engineering                                         │
│  Lives in: code, infra, design docs                         │
│  Evidence type: commits, CI output, infra-as-code, runtime  │
│                  configs, design doc status                 │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  L2 — Operational                                           │
│  "Do we have a process for it?"                             │
│  Owner: Engineering + Operations                            │
│  Lives in: runbooks, vendor list, personnel records, policies│
│  Evidence type: signed DPAs, training records, access       │
│                  reviews, incident drill logs, vendor       │
│                  assessments                                │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  L3 — Platform Evidence                                     │
│  "Can we prove it to an auditor?"                           │
│  Owner: Compliance (Eng+Ops contribute)                     │
│  Lives in: compliance management platform (SecureFrame,     │
│             Vanta, Drata, …)                                │
│  Evidence type: test attachments, policy publication,       │
│                  framework attestation, auditor packages    │
└─────────────────────────────────────────────────────────────┘
```

A control isn't complete until all three layers are green. The agent's job is to keep them honest with each other — L1 without L3 fails audits; L3 without L1 is fraud.

## Adapter pattern — platforms

Every supported compliance management platform gets one `platforms/<name>.md` file describing six things:

1. **Authentication** — where credentials live, header format, token rotation.
2. **API surface** — base URL, response envelope, pagination convention, OpenAPI spec location.
3. **Core endpoints** — manual-use cheat sheet (list controls, attach evidence, inspect framework, etc.).
4. **Portal access** — URLs and any SSO / cookie / CDP caveats.
5. **Onboarding-doc access** — vendor knowledge bases, signed URLs, hub IDs.
6. **Common gotchas** — what trips up first-time integrators.

Plus a **capability mapping** back to the generic [platform adapter contract](./AGENTS.md#platform-adapter-contract): Discover / Inspect / Attach / Status / Search.

```
                  ┌──────────────────────┐
                  │  Agent (Claude/Codex)│
                  │   loads AGENTS.md +  │
                  │   platforms/<name>.md│
                  └──────────┬───────────┘
                             │
       ┌─────────────────────┼─────────────────────┐
       ▼                     ▼                     ▼
  platforms/             platforms/            platforms/
  secureframe/           vanta/ (planned)      drata/ (planned)
       │                     │                     │
       ▼                     ▼                     ▼
  SecureFrame REST       Vanta REST            Drata REST
  + portal               + portal              + portal
```

Each platform implements the same generic capability contract; the spec file documents the platform-specific way of meeting it. Scripts and CLI helpers (when added in later rounds) live alongside the spec under `platforms/<name>/`.

## Adapter pattern — frameworks

Frameworks are organized by **family** (see [AGENTS.md → Frameworks the agent understands](./AGENTS.md#frameworks-the-agent-understands)). Family-level character notes live in `AGENTS.md`; per-framework deep-dive files in `frameworks/<name>.md` are added **only when a real round needs detail beyond the family note**.

Premature `frameworks/soc2.md` files (added because SOC 2 exists, not because the agent had to learn something specific) are explicitly out of scope. The empty `frameworks/` directory in Round 1 reflects this — there's nothing in it because nothing has been needed yet.

## AI-tool wrapper pattern

The agent contract in `AGENTS.md` is portable. Each AI tool gets a thin wrapper that loads the contract and adds tool-specific glue:

| AI tool | Wrapper location | Glue it adds |
|---------|------------------|--------------|
| **Claude Code** | `claude/skills/compliance/SKILL.md` | Slash command (`/compliance`), TodoWrite preference, dedicated-tool preference, behavioral overrides for the skill scope. |
| Codex (planned) | `codex/` | TBD when first round adds Codex support. |
| Gemini (planned) | `gemini/` | TBD when first round adds Gemini support. |

The wrappers are **thin by design** — they should not duplicate `AGENTS.md` content, only reference it. If you find yourself copy-pasting content from `AGENTS.md` into a wrapper, you're doing it wrong.

## Growth model — rounds

The repo grows in **rounds**. One round = one real compliance task done end-to-end. Reusable patterns harvested from the task land in the repo **only after they've been reused at least once.**

```
   Plan ─► Do (real compliance work) ─► Review ─► Harvest ─► Log round
   ▲                                                              │
   └──────────────────────────────────────────────────────────────┘
```

This is compound-engineering style (each unit of work makes the next unit easier). The anti-pattern this prevents: shipping a 50-file abstraction layer "just in case" before any real workflow has been exercised. Round 1 is intentionally minimal because Round 1 *didn't need* anything more.

The [Round Log](./AGENTS.md#round-log) at the bottom of `AGENTS.md` is the canonical history of what was added when and why.

## Secrets model

| Secret | Lives in | Never in |
|--------|----------|----------|
| `SECUREFRAME_ACCESS_KEY` / `SECUREFRAME_SECRET_KEY` | Environment variables | Git, chat logs, doc files, code |
| Future-platform credentials (Vanta tokens, Drata API keys, …) | Environment variables | Git, chat logs, doc files, code |
| Per-org Vitally hub IDs and other signed-URL tokens | Local-only files (excluded by `.gitignore`) | Git |

The agent is required to:

1. Refuse to commit secrets even when asked.
2. Remind the user to rotate any credential that appeared verbally in a chat session.
3. Use only env-var references in committed example code.

## Non-goals (architectural)

- **No platform-agnostic CLI in this repo.** Each adapter exposes its own scripts (when added). A meta-CLI on top is deferred until 3+ platforms exist.
- **No client SDK.** This is an agent toolkit, not a compliance-as-a-service product.
- **No hosted service.** Everything runs locally in the user's AI tool of choice.
- **No vendor-specific UI.** Portal access is documented but not abstracted.
