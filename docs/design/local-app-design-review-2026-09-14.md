# Local app design review — 2026-09-14

Prepared under [WI-102](../backlog/archive/WI-102-local-interface-design-brief.md). The accompanying
[Claude design prompt](local-app-claude-design-prompt.md) translates this review into a design task.
These are improvement proposals; the [interface contract](local-interface.md) remains authoritative.

## Evidence and limits

`git fetch origin --no-tags`, `git status --short --branch` and `git rev-parse HEAD origin/main`
on 2026-09-14 established a clean checkout matching remote main at
`6c9277a41d7091976919c248ba02a73b71069f9e`. Inspected the source inspector through the in-app
Chromium browser using `node src/cli.ts ui . --no-open --read-only`.

Observed Work, a work-item detail and linked work-item navigation, Gates, Installation, and
Diagnostics before and after explicitly running its read engines. The initial browser snapshot
showed three live items and 34 declarations; the declaration registry distinguishes 32 runner
checks, one hook and one explain-only detector. The explicit diagnostic pass returned 19 instruction
census observations. Those observations are not 19 enforcement defects. The page became stale
after documentation work changed the checkout and retained the older diagnostic evidence.

Source anchors below refer to this SHA. The [September 13 verification](local-interface-verification-2026-09-13.md)
contains earlier packed, platform, keyboard and responsive evidence. This review is an agent's
design judgment, not a new comprehensive accessibility audit, independent usability study or
measurement of human time saved. A new check job and its cancellation were not run for this review.

## Assessment

The existing interface has a sound foundation: immediate access to work, readable tables, restrained
colour, visible repository identity, source links, and an explicit boundary between inspection and
execution. Keep that structure. The biggest opportunity is reducing the work of following evidence
and deciding which factual result to inspect next. A decorative overview or more register types
would not address those observed costs.

On the initial Work screen, the heading, explanation, view tabs, filters and count consume much of
the space above the first row. Detail views expose the full document but put metadata and a bank of
reference buttons ahead of its decision. Gates devote substantial row space to truncated rationale.
The hierarchy is consistent, but too much content receives similar emphasis.

## Priorities

P1 means address in the next design iteration, P2 after the primary flows, P3 optional. The priorities
are design judgments, not engine severity or newly discovered security defects.

