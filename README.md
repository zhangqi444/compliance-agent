# compliance-agent

An open-source AI agent that helps engineering teams ship compliance evidence as a **side effect of doing their normal work** — across any framework, on any compliance management platform.

Works with Claude Code today. Codex, Gemini, and others can use the portable [`AGENTS.md`](./AGENTS.md) contract directly.

## Why this exists

Compliance work fails in a predictable way: engineering ships the right thing, but the evidence trail never makes it into the compliance platform. Auditors see "no recent evidence" on a control even though the underlying system is solid. Teams panic-fix the trail right before the audit.

This agent bridges the gap between **what engineering shipped** and **what auditors need to see** — automatically, continuously, and with a paper trail.

## How it's built

Gradually, by doing real compliance work. Each round adds capability **only after it's been needed at least once**. No upfront scaffolding of features we haven't proven we need.

See the [Round Log](./AGENTS.md#round-log) at the bottom of `AGENTS.md`.

## What it supports

| | Currently | Planned (contributions welcome) |
|---|---|---|
| **Compliance platforms** | SecureFrame | Vanta, Drata, Tugboat Logic / OneTrust, Hyperproof, AuditBoard, Sprinto, Scrut, Thoropass / Laika |
| **Frameworks** | Any (the L1/L2/L3 model is framework-agnostic). Detailed taxonomy in [`AGENTS.md`](./AGENTS.md#frameworks-the-agent-understands) covers SOC 2, HIPAA / HITRUST, ISO 27001 family (27017, 27018, 27701), ISO 42001, GDPR, CCPA, PCI DSS, FedRAMP, CMMC, NIST 800-53, NIST CSF, TISAX, C5, IRAP, ISMAP, ENS, … | Framework-specific deep-dive files added on demand under `frameworks/` |
| **AI tools** | Claude Code | Codex, Gemini CLI, OpenAI Agents SDK (all via portable `AGENTS.md`) |

## Status

**Round 1 — bootstrap.** Operating principles, three-layer model, framework taxonomy, and the first platform adapter (SecureFrame) are captured. No sub-commands, no scripts, no automation yet — those land only after the underlying workflow has been done by hand enough times to know what the right API is.

## Install

### Claude Code

Clone this repo and symlink the skill into your Claude Code skills directory:

```bash
git clone https://github.com/zhangqi444/compliance-agent.git
ln -s "$PWD/compliance-agent/claude/skills/compliance" ~/.claude/skills/compliance
```

Then in any Claude Code session: `/compliance`

### Other AI tools

Point your agent at [`AGENTS.md`](./AGENTS.md) — it's the complete portable contract. Platform-specific knowledge lives in [`platforms/`](./platforms/).

## Secrets

Compliance platform credentials live in environment variables only. For SecureFrame:

```bash
export SECUREFRAME_ACCESS_KEY=...
export SECUREFRAME_SECRET_KEY=...
```

Never commit. Rotate after any session that exposed them. The agent will remind you.

## Contributing

This repo is built by doing real work. To add a new platform, framework, or AI-tool adapter:

1. Open an issue describing the real compliance task you're about to do.
2. Do the task manually using the agent's [operating principles](./AGENTS.md#operating-principles) (don't rush, plan first, dive deep, etc.).
3. Capture only the knowledge you actually needed — premature scaffolding is explicitly discouraged.
4. Submit a PR with the new file + a [Round Log](./AGENTS.md#round-log) entry.

See [`AGENTS.md`](./AGENTS.md#contributing-a-new-platform-or-framework) for the full contribution flow.

## Repo map

| File | Purpose |
|------|---------|
| [`AGENTS.md`](./AGENTS.md) | Portable agent contract — operating principles, three-layer model, framework taxonomy, platform adapter contract. Loaded by any AI tool (Claude, Codex, Gemini, …). |
| [`CLAUDE.md`](./CLAUDE.md) | Claude Code repo context — points at AGENTS.md and adds Claude-specific behavior. |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Structural model — directory layout, three-layer architecture, platform adapter pattern, AI-tool wrapper pattern, round-based growth model. |
| [`docs/BRD.md`](./docs/BRD.md) | Business Requirements Document — why this exists, goals, non-goals, stakeholders, requirements, constraints. |
| [`platforms/`](./platforms/) | Per-platform adapter specs. SecureFrame today; more added per the contribution flow. |
| [`templates/`](./templates/) | Skeleton docs the agent points users at — currently `implementation-tracker.md`. See the [Document hierarchy](./AGENTS.md#document-hierarchy) section in `AGENTS.md` for what doc types exist and when to create each. |
| [`claude/skills/compliance/SKILL.md`](./claude/skills/compliance/SKILL.md) | Claude Code skill entry. |

## License

MIT. See [`LICENSE`](./LICENSE).
