---
id: WI-108
title: "Research: small-team AI-assisted development pain points against the module set"
type: spike
status: review
branch: research/WI-108-small-team-ai-pain-points
created: 2026-09-16
updated: 2026-09-16
related: [WI-101, WI-064, WI-106, WI-107, ADR-0011]
epic:
children: []
---

## Proposal (rationale)

The module set was extracted from four repositories built by one operator. Whether the problems
it answers are the problems other small teams report has never been checked against outside
evidence. The operator asked on 2026-09-16 for web research on the pain points developers working
alone or in small teams experience with AI-assisted development, and an evaluation of whether a
rungs module can address them; research only, with deliverables.

## Decision

Accepted 2026-09-16 by the operator's request. Research only: no module, gate, profile, item or
release decision is authorized by this item; the deliverable is a dated research document under
the evidence rule.

## Plan

### Requirements

- A dated document under `docs/research/` that names every figure's source and date, marks
  opinion as opinion, excludes claims without a traceable method, and states where the sources fail
  to isolate small teams.
- A consolidated pain-point list and a mapping to the installed modules, the interface work and the
  open proposals, with a verdict per row limited to reduces / partly / no, and the cost stated.
- Open questions the research cannot settle, recorded rather than resolved.

### Impacts

- `docs/research/README.md` gains an entry. No module, profile, catalogue entry or gate changes.

### Approach

- Primary sources (surveys, controlled studies, telemetry reports, papers, vendor guidance) read
  directly; secondary blogs used only to locate them; unverifiable statistics excluded by name.

### Acceptance criteria / tests

1. Every numeric claim in the document cites a primary source with a date; the document says which
   sources are vendors.
2. Each pain point maps to named modules or to "none", with what remains and its cost.
3. The document states its own limits: no source isolates solo developers; adoption cost is
   unmeasured.
4. Repository gates pass; no code, module or profile changes.

### Out of scope

A new module or profile, changes to the pattern catalogue, any acceptance of WI-106/WI-107,
Arena Lab adoption (WI-064), and operator interviews or surveys of our own. Nothing else deferred.

## Execution

Branched from local main 41eebe7 on 2026-09-16. Twelve web searches and ten primary-page reads;
the DORA landing page did not expose the report body, so the capabilities list and the headline
figures were taken from Google Cloud's announcement and the capabilities-model report page. The
"vibe coding rescue" figures found in 2026 marketing posts were excluded for lack of a method.

## Review

1. The document cites Stack Overflow, JetBrains, DORA, Qodo (vendor), METR and its 2026 update,
   Faros AI (vendor), GitHub Octoverse, GitClear (vendor), two arXiv papers, one practitioner post
   and Anthropic's Claude Code guidance, each with a date; secondary posts are not cited.
2. Eight pain points map to modules with reduces / partly / no verdicts; P6 (maintainability
   decay) maps to none and says so.
3. Limits are stated in a dedicated section and in the method.
4. `node src/cli.ts check`: 32 passed on the branch and again on main after the merge.
