---
id: WI-103
title: Apply the supplied workbench design system to the local interface
type: feature
status: done
branch: feature/WI-103-local-interface-design-system
created: 2026-09-14
updated: 2026-09-14
related: [WI-100, WI-102]
---

## Proposal (rationale)

The operator supplied a completed Rungs Design System and asked to apply it to the local app,
then run the result for inspection. Its workbench kit resolves the visual hierarchy and evidence
navigation problems identified by the preceding design review.

## Decision

Accepted 2026-09-14 by the operator's explicit implementation request. Preserve the existing
local inspector's execution and data authority while adopting the supplied workbench design.

## Plan

### Requirements

- Apply paper/blueprint tokens, weighted-bar mark, drafting typography, square controls, compact
  tables and responsive shell consistently across Work, Gates, Installation and Diagnostics.
- Keep evidence beside the table on wide screens and modal on narrow screens. Back/breadcrumb
  navigation preserves prior evidence and focus; authored Markdown has a heading outline.
- Keep filters per view, provide sortable work columns and complete filtered group counts,
  put archive preview in Work, and distinguish session results, declarations and ledger history.
- Preserve exact raw domain values, read limitations, provenance and explicit review-plan/run
  boundaries. Inspection shortcuts never execute checks or apply previews.
- Bundle local fonts with their licenses. No React, CDN, remote font, telemetry or new runtime
  dependency is introduced. Theme and density are presentation preferences only.

### Impacts

The [local interface contract](../../design/local-interface.md) owns the design. Browser assets,
the static asset allowlist, build packaging and their tests change. No repository data schema,
engine, launcher, archive/upgrade planner or ejected capability changes.

### Approach

Adapt the supplied workbench kit to the existing framework-free DOM renderer. The React/Babel
prototype is a reference, not a second app or a dependency. Existing API results remain authoritative
where demo assumptions differ. Reuse locally available licensed font subsets and keep asset names
fixed in the server allowlist. Measure packaged growth against the pre-change package.

### Acceptance criteria / tests

1. Render and review all four views in paper and blueprint, wide and narrow, against the supplied
   reference; typography and all visual assets work from the local server without a CDN.
2. Demonstrate item → linked evidence/source → Back, outline navigation, keyboard dismissal/focus,
   per-view filters, sorting/group totals and accessible narrow layout.
3. Demonstrate session run selection/results, diagnostic distinctions and both preview entry points
   while preserving the explicit plan/run flow and stale-evidence labels.
4. Asset/security tests and packed-consumer checks pass; existing gates remain intact. Record
   package size, relevant browser checks and limitations, then leave the current UI running locally.

### Out of scope

Authoring, new registers/engines, UI-triggered apply operations, services, external trackers,
multi-repository management and publication. WI-101 remains the separate extension investigation.
No simulated sample data or scenario switcher ships in the app.

## Execution

Freshness checked with `git fetch origin --no-tags` before branching: local main a5342af contains
the completed design brief; origin/main is 6c9277a. Local main is three documentation commits ahead,
with a clean tree. Design input: operator-supplied `Rungs Design System`, workbench CSS SHA-256
31994003797de62888f1edb239fada7c57a45d1a157fdc7cb5ec48a3202960ec, read 2026-09-14.

The diagnostic response needed one additive display field: the producing manifest's execution
surface. Repository registry lookup cannot classify explain-only findings in a foreign repository.
The inspector now supplies that existing declaration as metadata; engines and source schemas are
unchanged. A test exercises the missing-registry case. This is the only API adaptation.

## Review

Completed and merged to local main on 2026-09-14. The [integration evidence](../../design/local-interface-design-system-2026-09-14.md)
records each check and its limits:

1. All four views use the supplied tokens, mark and packaged fonts. Paper/Blueprint and wide/narrow
   rendering were inspected, including 1280×720, 390×844 and the 900×800 modal breakpoint.
2. Demonstrated related evidence/source → Back, preserved finding page and focus, outline navigation,
   remembered work filters, sorting, complete 667/333 group totals and bounded rows on the large fixture.
3. Demonstrated explicit plan/run, one pass plus one failure with all 60 findings, result filters,
   explain-only versus problem labels, installation states and inert maintenance previews.
4. All 181 locally applicable tests passed across the full run and the isolated packaging retry;
   three existing platform/permission cases were skipped. The retry was necessary because a new
   changelog file interrupted the original unchanged-checkout assertion. All 32 repository gates
   passed. The package/asset checks include offline fonts and licenses. Costs and review-only limits
   are documented; the final source inspector is left available for operator review after landing.
