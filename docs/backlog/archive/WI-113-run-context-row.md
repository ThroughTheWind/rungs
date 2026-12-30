---
id: WI-113
title: Record the context of each gate run
type: feature
status: done
branch: claude/project-thread-9pjtvx
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, ADR-0005, ADR-0012, F-068]
epic: WI-110
children: []
---

## Proposal (rationale)

A ledger row cannot be tied to a revision, a requested tier or a surface, so no comparison before and
after a change is possible ([assessment §2](../../design/evidence-evolution-2026-12-27.md), §3). 13,352 of 16,088 rows here have no run id at all.

## Decision

`accepted` — 2026-12-28, by the owner, as part of the first milestone.

## Plan

> Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 1 · complexity M · depends on: ADR-0012, accepted 2026-12-28.

**Autonomy.** An agent can complete it alone now that ADR-0012 is accepted. The field list is fixed; adding a field needs the owner.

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

Implemented 2026-12-28. `src/evidence.ts` builds the row, and `check`, the ejected runner and the
interface's check job write it in the same append as the gate rows.

Deviations, with reasons:

- The requested tier is in `requested`, not `tier`. Version 0.5.0 sums `ms` by `tier` and would have
  counted a run asked for `fast` twice.
- `land` is not a recorded surface. It checks scratch trees and has never written to the ledger;
  starting to would have changed what existing counts mean.

## Review

Merged to `main` on 2026-12-30 as `fb749a8`, with every CI job green on Linux, Windows and macOS
(Node 22.18 and 22) on 2026-12-29.

- A test asserts the exact key set, and that the row holds no path.
- Fixtures cover clean, modified, staged, untracked, detached, no-commit and non-git directories.
- The published 0.5.0 `doctor` printed byte-identical output with and without run rows.
- An unwritable ledger warns and leaves the exit code at 0.
- Added time was a median of 47 ms on Linux. The tests pass on Windows and macOS. The 150 ms budget
  itself was **not measured** there.
