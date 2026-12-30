---
id: WI-118
title: Derive delivery facts from git, with coverage
type: feature
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, ADR-0013, WI-114]
epic: WI-110
children: []
---

## Proposal (rationale)

Nothing local says what happens after work is called done. Git holds two facts that need no judgement:
status transitions, and later fixes that cite a finished item. Both are incomplete ([assessment §4.7](../../design/evidence-evolution-2026-12-27.md)).

## Decision

Awaiting the owner. **Left out of Phase 2 on 2026-12-30**: the pilot in WI-119 tries the figures once by
hand, and the owner judges them before anything is
built. The owner left both figures unmarked, so nothing here asks for the feature.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 2 · complexity M · depends on: WI-114; ADR-0013 accepted by the owner.

**Autonomy.** Needs the owner's decision on ADR-0013 first. An agent can then complete it.

### Requirements

- EVO-208.

### Impacts

- The report from WI-114, the configured backlog root and prefix, git history reading.
- Risk: Misread as rework. ADR-0013 names the trigger that removes it.

### Approach

- Read history when asked and store nothing. Durations are shown only for items that recorded both ends.

### Acceptance criteria / tests

- On this repository it reports coverage consistent with 13 of 101 item histories having recorded `in_progress` on `origin/main` at `6c9277a`.
- Renumbered, archived, duplicated and squashed items have fixtures.
- No figure prints without its denominator, by test.
- No output names or groups by author.

### Out of scope

Pull-request timings, which need a forge API. Any rate, score or trend verdict.

## Execution

Not started.

## Review

Not started.
