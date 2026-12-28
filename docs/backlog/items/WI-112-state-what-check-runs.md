---
id: WI-112
title: "Say which tiers `check` runs, everywhere it is documented"
type: docs
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, F-067, ADR-0008]
epic: WI-110
children: []
---

## Proposal (rationale)

`rungs check` without a tier runs every tier. A shipped document calls it the fast tier and tells agents
to run it constantly ([assessment §4.4](../../design/evidence-evolution-2026-12-27.md)). A consumer paid minutes per run for believing it.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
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

Not started.

## Review

Not started.
