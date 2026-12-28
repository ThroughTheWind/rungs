---
id: WI-117
title: "Give controls a way out: review, merge, retier or retire with evidence"
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, F-070, WI-114]
epic: WI-110
children: []
---

## Proposal (rationale)

`/harden-rule` adds controls and nothing takes one away ([assessment §3](../../design/evidence-evolution-2026-12-27.md)). The first real case is waiting:
`gates-self-tests-both-directions` re-verifies the installed package in every consumer run (F-070).

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 3 · complexity S · depends on: WI-114; at least one owner-reviewed report.

**Autonomy.** An agent prepares the evidence and a recommendation. The owner decides every disposition.

### Requirements

- EVO-301 to EVO-305.

### Impacts

- `modules/gates/skills/harden-rule`, `doctor --evidence <gate-id>`, the findings register's existing dispositions. No manifest field.
- Risk: Retiring a guard against a rare, serious failure. The hazard must be restated before the evidence is read.

### Approach

- Extend the skill that owns the ladder, so going up and coming down are one procedure. A new skill and per-gate review dates were rejected as overhead.

### Acceptance criteria / tests

- The one-gate view is complete for a gate that fired, one that never fired and one that could not run.
- F-070 is taken through the procedure and closed with a recorded decision, whichever way it goes.
- The procedure refuses "never fired" as the only reason, checked by a walkthrough on `site-vendored-unedited`.

### Out of scope

Automatic proposals, expiry dates, a control register.

## Execution

Not started.

## Review

Not started.
