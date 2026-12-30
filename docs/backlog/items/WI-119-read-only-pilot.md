---
id: WI-119
title: Pilot the evidence report on a private consumer, read-only
type: spike
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, WI-114, WI-064]
epic: WI-110
children: []
---

## Proposal (rationale)

Every measurement in the assessment comes from this repository or one consumer with the same operator.
Before more is built, the report has to change a decision somewhere it was not designed.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 2 · complexity S · depends on: WI-114; owner access to the consumer.

**Autonomy.** An agent runs it. The owner grants access and judges whether each observation was worth acting on.

### Requirements

- No file, setting, gate or workflow in the consumer changes.
- Private detail stays out of this repository; only aggregates about Rungs return.

### Impacts

- None on the product. Produces findings here and a private note for the consumer's owner.
- Risk: One operator again. It tests usefulness to an owner, not generality.

### Approach

- Run the unreleased CLI from outside the consumer against a copy of its ledger and history. The protocol and its thresholds are fixed before the run.

### Acceptance criteria / tests

- The report reproduces the hand measurements of 2026-12-27 within rounding.
- The owner marks each observation act, already known, or not useful. **Stop rule:** if none is marked act, Phase 3 does not start.
- The consumer's tree hash is equal before and after.

### Out of scope

Changes to the consumer, comparison of agents or models, new instrumentation.

## Execution

Not started.

## Review

Not started.
