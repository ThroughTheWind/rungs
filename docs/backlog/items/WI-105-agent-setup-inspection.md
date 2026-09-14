---
id: WI-105
title: Inspect repository agent setup — skills, instructions, scoped rules and hooks
type: feature
status: accepted
branch:
created: 2026-09-14
updated: 2026-09-14
related: [WI-100, WI-103, WI-104, ADR-0001, ADR-0010, ADR-0011]
epic:
children: []
---

## Proposal (rationale)

The local inspector shows work, gates, installation and diagnostics, but not the part of the
repository the operator's coding agent actually reads: skills, entry instruction documents, the
path-scoped rules and their rendered copies, and lifecycle hooks. Today that setup is spread over
`.claude/`, `.ai/rules/`, the render report, the gate registry and harness settings, and the only
way to see what is present is to open each file. One coherent, inert inspection view over the
existing installation, detection, manifest and rendering data lets the operator answer "what does
my agent have in this repository" without inferring anything the files do not say. Requested by
the operator on 2026-09-14 as the second of two interface increments; the first is
[WI-104](../archive/WI-104-contextual-prompt-handoffs.md).

## Decision

Accepted 2026-09-14 by the operator's explicit implementation request ("Proceed with both
increments"). Planning follows on this item's own branch after WI-104 lands; acceptance authorizes
inspection only, never skill installation, editing, global machine inventory or agent execution.

## Plan

> Filled when execution starts.

### Requirements

- To be written.

### Impacts

- To be written.

### Approach

- To be written.

### Acceptance criteria / tests

- To be written.

### Out of scope

- Skill installation, editing, global machine inventory and agent execution (stated at
  acceptance; the plan restates the full boundary).

## Execution

Not started.

## Review

Pending.
