---
id: WI-106
title: Declared work relationships and explicit session references
type: feature
status: proposed
branch:
created: 2026-09-15
updated: 2026-09-15
related: [WI-101, WI-100, ADR-0008, ADR-0011]
epic:
children: []
---

## Proposal (rationale)

[WI-101](../archive/WI-101-operator-workflow-extensions.md)'s Pilot A showed, on fixtures and on this
repository, that one optional frontmatter field (`depends_on`) and one optional declared line in
the session document (`active-items:`) can be explained mechanically without inferring anything
from `related`, epic membership, branch names or prose: satisfied, unsatisfied, terminal,
unresolved, ambiguous and invalid edges; consistent, inconsistent and contradictory session
references. Applied to the historical session that produced [F-056](../FINDINGS.md), the explicit
line reports the contradiction; the undeclared prose form is listed and never judged. The
[decision record](../../design/workflow-extensions-2026-09-15.md) holds the evidence, including
the cost that 105 existing records declare nothing.

## Decision

Awaiting decision. Opened by WI-101 as one of its at-most-two proposals; the spike does not accept
it. Proposed running cost: one id list per item at planning, one line per session close, and the
maintenance of both when scope changes.

## Plan

> To be filled if accepted. The contract to implement is the one the pilot tested; the finite
> scope below is a proposal, not a plan.

### Requirements

- `backlog`: optional `depends_on` in item frontmatter; a gate on shape and resolution only (self,
  duplicate, missing, ambiguous ids, cycles) that is **gated**; an explain-only explanation of
  satisfied/unsatisfied/terminal edges that is **review-only** by declaration (ADR-0011 shape).
- `session`: optional `active-items:` line; a gate `session-active-items-current` that refuses a
  declared id whose canonical record is in a completing or terminal status, **gated**; prose is
  never read.
- Custom statuses: completion classes declared in module parameters; an undeclared status is
  `unsupported`, never guessed.
- The local inspector shows the explanation in work evidence without a readiness score.

### Impacts

- `backlog` and `session` module tables and skills (`/work-item`, `/close-session` gain one line
  each); the interface's work evidence; documentation of the two fields. No new register.

### Approach

- Port `spikes/WI-101/relationships.mjs` into an engine with both-direction self-tests; delete the
  harness when the engine lands.

### Acceptance criteria / tests

- The pilot's fixture set passes through the shipped engine; F-056's explicit form fails the gate
  on a fixture and the undeclared form does not; a consumer install shows the fields documented and
  the gates registered; F-056 is closed only after a consumer session with the line is observed.

### Out of scope

Inferred dependencies, readiness or priority scores, session age or prose-quality checks, any
change to `related`/`epic` semantics, WI-107's routing.

## Execution

Not started.

## Review

Not started.
