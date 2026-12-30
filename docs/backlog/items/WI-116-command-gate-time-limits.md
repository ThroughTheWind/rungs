---
id: WI-116
title: "Let a command gate declare a time limit, and separate \"could not run\" from \"refused\""
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, WI-113]
epic: WI-110
children: []
---

## Proposal (rationale)

A `command` gate runs through `execSync` with no limit, so a hung validator holds a session or a
`land` indefinitely. A missing shell and a real refusal look the same in the record.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 2 · complexity M · depends on: WI-113.

**Autonomy.** An agent can complete it, with evidence from all three CI platforms before review.

### Requirements

- EVO-104, EVO-403.

### Impacts

- `src/check.ts` `runGates` and `runGatesObserved`, `land` attribution, the ejected runner, `modules/gates` documentation.
- Risk: Exit code 127 is a shell convention, not proof. The record says "could not start" only when the shell reports it.

### Approach

- Optional per-gate `timeout_ms`, no default. A global default was rejected: it would fail healthy slow gates on upgrade.

### Acceptance criteria / tests

- A gate that starts a child and grandchild leaves neither running after expiry on Windows, macOS and Linux.
- Timeout, missing command and refusal give three distinct records, and all three block.
- `land` treats a timeout as unattributable, never as inherited.
- A registry with no limit behaves as before.

### Out of scope

Retries, parallel gates, time limits for declared engines.

## Execution

Not started.

## Review

Not started.
