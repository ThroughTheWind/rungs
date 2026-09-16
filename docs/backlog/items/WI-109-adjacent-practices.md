---
id: WI-109
title: "Research: adjacent and experimental practices around AI-assisted development"
type: spike
status: review
branch: research/WI-109-adjacent-practices
created: 2026-09-16
updated: 2026-09-16
related: [WI-108, WI-106, WI-107, ADR-0010]
epic:
children: []
---

## Proposal (rationale)

WI-108 mapped documented pain points to the module set. The operator asked on 2026-09-16 to widen
the research to adjacent and more experimental practices that are close fits: instruction-file
standards, agent-oriented task trackers, spec-driven kits, guardrail hooks, agent memory,
parallel worktrees, agentic pull-request studies and AI reviewers. Research only, with a
deliverable.

## Decision

Accepted 2026-09-16 by the operator's request. Research only: no module, gate, profile, proposal
or catalogue change is authorized; candidates are recorded in the document, not opened.

## Plan

### Requirements

- A dated document under `docs/research/` covering the adjacent practices with primary evidence
  where it exists, project READMEs named as self-descriptions, unsourced figures excluded.
- A fit table against the existing modules and open proposals with a verdict per practice
  (existing module · proposal open · candidate · outside) and the cost or risk.
- Candidates listed for later citation, none opened.

### Impacts

- `docs/research/README.md` gains an entry. Nothing else changes.

### Approach

- Twelve searches, sixteen primary-page reads (arXiv abstracts, standards sites, tool READMEs,
  vendor guidance).

### Acceptance criteria / tests

1. Every figure cites its source and date; READMEs and vendors are labelled; excluded claims are
   named.
2. Each practice has a verdict and a cost or risk; open proposals WI-106/WI-107 are referenced
   where they overlap.
3. Repository gates pass; no code, module or profile changes.

### Out of scope

Opening proposals, catalogue edits, tool trials or benchmarks of our own, accepting WI-106 or
WI-107. Nothing else deferred.

## Execution

Branched from local main bbae2aa on 2026-09-16. The Spec Kit and Beads star counts are what the
repository pages showed that day and are recorded as attention only. The "60–80% fewer rework
cycles" and AI-reviewer accuracy figures found in blogs were excluded.

Deviation: while the item was open the operator widened it to specific behaviours that directly
affect repository quality (tone toward agents, history-narrating comments, check bypassing,
negative instructions, debt left behind). Recorded as Part B of the same document rather than a
second item, because the owner asked for it inside this item's question and it changes no other
scope. Ten further searches and eleven primary-page reads; no study of history-narrating comments
was found, and the section says so.

## Review

1. Nine practices with dated primary sources where they exist; READMEs, vendor pages and star
   counts labelled; two excluded claims named. Part B cites two politeness studies, the context-rot
   report, a claude-code issue, SpecBench, a negation audit, the SonarSource minimal-pair study and
   two large-scale debt and context-file studies, each dated.
2. The fit table gives nine verdicts with cost or risk; WI-106 is cited for dependencies, and the
   WI-108 opinion on `concurrency` is qualified against the co-active PR evidence. Part B gives
   each behaviour a mechanical-hold verdict and a home; six candidates are recorded, none opened.
3. `node src/cli.ts check`: 32 passed on the branch and on main after the merge.
