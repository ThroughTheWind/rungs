---
id: WI-120
title: Find out whether a small replay of past tasks can detect a known difference
type: spike
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, WI-115]
epic: WI-110
children: []
---

## Proposal (rationale)

Before anyone compares agents or instructions, the method has to detect a difference already known to
exist. Small samples probably cannot ([assessment §5.1](../../design/evidence-evolution-2026-12-27.md)).

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 5 · complexity L · depends on: WI-115; an owner-approved token budget.

**Autonomy.** Needs the owner's budget and task list first. An agent can then run it.

### Requirements

- Runs outside the Rungs package and adds no dependency to it.
- Tasks are frozen at a parent commit, with acceptance tests hidden from the agent.
- Trials, seeds where offered, model ids, cost and failures are all reported, including discarded runs.

### Impacts

- None on the product. A decision record saying whether a companion is worth building.
- Risk: Tasks from public history may be in training data. Prefer private or newer work.

### Approach

- Six to ten tasks, at least five trials per arm, one arm deliberately handicapped. Start with an existing harness such as Inspect AI rather than writing one.

### Acceptance criteria / tests

- The handicapped arm is distinguished at the threshold set beforehand, or the spike reports that it was not.
- The same arm run twice shows no difference at that threshold.
- Total cost is reported beside the result.

### Out of scope

Ranking models or agents. A `rungs` command. Any score.

## Execution

Not started.

## Review

Not started.
