---
id: WI-112
title: "Say which tiers `check` runs, everywhere it is documented"
type: docs
status: done
branch: claude/project-thread-9pjtvx
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, F-067, ADR-0008]
epic: WI-110
children: []
---

## Proposal (rationale)

`rungs check` without a tier runs every tier. A shipped document calls it the fast tier and tells agents
to run it constantly ([assessment §4.4](../../design/evidence-evolution-2026-12-27.md)). A consumer paid minutes per run for believing it.

## Decision

`accepted` — 2026-12-28, by the owner, as part of the first milestone.

## Plan

> Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 1 · complexity S · depends on: none.

**Autonomy.** An agent can complete it alone under the recommended option.

### Requirements

- EVO-402. Every shipped sentence, the rendered fragments and `--help` agree with `selectRunnerGates`.
- Where the text means the constant loop it names the tier: `check fast`.
- A gate or test compares the shipped command table with the behaviour, so the two cannot separate again.

### Impacts

- `modules/concurrency/files/docs/concurrent-sessions.md`, the `gates` and `concurrency` fragments, this repository's `AGENTS.md`, help text, site pages that repeat it. Consumers receive it through `upgrade`.
- Risk: Repositories with custom tier names: the text must use the first declared tier, not the literal `fast`.

### Approach

- Correct the words. Changing the default to the fast tier was considered and rejected: CI, release and existing consumers call plain `check` and would silently run fewer gates.

### Acceptance criteria / tests

- A search of shipped files finds no sentence that describes plain `check` as the fast tier.
- The new check fails on the current text and passes on the corrected text.
- `check` with and without a tier behaves as before, by test.

### Out of scope

Any change to tier semantics or the default.

## Execution

Implemented 2026-12-28. The concurrency table and the `gates` and `concurrency` fragments name
`check fast` for the constant loop and say plain `check` runs every tier. `module-commands-exist` now
refuses the old wording. Selection behaviour is untouched.

## Review

Merged to `main` on 2026-12-30 as `fb749a8`, with every CI job green on Linux, Windows and macOS
(Node 22.18 and 22) on 2026-12-29.

- The extended gate fails on both original texts and passes on the corrected ones.
- It reads a wrapped sentence whole, by test.
- Existing tier tests pass unchanged.
- **Not covered:** the gate reads `modules/` only. The README and this repository's `AGENTS.md` were
  corrected by hand.
