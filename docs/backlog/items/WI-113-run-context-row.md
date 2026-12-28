---
id: WI-113
title: Record the context of each gate run
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, ADR-0005, ADR-0012, F-068]
epic: WI-110
children: []
---

## Proposal (rationale)

A ledger row cannot be tied to a revision, a requested tier or a surface, so no comparison before and
after a change is possible ([assessment §2](../../design/evidence-evolution-2026-12-27.md), §3). 13,352 of 16,088 rows here have no run id at all.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 1 · complexity M · depends on: ADR-0012 point 1 accepted by the owner.

**Autonomy.** An agent can complete it alone once ADR-0012 point 1 is accepted. The field list is fixed; adding a field needs the owner.

### Requirements

- EVO-101, EVO-102, EVO-103, EVO-105, EVO-901, EVO-902, EVO-904, EVO-905.

### Impacts

- `src/check.ts` `appendLedger` and `checkCommand`, the interface worker, `land`, the ejected runner, the ledger pins printed by `doctor`, `modules/gates` documentation.
- Risk: Reading git state is slow on some Windows checkouts. Measure before choosing how to detect untracked files.

### Approach

- One additional line per run, written with the gate rows in a single append. Repeating the context on every gate row was rejected: it multiplies size by the gate count and lets rows of one run disagree.

### Acceptance criteria / tests

- A test asserts the exact key set of the run row, so an added field fails.
- Fixtures cover clean, modified, untracked, detached, no-commit and non-git directories.
- The 0.5.0 `doctor` and budget report, run from the published package against a new ledger, give the same answers as before.
- An unwritable ledger leaves the exit code unchanged.
- Added time measured on the CI matrix against EVO-902.

### Out of scope

Reasons for a gate that could not run (WI-116), files from other checkouts (WI-115), any work item, session or agent field.

## Execution

Not started.

## Review

Not started.
