---
id: WI-107
title: Validation routing from one declaration
type: feature
status: proposed
branch:
created: 2026-09-15
updated: 2026-09-15
related: [WI-101, ADR-0008, ADR-0011]
epic:
children: []
---

## Proposal (rationale)

[WI-101](../archive/WI-101-operator-workflow-extensions.md)'s Pilot B showed that one `[[route]]`
declaration mapping path patterns to registered gate ids can produce both the instruction matrix
the shipped `AGENTS.md` template leaves blank and a read-only explanation of which gates guard a
set of changed paths, with uncovered paths, unrouted gates, missing ids, hooks and explain-only
detectors named as such, and a handoff derived through the CLI's own cumulative tier rule
(ADR-0008) that discloses the additional gates the tier runs. On this repository every gate is
tiered `fast`, so the handoff is the whole registry; the value here is the explanation and the
gap lists, not a shorter run. The [decision record](../../design/workflow-extensions-2026-09-15.md)
holds the evidence and the harness defect it found (a vacuous tier for an empty match).

## Decision

Awaiting decision. Opened by WI-101 as one of its at-most-two proposals; the spike does not accept
it. Proposed running cost: one declaration per repository, maintained when a gate or surface is
added; the `unroutedGates` and `missing` reports are what make the maintenance visible.

## Plan

> To be filled if accepted. The contract to implement is the one the pilot tested.

### Requirements

- `gates`: optional `[[route]]` tables in `.ai/gates.toml` (or a sibling file, to decide); a gate
  `gates-routes-resolve` refusing a route that names no registered gate, **gated**.
- `instructions`: `rungs render` derives a managed `validation-matrix` block from the declaration.
- CLI: a read-only `rungs route [path…]` (or `check --explain-routes`, to decide) that prints the
  explanation for supplied paths or a read-only Git comparison, never runs a gate and never invents
  a per-gate command. Tier semantics stay ADR-0008's.
- Local inspector: the explanation beside the check plan, clearly separate from the plan's real
  selection.

### Impacts

- `gates` and `instructions` tables, the render pipeline, help and docs claims, one CLI surface.
  Selection and execution of checks are unchanged.

### Approach

- Port `spikes/WI-101/routing.mjs` into the render and check code paths with both-direction
  self-tests; delete the harness when it lands.

### Acceptance criteria / tests

- The pilot's fixture set passes through the shipped code; a fresh `init` renders the matrix from
  an empty declaration as the placeholder row; editing the declaration changes matrix and
  explanation together; no gate runs from the explanation path.

### Out of scope

Per-gate execution, changed-path gate selection or skipping, any claim that a matched set is
sufficient validation, WI-106's relationships.

## Execution

Not started.

## Review

Not started.
