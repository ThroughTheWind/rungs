---
id: WI-114
title: Report what each gate costs and how often it fires
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, ADR-0005, WI-113]
epic: WI-110
children: []
---

## Proposal (rationale)

Every finding in [assessment §4](../../design/evidence-evolution-2026-12-27.md) came from a throwaway script over a file Rungs already writes.
`doctor` asks its two questions and leaves cost, sample size and duplicated checks unread.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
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

Not started.

## Review

Not started.
