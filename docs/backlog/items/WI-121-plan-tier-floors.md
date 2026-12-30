---
id: WI-121
title: Let a path set the lowest plan tier a change may claim
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, WI-107, ADR-0008]
epic: WI-110
children: []
---

## Proposal (rationale)

The author of a change declares its plan tier, and an agent has every reason to choose the cheaper one.
A path is a weak proxy for risk, but it is the one signal an author cannot argue with.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 4 · complexity M · depends on: WI-107 accepted and shipped.

**Autonomy.** Needs the owner's choice of floors. An agent can build the mechanism.

### Requirements

- EVO-501 to EVO-504.

### Impacts

- The `[[route]]` table, `modules/workflows/rules/planning-tiers.md`, `land`.
- Risk: Floors set too wide send trivial work through heavy process, and people route around it.

### Approach

- Reuse plan tiers 0 to 2. A separate Tier 0 to 3 scale was rejected: Rungs already has three numbered ladders. Independent review becomes something a Tier 2 floor may require.

### Acceptance criteria / tests

- A change touching a floored path with a lower declared tier is refused at `land`; raising the tier or splitting the change passes.
- Adding a floored file after classification is caught without anyone reclassifying.
- Editing the declaration requires the highest floor.
- Replayed over past changes in this repository, the share given a higher tier is reported before it is switched on.

### Out of scope

Inferring risk from content, size or author. Skipping any gate.

## Execution

Not started.

## Review

Not started.
