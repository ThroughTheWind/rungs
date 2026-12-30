---
id: WI-119
title: Pilot the evidence report on a private consumer, read-only
type: spike
status: review
branch: claude/project-thread-9pjtvx
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, WI-114, WI-064]
epic: WI-110
children: []
---

## Proposal (rationale)

Every measurement in the assessment comes from this repository or one consumer with the same operator.
Before more is built, the report has to change a decision somewhere it was not designed.

## Decision

`accepted` — 2026-12-30, by the owner.

## Plan

> Requirement ids are defined in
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

Run 2026-12-30 from outside the consumer, on copies of its ledger and registry and by reading its git
history. The stop rule and the marks (act, already known, not useful) were fixed before the run.

- The ledger held 535 rows from 12 runs over 25 days. The report reproduced the two gates that take
  51.3% and 32.7% of recorded time.
- Nine observations went to the owner in a private document. Their detail stays there.
- WI-118's figures, computed once by hand: 22 of 245 finished items were later cited by a fix, 20 of
  them within eight hours. Time in progress was measurable for 66 of 334 items. Here, 0 of 95 finished
  items were later cited by a fix.
- In my opinion those figures mislead more than they inform, because most citations are finishing
  touches.

**Marks, 2026-12-30:** five of nine observations were marked act, so the stop rule does not fire. The
five are a check that runs twice in one pipeline, a full run where the fast tier would do, a slow test
of a checker that rarely changes, a command that needs a time limit, and results lost with each
pipeline run. One was sent back to qualify. Three were left unmarked, and both of WI-118's figures are
among them.

## Review

- The report changed decisions in a repository it was not designed on. One owner and 12 runs do not show
  that it generalises.
- Only read commands ran against the consumer. Its tree hash was **not** compared before and after.
