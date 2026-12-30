---
id: WI-110
title: Evidence-driven evolution of Rungs
type: epic
status: accepted
branch:
created: 2026-12-28
updated: 2026-12-30
related: [ADR-0005, ADR-0012, ADR-0013, WI-101, WI-106, WI-107]
epic:
children: [WI-111, WI-112, WI-113, WI-114, WI-115, WI-116, WI-117, WI-118, WI-119, WI-120, WI-121, WI-122]
---

## Proposal (rationale)

Rungs records what its gates do and does not read the record. Reading it by hand on 2026-12-27 found
two gates doing the same work, one slow pattern costing over a third of recorded gate time, a shipped
document that contradicts the command, and a record that is absent where most sessions run. The
[assessment](../../design/evidence-evolution-2026-12-27.md) holds the measurements and the rejected
alternatives, and the [specification](../../design/evidence-layer.md) holds the proposed behaviour.

The cost of not doing this: controls keep accumulating, and nobody can say which to keep.

## Decision

`accepted` — 2026-12-30, by the owner, for a smaller Phase 2: WI-119, WI-115 without a JSON format, and
WI-116. WI-118 and ADR-0013 were left out and stay proposed.

`accepted` — 2026-12-28, by the owner, **for Phase 1 only**: WI-111, WI-112, WI-113 and WI-114, with the
ledger exception in ADR-0012. Accepting this epic accepts the direction, not its other children. Each
of those is decided on its own.

## Plan

### Requirements

- Each phase ends in a decision to continue or stop, on the evidence named in the
  [roadmap](../../roadmap.md#evidence-driven-evolution-proposed).
- No child adds a mandatory field, a register, a service or a runtime dependency.

### Impacts

- Core CLI, and the `gates`, `backlog`, `workflows`, `instructions` and `ci` modules. One accepted
  decision, [ADR-0012](../../decisions/ADR-0012-ledger-records-run-context.md).

### Approach

| Phase | Item | Complexity | Depends on |
| --- | --- | --- | --- |
| 1 | [WI-111](../archive/WI-111-separate-backlog-id-checks.md) Give each backlog id gate its own rule, and make the blocker scan fast | S | none |
| 1 | [WI-112](../archive/WI-112-state-what-check-runs.md) Say which tiers `check` runs, everywhere it is documented | S | none |
| 1 | [WI-113](../archive/WI-113-run-context-row.md) Record the context of each gate run | M | ADR-0012 (accepted) |
| 1 | [WI-114](../archive/WI-114-evidence-report.md) Report what each gate costs and how often it fires | M | none to start; WI-113 for run context in the output |
| 2 | [WI-115](WI-115-portable-check-results.md) Write a check result to a file, and read results from other checkouts | M | WI-113, WI-114 |
| 2 | [WI-116](WI-116-command-gate-time-limits.md) Let a command gate declare a time limit, and separate "could not run" from "refused" | M | WI-113 |
| 2 | [WI-118](WI-118-delivery-facts-from-git.md) Derive delivery facts from git, with coverage | M | WI-114; ADR-0013 accepted by the owner |
| 2 | [WI-119](WI-119-read-only-pilot.md) Pilot the evidence report on a private consumer, read-only | S | WI-114; owner access to the consumer |
| 3 | [WI-117](WI-117-review-a-control.md) Give controls a way out: review, merge, retier or retire with evidence | S | WI-114; at least one owner-reviewed report |
| 3 | [WI-122](WI-122-handoff-and-completion-evidence.md) Say what a stopped agent hands over, and what a finished item proves | S | none |
| 4 | [WI-121](WI-121-plan-tier-floors.md) Let a path set the lowest plan tier a change may claim | M | WI-107 accepted and shipped |
| 5 | [WI-120](WI-120-evaluation-feasibility.md) Find out whether a small replay of past tasks can detect a known difference | L | WI-115; an owner-approved token budget |
| 4 | [WI-107](WI-107-validation-routing.md) Validation routing from one declaration (already proposed) | M | its own decision |

```mermaid
flowchart LR
  A[ADR-0012 accepted] --> W113[WI-113 run row]
  B[ADR-0013 decision]
  W111[WI-111 backlog gates]
  W112[WI-112 check wording]
  W114[WI-114 report]
  W113 --> W115[WI-115 result files]
  W114 --> W115
  W113 --> W116[WI-116 time limits]
  B --> W118[WI-118 git facts]
  W114 --> W118
  W114 --> W119[WI-119 pilot]
  W119 --> W117[WI-117 control review]
  W122[WI-122 handoff wording]
  W107[WI-107 routing] --> W121[WI-121 floors]
  W115 --> W120[WI-120 evaluation spike]
```

### Acceptance criteria / tests

- By the end of Phase 3 at least one control has been merged, retiered or retired on recorded
  evidence, and no refusal that mattered was lost.
- The median full run in this repository is lower than the 2026-12-27 baseline of 11,954 ms, or the
  reason it is not is recorded.

### Out of scope

Agent execution, model routing, changed-path skipping, cross-run caching, any composite score, and
any change to a consumer repository. Dispositions and reopening conditions are in
[assessment §6](../../design/evidence-evolution-2026-12-27.md).

## Execution

Phase 1 was merged on 2026-12-30. Phase 2 is built and in review, and its pilot met the
condition for Phase 3, which awaits its own approval. Phases 4 and 5 have not started.

## Review

Not started.
