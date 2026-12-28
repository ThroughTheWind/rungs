---
id: WI-111
title: Give each backlog id gate its own rule, and make the blocker scan fast
type: chore
status: proposed
branch:
created: 2026-12-28
updated: 2026-12-28
related: [WI-110, F-065, F-066]
epic: WI-110
children: []
---

## Proposal (rationale)

`backlog-ids` and `backlog-stale-blocker` run the same engine on the same table, so each evaluates both
rules and a failure is reported twice. Together they are 36.6% of recorded gate time here, almost all of
it in one regular expression shape ([assessment §4.1](../../design/evidence-evolution-2026-12-27.md), §4.2). Expected value: about 2.2 s off an 11 s run
here, more in a larger backlog, and a failure that names the right rule.

## Decision

Awaiting the owner. Nothing here is accepted.

## Plan

> Proposed scope, to be confirmed if accepted. Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 1 · complexity S · depends on: none.

**Autonomy.** An agent can complete it alone. Stop and ask if any fixture changes verdict.

### Requirements

- EVO-401. `backlog-ids` reports only duplicate ids and a spent marker; `backlog-stale-blocker` reports only stale blockers.
- The union of refusals across both gates is unchanged.
- `findings-ids`, which uses the same engine, keeps its behaviour.

### Impacts

- `src/engines2.ts` `idIntegrity`, `src/engine-table.ts`, the ejected runner that shares them, `modules/backlog/gates/ids.toml`. A consumer filtering by gate id sees the change, so it needs a changelog fragment.
- Risk: A rewritten pattern may miss a case the old one caught. The differential corpus is there for that.

### Approach

- Select the rule by gate rather than passing the whole table. Match the phrase first and read the preceding window from the same line afterwards. A shared per-run cache was considered and rejected: once each gate does its own work there is nothing to share.

### Acceptance criteria / tests

- Both-direction fixtures for each rule, and a fixture where only one rule is violated fails exactly one gate.
- Old and new engines agree on every bundled fixture and on a generated corpus with violations, including two phrases on one line and a window cut by a line break.
- Three runs before and after on the same tree, recorded with the command.
- The packed and ejected journeys pass.

### Out of scope

The cost of `gates-self-tests-both-directions` (F-070, handled by WI-117). Any cache.

## Execution

Not started.

## Review

Not started.
