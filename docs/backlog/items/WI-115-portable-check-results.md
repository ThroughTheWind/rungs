---
id: WI-115
title: Write a check result to a file, and read results from other checkouts
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, F-068, WI-113, WI-114]
epic: WI-110
children: []
---

## Proposal (rationale)

The ledger dies with a cloud container or temporary worktree ([assessment §4.5](../../design/evidence-evolution-2026-12-27.md)). A file the owner chooses to
keep closes that gap with no service and no network access by Rungs.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 2 · complexity M · depends on: WI-113, WI-114.

**Autonomy.** An agent can complete it alone. Enabling it in any repository's CI is the owner's decision.

### Requirements

- EVO-106, EVO-206, EVO-207.

### Impacts

- `check`, `doctor`, the `ci` module's workflow (commented example), a documented schema.
- Risk: Findings may quote private text. The option states this in its help.

### Approach

- One JSON document per run. Committing the ledger was rejected: it conflicts on every branch and puts machine history in the repository.

### Acceptance criteria / tests

- Round trip: a result written in one checkout and read in another adds exactly one run.
- Reading the same file twice adds it once; a conflicting copy is named and excluded.
- A malformed, oversized or newer-schema file is refused by name and nothing is executed.
- Exit codes match with and without the option for pass, fail and error.

### Out of scope

Uploading, fetching from a CI provider, signing results.

## Execution

Not started.

## Review

Not started.
