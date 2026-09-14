# Workbench design and operator inspection

## Delivered

WI-103 applied the operator-supplied Rungs Design System to the local UI and merged to local main
at ae57ab9 (implementation 17d9f73). The canonical archive command moved the completed item and
repointed its links. The operator can inspect the foreground source app locally.

The workbench has Paper/Blueprint themes, offline licensed typography, square controls, density,
an attached wide evidence pane and narrow modal, Back/breadcrumbs, an outline, source-line targeting,
view filter memory, sortable/grouped work, a navigation palette, direct session results, distinct
diagnostic observations and separated installation facts. Existing check execution and CLI handoffs
retain their authority. The evidence document records tests, rendered checks and measured costs.

## Not delivered

No release, remote publication, maintained-consumer adoption, independent user study or cross-platform
browser matrix was requested. WI-101's workflow/register investigation remains proposed. The React
prototype and synthetic scenarios were reference material and were not shipped as an application.

## Decisions taken

- Adapt the supplied workbench kit to the existing framework-free client; package the fonts and
  licenses so no asset request leaves the local inspector. The accepted interface contract owns
  this implementation, not the earlier exploratory design prompt.
- Supply diagnostic execution surface from the producing module manifest. A foreign repository
  need not register the explain-only detector; looking only in its registry cannot label the evidence.
- Keep files and shared engines authoritative. Presentation preferences do not introduce a workflow
  database, apply operation, service or new retained ejected command.

## What turned out to be wrong

The initial attached pane expanded the document instead of constraining its scroll, and opening a
hidden scroller could retain a prior position. Both were corrected and reviewed in the browser.
ARIA booleans now use actual string values; narrow badges do not wrap character by character.
Finding pagination retains keyboard focus as well as the page when following source and returning.

The full test run's sole failure came from adding a changelog during a test that asserts the producer
checkout stays unchanged. The isolated packed-consumer rerun passed with the tree stable. Across the
runs all 181 locally applicable tests passed; three existing platform/permission cases were skipped.
All 32 gates passed before and after the local merge, while the feature branch still existed.
