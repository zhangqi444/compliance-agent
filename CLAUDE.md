# CLAUDE.md

Claude Code repo context for [`compliance-agent`](./README.md).

## Read first

1. [`AGENTS.md`](./AGENTS.md) — the **portable agent contract**. Operating principles, three-layer model, framework taxonomy, platform adapter contract. This is the source of truth for how the agent behaves; everything in this file is just Claude-specific delta on top of it.
2. [`ARCHITECTURE.md`](./ARCHITECTURE.md) — directory layout, platform adapter pattern, AI-tool wrapper pattern, round-based growth model.
3. The relevant [`platforms/<name>.md`](./platforms/) for whichever compliance platform is in scope this session.

If a conversation in this repo doesn't make sense without reading those, **read them first** — don't improvise.

## Claude Code specifics

These supplement, not replace, the operating principles in `AGENTS.md`:

- **Always use the TodoWrite tool** for any compliance task with 3+ steps. Update status in real time. The user should never have to ask "where are we." (This concretizes Operating Principle #5.)
- **The `/compliance` slash command** is the entry point. It loads from [`claude/skills/compliance/SKILL.md`](./claude/skills/compliance/SKILL.md), which references this file and `AGENTS.md`.
- **Never run `git push`** in this repo without explicit user approval — even on a personal fork. Pushing is a Risky Action (Operating Principle #6).
- **Never commit secrets.** Compliance-platform API keys live in env vars (`SECUREFRAME_ACCESS_KEY` / `SECUREFRAME_SECRET_KEY` for SecureFrame; equivalents per platform). The `.gitignore` blocks `.env*` and `secrets/`.
- **Prefer dedicated tools over Bash**: Read, Edit, Write, Glob, Grep over `cat`, `sed`, `find`, `grep`.

## Round-based growth — what to add and when

This repo is built by **doing real compliance work**, not by upfront design. Before adding any file, ask:

- Has this knowledge or pattern been **needed at least once** in a real round?
- Will it be **reused** in the next round?
- Is the user asking for it explicitly?

If "no" to all three, **don't add it.** Premature scaffolding is the failure mode this repo is explicitly designed to avoid.

When something does land, log it in the [Round Log](./AGENTS.md#round-log) at the bottom of `AGENTS.md`.

## Documentation update rule

After any code or design change, self-iterate through this checklist before reporting the task done:

| File | Update when |
|------|-------------|
| [`AGENTS.md`](./AGENTS.md) | Operating principles, framework taxonomy, platform adapter contract, or contribution flow changes. Always add a Round Log entry. |
| [`CLAUDE.md`](./CLAUDE.md) | Claude-Code-specific behavior changes (slash commands, tool preferences, hook behavior). |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Directory layout, adapter pattern, AI-tool wrapper pattern, or three-layer model changes. |
| [`README.md`](./README.md) | User-facing changes — install, status, repo map. |
| [`platforms/<name>.md`](./platforms/) | Platform-specific knowledge changes (API auth, endpoints, portal access, gotchas). |
| [`templates/<name>.md`](./templates/) | Template skeletons the agent points users at (currently `implementation-tracker.md`). Update when the doc-hierarchy model in `AGENTS.md` changes or when a real round surfaces a missing section/guard-rail. |
| [`docs/BRD.md`](./docs/BRD.md) | Scope, goals, non-goals, or success criteria change. Rare. |

If you touched code or docs and **didn't** update at least one of these, you probably missed something.

## What this repo is NOT

- Not tied to any specific organization.
- Not tied to any specific compliance platform (SecureFrame is the first adapter; the architecture supports more).
- Not tied to any specific framework (the L1/L2/L3 model is universal).
- Not tied to Claude Code (other AI tools wrap via `AGENTS.md`).

If a change would lock the repo to any of those, push back.
