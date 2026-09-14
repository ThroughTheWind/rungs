# Workbench design integration — 2026-09-14

Evidence for [WI-103](../backlog/archive/WI-103-local-interface-design-system.md), implementing the
operator-supplied Rungs Design System under the [local interface contract](local-interface.md).

## Source and scope

Fetched before starting and again before landing. Local main is based on a5342af, with origin/main
at 6c9277a; the three intervening local commits are the completed design brief. The design input
was read from the operator's supplied `Rungs Design System` directory. Its workbench CSS SHA-256
is `31994003797de62888f1edb239fada7c57a45d1a157fdc7cb5ec48a3202960ec`.

The client adapts the kit's Redline palette, weighted five-bar mark, typography, square controls,
Paper/Blueprint themes, density options and evidence layout to the existing DOM renderer. It
does not ship the React/Babel prototype, demo data, scenario menu or external assets. Four font
families use five local Latin WOFF2 subsets, with all four SIL Open Font Licenses included.

Back/breadcrumb navigation retains up to 20 evidence steps, including scroll and finding pagination.
An outline navigates authored Markdown headings; finding source links target explicit line numbers.
Work tables sort, filter and group; group totals cover the full filtered set with 50 rows per group
page. Per-view filters remain in memory. Go to searches views, work and gates without executing them.
Theme and density are the only newly persisted preferences.

Gates opens on session runs with visible outcome, counts, elapsed time, source identity and per-gate
scope. Findings paginate without dropping the retained result. Declarations and the historical ledger
remain separate. Archive preview is in Work; upgrade preview is in Installation. Ownership, observed
presence, differences and versions have separate columns. Diagnostics distinguishes observations
from reported problems using an additive `surface` field from the producing module manifest; it
cannot infer this from a foreign repository's registry. Raw values and shared engine behaviour remain.

## Verification

- Focused inspection/server suite: 26 passed on Windows, Node 22.22.3; 27.22s. It exercises the
  existing authentication, containment, pin, preview, execution, cancellation and bounded-result
  contracts as well as same-origin WOFF2 delivery and rejection of an arbitrary font-directory read.
- The full `npm test` run completed 184 tests: 180 passed, three existing platform/permission skips,
  and one failure because the changelog was added during the packed-consumer test's unchanged-tree
  check. The exact failing consumer journey was rerun with the checkout stable: one passed, zero
  failed, 57.46s. Across these runs all 181 applicable tests passed. No test or gate was weakened.
- The packed-consumer journey checks the installed CLI/worker, offline assets and font signatures,
  font licenses, compatible pin, read-only refusal and export. Listen remains within its 3s assertion.
- `node src/cli.ts check`: 32 passed, zero failed, unimplemented or errored. The first gate run
  correctly requested the missing changelog fragment; the fragment was added before the final run.
- After the canonical archive move, the documentation site built and checked successfully:
  188 routes, 2,865 internal links, zero broken links, and zero errors/warnings/hints in 51 source files.
- Manual browser inspection used the actual repository and the reproducible
  `scripts/ui-walkthrough.mjs` fixture: 1,000 work items and 5,000 register rows. Group totals were
  667 proposed and 333 accepted with 100 rendered rows (50 each). Filtering to item 1000 committed
  its rendered frame in 26.40ms; its evidence frame took 11.90ms. These are individual observations,
  not percentile or operator-speed claims. The automated large-fixture read took 971ms.
- Checked Paper and Blueprint, compact and comfortable controls, desktop at 1280×720, phone at
  390×844, and the modal breakpoint at 900×800. Both list and evidence scroll independently on wide
  screens; narrow source/detail views use the native modal. The page width stayed at 390px on phone.
  Dense tables scroll horizontally; identifiers and state badges retain readable, unbroken values.
- Followed item → related item/source → Back, navigated an outline heading with focus, and used
  Escape to return focus to the originating control. A 60-finding run exposed pages 1–50 and 51–60;
  opening source line 214 highlighted its actual text, and Back restored the second findings page.
- Verified work filters survive visiting Gates, result filtering selects failures, diagnostic kind
  filtering preserves explain-only observations, preview handoffs remain inert, and Ctrl+K searches
  a work id. The fixture check command's sentinel was absent after plan review and appeared only
  after Run checks. Its deliberately failing default run retained one pass and one failure, all
  60 command-reference findings, and a changed-source warning.

Rendered review corrected two layout problems before landing: an unconstrained grid row let long
evidence expand the whole page, and the hidden detail scroller could retain a previous position.
The grid now bounds the row, and opening new evidence resets scroll after making the pane visible.
ARIA boolean values are serialized as `true`/`false`, so filters expose their real pressed state.

## Cost and limits

The font subsets total 133,484 bytes before packaging. The implementation adds no runtime dependency;
CLI help still loads independently of the optional UI. Seven local help invocations measured a
median of 85.01ms (78.16–107.48ms); there was no same-session pre-change timing comparison.
The package is approximately 818 KiB compressed, about 199 KiB above the preceding 633,914-byte
WI-100 package. This is the explicit cost of the supplied offline typography and richer browser
client; it is not the initial WI-100 package measurement. The source inventory is approximately
15,300 lines including browser JS/CSS/HTML, reconciled with the repository's existing claim gate.

This is a local agent walkthrough, not independent operator research, accessibility certification or
a new cross-platform browser matrix. No new CLI release, maintained-consumer adoption, repo authoring,
register schema, automatic apply, service or detector was introduced. WI-101 remains a proposal.