| Priority / area | Observed evidence | Proposed improvement and operator value | Boundary / validation target |
| --- | --- | --- | --- |
| **P1 — Keep the evidence trail** | Clicking WI-101's WI-100 reference replaced the detail. The resulting view had Close and links, but no breadcrumb or Back to WI-101. `showDetail` replaces one modal's content ([client](../../src/ui/assets/app.js:266)); `openWork` navigates references into it ([client](../../src/ui/assets/app.js:422)) | Keep the selected row and use an evidence pane with a local Back stack, labelled breadcrumbs and a section outline. Open related records without losing the originating item, search or scroll | Existing data; new client navigation. Propose an inline pane on wide screens and full-screen detail on narrow screens. Validate item → reference → source → Back → same item and selected row with keyboard focus preserved |
| **P1 — Make work easier to sort and narrow** | Work has status/type/location/search and grouping; no sort controls or direct limitation/unresolved-reference filters. The table gives only a reference count ([client](../../src/ui/assets/app.js:475)) | Offer sorting by id/title/authored update date, filter counts, clear-all and explicit filters for read limitations or unresolved/ambiguous references. Put optional grouped status lanes beside the table choice | Existing fields and resolution results. Do not infer age risk or readiness. Group counts must describe the whole filtered set, not just one 50-row page. A filtered item must remain reachable across display changes |
| **P1 — Put the selected run at the centre of gate results** | Gates mixes declarations with a selected-run column, a budget sentence and a separate ledger table. Registry filters cover only search and execution surface ([client](../../src/ui/assets/app.js:983)). Rationale is cut at 160 characters | Give the selected session run a clear heading: tier, time, scope, generation relation, progress/outcome and result filters. Keep declaration rationale in details. Distinguish failed/error/unimplemented, not selected, interrupted and not run | Existing structured results. Keep ledger history visibly separate because it lacks full findings and source identity. No per-gate Run action: the supported executable unit is default checks or a declared cumulative tier |
| **P1 — Distinguish detector observations from check failures** | The diagnostic pass lists 19 blue instruction-census rows and a raw object for skipped/errored detectors. A reader must know `instructions-imperatives` to understand the meaning ([client](../../src/ui/assets/app.js:1200)) | Group/filter by detector and file. Name the result kind beside its explanation, e.g. Instruction census / Explain only. Show examined scope and skipped/error states in a compact readable summary, with raw output available | Existing data. Do not turn census rows into violations, severity scores, missing-enforcement claims or actionable-failure counts. Validate that a user can distinguish an observation, a failed check and a detector error |
| **P1 — Make freshness and authority readable at a glance** | Snapshot provenance is a small technical line. When files changed, a global warning appeared and the diagnostic result separately stated its old generation. This truthfulness is useful but spread across surfaces ([client](../../src/ui/assets/app.js:54), [refresh](../../src/ui/assets/app.js:1433)) | Give connection, read completeness, snapshot age and selected-result freshness distinct labels near the content they qualify. Show hash/path detail on demand. Put the concrete recovery action beside a stale or unavailable result | Presentation first. Keep current source identity separate from continued validity of commands with external inputs. A refresh must never run checks or silently replace the user's focused evidence |
| **P2 — Make installation states legible and filterable** | The table prints `ours-current`, `theirs`, installed/bundle version pairs and rung; it has search but no state filter. File divergence is discovered inside module detail ([client](../../src/ui/assets/app.js:706), [installation](../../src/ui/assets/app.js:783)) | Use faithful human labels with original states in details; separate recorded ownership, observed presence, missing/diverged file evidence and bundle comparison. Filter to recorded modules, foreign conventions or concrete file differences | Use detection categories as returned. `ours-current` is not proof that every file is unchanged. Counts require complete reads or an explicit partial qualifier. Never present a foreign convention as a defect or an automatic adoption target |
| **P2 — Put maintenance actions where their objects live** | Both Preview upgrade and Preview archive appear only in Installation ([client](../../src/ui/assets/app.js:783)) | Put archive preview beside live/archive work selection; keep upgrade preview beside installed modules. Each preview ends with the exact supported CLI handoff and a clear list of what it did and did not preview | Existing planner endpoints. No apply buttons. A module-file no-op must still disclose unpreviewed gate/hook/record phases. Validate finding the archive preview without opening Installation |
| **P2 — Add session navigation for frequent use** | View/filter state lives in one client object; the URL is reset on bootstrap and there is no route restoration handler ([client](../../src/ui/assets/app.js:1)) | Preserve each view's filters and add in-session back/forward, keyboard search and a small navigation palette if it helps the tested tasks | New client behaviour, no new domain model. A locator must never include the bearer capability or imply durable cross-launch sharing. Cross-restart saved views or editor integration need a separate persistence/authority decision |
| **P2 — Strengthen density, terminology and accessibility details** | Repeated instructional sentences and long row descriptions compete with results; the interface uses small metadata and several 36px controls ([styles](../../src/ui/assets/style.css:1)). Raw state names appear as badges | Define compact/comfortable density, shorter task-specific search hints, sticky table headings, clearer selected rows, readable metadata, semantic status text/icons and error recovery copy. Keep contextual explanations available | Measure contrast and target sizes on the actual design; no contrast failure is asserted here. Specify and test focus, zoom, touch, reduced motion and narrow overflow before claiming conformance |
| **P3 — Theme and restrained visual identity** | Existing system fonts, paper surfaces and blue rung mark are consistent ([shell](../../src/ui/assets/index.html:1)) | Refine tokens and component states first. A dark theme can be a later option if operators request it | Requires its own contrast checks; no theme switch is necessary to complete the main operator flows. Keep all runtime assets local |

## What belongs in a later contract

- **Dependencies, active-session references and changed-path validation routing:** owned by the
  proposed [WI-101](../backlog/archive/WI-101-operator-workflow-extensions.md) pilots. Current `related`,
  parent/child and prose citations support an evidence navigator, not a dependency scheduler.
- **Work/finding editing, lifecycle transitions and module apply:** deliberate authoring/mutation
  expansion. They need a write contract and conflict handling, not merely buttons in a mockup.
- **New registers, external extension distribution, multi-repository control and agent dispatch:**
  separate product questions. The design must not suggest they already exist or are approved.

## Suggested delivery order and cost

1. Design and test the evidence pane, work table and selected-run view together. These are the
   three highest-value surfaces in my judgment. Use the existing snapshot and result contracts.
2. Refine diagnostic grouping, installation states, action placement and state/recovery copy.
3. Evaluate route persistence, shortcuts, density preferences and theme only after measuring the
   main tasks. Reuse one table/filter system and one evidence navigator across views.

The likely cost is client interaction state, keyboard/focus handling and responsive validation;
these are not free merely because no server endpoint is needed. A non-modal evidence pane also
changes the currently documented layout behaviour. Any later implementation item must reconcile
the owning contract before coding. Preserve the package/startup/large-fixture budgets in that
contract; avoid importing the documentation site's runtime for a visual refresh.

## Design validation

Use an operator or clearly label an agent walkthrough. For each of the following, record task
completion, wrong turns, navigation actions, lost context and any uncertainty about result meaning:

1. Find a live item, inspect a cited decision and source line, then return to the same filtered row.
2. Locate a failed check in a selected run and explain its actual scope and freshness.
3. Distinguish an instruction-census observation from a failed check without reading implementation code.
4. Find a diverged installed file, inspect upgrade coverage and copy the supported command.
5. Find completed work eligible for an archive preview without leaving the Work context.

Use desktop, the actual narrow browser pane, tablet and phone layouts; include empty, partial,
unknown, disconnected, read-only and pin-incompatible cases. Test large data, not just three rows.
Fewer navigation actions are a target to measure, not a claimed outcome of this written review.
