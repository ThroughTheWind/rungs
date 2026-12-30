---
id: WI-114
title: Report what each gate costs and how often it fires
type: feature
status: done
branch: claude/project-thread-9pjtvx
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, ADR-0005, WI-113]
epic: WI-110
children: []
---

## Proposal (rationale)

Every finding in [assessment §4](../../design/evidence-evolution-2026-12-27.md) came from a throwaway script over a file Rungs already writes.
`doctor` asks its two questions and leaves cost, sample size and duplicated checks unread.

## Decision

`accepted` — 2026-12-28, by the owner, as part of the first milestone.

## Plan

> Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 1 · complexity M · depends on: none to start; WI-113 for run context in the output.

**Autonomy.** An agent can build it alone. The owner reads the wording before release, because EVO-205 is a judgement.

### Requirements

- EVO-201, EVO-202, EVO-203, EVO-204, EVO-205, EVO-903.

### Impacts

- A new flag on `doctor`, one reader module shared with the budget report, documentation. The local inspector is unchanged in this item.
- Risk: "Never fired" reads as "useless". The existing question form and provenance stay attached.

### Approach

- Extend `doctor` as `--explain` did. A separate command was rejected: `doctor` already prints the ledger's questions and its limits.

### Acceptance criteria / tests

- Run against this repository's ledger as of 2026-09-16, it reproduces the shares in the assessment (44.8%, 18.5%, 18.1%).
- It names the two backlog gates as identical on the tree before WI-111 and not after.
- Fixtures: empty, legacy-only, mixed, damaged and very small ledgers.
- No file is written; a before and after hash of the repository is equal.
- It answers "what costs the most" and "what has never fired" for the private pilot consumer without a script.

### Out of scope

Structured output and other checkouts (WI-115), one-gate view (WI-117), delivery facts (WI-118), charts.

## Execution

Implemented 2026-12-28 as `rungs doctor --evidence`, reading through `collectEvidence` in
`src/evidence.ts`. Its own registry comparison found a second pair of gates that perform one check,
recorded as F-071.

## Review

Merged to `main` on 2026-12-30 as `fb749a8`, with every CI job green on Linux, Windows and macOS
(Node 22.18 and 22) on 2026-12-29.

- On this repository's ledger as of 2026-09-16 it reproduces 44.8%, 18.5% and 18.1%.
- It names the two backlog gates as identical before WI-111 and not after.
- Absent, disabled, legacy, damaged and very small ledgers have fixtures. The repository's digest is
  equal before and after a report.
- On a copy of the private consumer's ledger it reproduces the hand measurements: the same two gates
  take 51.3% and 32.7% of recorded time.
- 20,000 rows are read inside the two-second budget, by test on Linux.
- Wording (EVO-205): merged by the owner without a change.
