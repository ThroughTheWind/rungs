---
id: WI-122
title: Say what a stopped agent hands over, and what a finished item proves
type: docs
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, WI-106]
epic: WI-110
children: []
---

## Proposal (rationale)

The bounded-invocation rule asks for a terminal artifact without saying what is in it, and an item can
reach `done` with a Review section that names no revision or command.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 3 · complexity S · depends on: none.

**Autonomy.** An agent can draft it. The owner approves the wording, since it ships to every consumer.

### Requirements

- EVO-601, EVO-602, EVO-603.

### Impacts

- `modules/workflows/rules/bounded-invocation.md`, the backlog template's Review section, `/work-item`.
- Risk: It turns into a form. If a field is routinely empty, remove it.

### Approach

- Extend three existing texts. A handoff file format was rejected: the item's Execution section already has a place for it.

### Acceptance criteria / tests

- The added always-loaded text is zero lines; the rule and template load only when used.
- Two real stopped tasks are written up in the shape and a fresh session continues each without asking what was tried.
- "Not verified" appears in the template as an allowed answer.

### Out of scope

Enforcing budgets, which belongs to the harness. Any claim of isolation.

## Execution

Not started.

## Review

Not started.
