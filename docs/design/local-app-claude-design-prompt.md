# Design rungs: a local repository workbench

Create a polished, interactive design prototype for **rungs**, a local web app that helps a
repository operator inspect work, findings, decisions, installed modules and validation gates.
Treat this as a product design task: produce connected screens, realistic states and a reusable
component system. The brief below is self-contained. Do not depend on reaching a localhost app or
having repository access. Make reasonable visual decisions and complete one cohesive direction.

## The product and its operator

rungs is a CLI that installs and maintains repository infrastructure for coding agents: instructions,
backlogs, findings registers, decisions and checks. This app is its optional browser interface,
started for one repository by `rungs ui [path]`. Its primary operator is a developer working with
coding agents who repeatedly needs to answer:

- What work is declared, and where are its decisions and evidence?
- What did this check actually inspect, why did it fail, and is this result from the files I am seeing?
- What does rungs record as installed, what differs, and which supported command should I use next?

Optimise for sustained desktop use and a browser pane beside an editor. The first screen should
help the operator do a real lookup immediately. Use a compact workbench rather than a marketing
page or an overview made of repeated metric cards. Never invent productivity or repository-health scores.

## Existing behaviour to preserve

These are product constraints, not suggestions to remove during visual design:

1. One local repository per launch, foreground process, packaged offline assets. No account,
   cloud sync, telemetry, remote fonts, background service or automatic repository discovery.
2. Repository Markdown/TOML files and existing engines are authoritative. The UI interprets and
   links to them; it stores no competing work status or workflow model. Unknown/custom statuses,
   duplicate ids, unsupported records and foreign trackers must remain inspectable.
3. Work items, findings and decisions are different records. Findings preserve authored disposition
   and closure reason; decisions can be superseded. Related/parent/child/cited links do not establish
   prerequisites, readiness or approval. Session text is an authored handoff, not current-work truth.
4. Opening, navigating or refreshing runs no checks. Diagnostics run only on request and use
   read engines; their observations are not necessarily failures. The instruction census is
   explain-only and makes no claim about whether a rule is enforced.
5. Check execution has two steps: **Review check plan → Run checks**. The plan names the repository,
   default selection or declared cumulative tier, selected gates, execution authority and limitations.
   Default runs all runner checks. Higher tiers include lower tiers. There is no arbitrary command
   field, per-gate Run, free selection of gate checkboxes or invented test-selection optimiser.
6. Checks may write files and inherit the launched process's environment, credentials and network
   access. They are not sandboxed. An unchanged valid plan runs after one explicit Run action;
   do not add another confirmation. Changed/expired plans must be reviewed again.
7. One active check job; responsive progress, bounded output and explicit cancellation. Interrupted
   is never Passed. Cancellation requests the owned process tree and cannot promise rollback or
   termination of detached work. At most eight session runs are retained per launch.
8. Session check results have full structured findings and observed source identities. Historical
   ledger rows lack complete findings and current-source identity. Distinguish them visually.
   A matching fingerprint does not prove external, ignored or time-dependent inputs remain valid.
9. `--read-only`, an incompatible/unknown pin or an ejected launcher disables browser checks with
   a concrete explanation and supported CLI handoff. An explicitly invoked CLI without a repository
   launcher is shown as unpinned; it is not automatically a failure.
10. Upgrade and archive are previews with copyable CLI handoffs. No apply, editing, drag-to-change
    status, approval, merge, agent dispatch or automatic repair. Upgrade preview covers module files;
    gate/hook registration and record updates are unpreviewed, even when no module file changes.
11. Sources are inert contained previews. Preserve exact source path/line, read limitations and
    raw access. Repository HTML, command links and remote embedded media must not execute.
12. Missing, partial, unreadable, unsupported, empty and disconnected are distinct states. Keep older
    evidence visible with its age and scope when files change; refresh must not silently replace
    the focused evidence or imply revalidation.

## What needs to improve

The current app has a left rail, repository header, tables and a single detail modal. It supports
search, basic filters, status grouping, source links, previews, explicit diagnostics and checks.
However, linked records replace the detail without a breadcrumb back; work references appear as
bare counts; long rationale text dominates gate rows; raw installation state names need translation;
archive preview is buried under Installation; and technical freshness notes compete with scan tasks.

Keep the useful foundation, and solve these problems in the design:

- Preserve context across item → decision/finding → source → return. Show a clear selected row,
  local Back action, breadcrumbs, section outline and readable source evidence.
- Make sorting, active filters and clearing filters obvious. Offer factual filters such as read
  limitations and unresolved references. Optional status grouping is a view, never a mutable board.
- Put selected-run outcome, scope and freshness ahead of gate rationale. Offer result filters and
  distinguish a failed gate from one outside the selected tier or a hook not part of check execution.
- Separate detector observations from failures and show skipped/error/partial scope intelligibly.
- Make installation ownership, observed presence and file differences separate facts. A module
  labelled present/current is not automatically unchanged. Foreign conventions are legitimate.
- Place archive preview in Work and upgrade preview in Installation. Keep the existing behaviour
  and coverage caveats; improve where the operator discovers it.
- Give source age, read completeness, connection state and check result age distinct, concise labels.
  Show technical identifiers and longer explanations progressively, close to the relevant action.

## Information architecture and connected screens

Use four primary destinations: **Work · Gates · Installation · Diagnostics**. Keep repository name,
branch/revision, execution mode and connection state accessible in a restrained header. Full path,
pin and precise snapshot identity should be one clear inspection away. Refresh and local Export
remain available. Do not add a repository switcher or global cloud navigation.

### Work

Work items / Findings / Decisions are sibling views. Default to a table with id/title, declared
status, type, authored update date when present, and useful reference/limitation indicators. Make
live/archive selection explicit. Show active filter counts and a clear reset action; support sorting.
The alternative grouped view must account for the whole filtered dataset and label partial/page counts.

For details, explore a list plus evidence pane on a wide screen, retaining the originating context.
Use a full-screen detail route on a narrow screen. Present a concise metadata header, jump links to
authored sections such as Decision/Plan/Review, typed references, source access and all declared fields.
Do not generate an AI summary and pass it off as source text. Missing sections say not recorded.
Unknown fields and unsupported documents retain raw inspection.

For a finding show observation, source, authored disposition and reason without inventing an owner
or due date. For a decision show its authored status, context, decision and supersession references.
An evidence navigator can visualise these explicit links; do not draw dependency arrows from them.

### Gates

Separate **Declarations**, **Session runs** and **Historical ledger**. These are presentation views
over existing data. Show the distinction between runner checks, lifecycle hooks and explain-only
detectors. Place rationale, engine/command and source details in the evidence pane.

Design the complete review-plan → explicit-run → progress → result → source flow. Show selected tier,
the actual operation list, expiry/freshness and the short execution-authority explanation beside Run.
Provide running, cancelling, interrupted, failed, completed and incomplete-output states. A selected
run has a stable result summary with pass/fail/error/unimplemented/not-selected filters, elapsed time,
examined scope and complete finding navigation. These are factual counts, not a health score.

Keep the local historical ledger visibly labelled as limited evidence, with unknown freshness and
missing full findings. Do not manufacture a run identity or comparison data absent from those rows.

### Installation

Show executing CLI, repo pin, recorded modules and configured harnesses, then a filterable module
table. Use human descriptions such as "Recorded by rungs" or "Existing repository convention"
only where supported by data; retain the original detector state in details. Missing files, diverged
files, recorded/bundle versions, parameters, provenance, render problems and an interrupted-install
journal belong in inspectable detail sections. "No file changes" never becomes "Upgrade does nothing".

Design Preview upgrade → file changes/limits → exact CLI handoff. Show Preview archive in Work,
with eligible/held items and reasons. The final action is Copy command, not Apply.

### Diagnostics

Explain the operation before the first explicit run, then show groups by detector or file, search,
scope and readable skipped/error summaries. Every row identifies whether it is an observation or
a reported problem according to the engine's own meaning. Give the instruction census a clear
"Explain only" label. Never relabel an imperative as a missing gate or unenforced rule.

## Consistent demo data

Use this **synthetic design fixture**, not a claimed live repository. Label the prototype Demo data.
The TASK/OBS/DEC ids are invented and must not be confused with actual rungs backlog ids.

- Repository `harbor`, path `/work/harbor`, branch `feature/retry-policy`, revision `a31c8e2`.
  Executing CLI and recognized repo pin `0.5.0`. Snapshot 10:05, source generation `demo-A`.
- `TASK-021`, "Bound retry attempts", feature, `in_progress`, updated 2026-09-14. Its authored
  decision says cap retries at three; it cites `DEC-004` and `OBS-008`. Its branch is observed
  unmerged. References are related/cited, not prerequisites.
- `TASK-022`, "Document retry configuration", docs, `proposed`, updated 2026-09-13. No branch
  declared, one unresolved reference. Do not invent an observed branch or readiness verdict.
- `TASK-019`, "Centralise gate declarations", chore, `done`, archived. Also provide separate
  done live work eligible for archive preview so the archive scenario has something to show.
- `TASK-023`, "Review imported tracker record", unknown authored status `waiting_external`.
  Keep the literal status and raw fields. In an edge-case fixture, duplicate its id in two distinct
  paths and expose the ambiguity instead of merging them.
- `OBS-008`, "Retries can conceal a persistent upstream failure", open, source
  `src/retry.ts:42`. Include a separate closed observation with an explicit authored closure reason.
- `DEC-004`, "Use bounded retries", accepted. Include a superseded decision and its replacement
  reference as a separate edge case; do not silently rewrite the older decision.
- Fourteen declarations: twelve runner checks, one lifecycle hook, one explain-only detector.
  Declared levels are `fast` and `full`; fast selects eight checks, full selects all twelve.
  A completed fast session run at 10:04 has seven pass and one fail, generation `demo-A`.
  The failing gate is `backlog-links-resolve`, with six structured findings and examined scope.
  A full result fixture has sixty findings to exercise pagination. Never show hidden findings as absent.
  The link gate uses the declared `link-integrity` engine and has no shell command. Include a
  separate synthetic `retry-tests` gate with the registered command `npm run test:retry`; do not
  fabricate a shell command for a declared engine.
- A stale variant changes the snapshot to `demo-B` while the retained run stays `demo-A`.
  A legacy ledger row has no generation and no complete findings; show those facts as unknown/unavailable.
- Six recorded modules. The findings module has one diverged source file; another module has one
  missing file. An existing foreign work convention is a separate detection case. Keep current-file,
  diverged-file and recorded/bundle-version facts independent.
- Diagnostics include an instruction-census observation, a broken source reference and an errored
  detector. Distinguish their meanings instead of giving them one warning treatment.

Add deterministic scenario controls for read-only, pin mismatch, no installation, foreign tracker,
missing/malformed source, partial result, unknown status, expired plan and disconnected server.
Simulate jobs and filesystem changes visibly as demo interactions; do not access a real shell or server.

For the demo's recognized pinned launcher, a POSIX upgrade handoff can be displayed as
`cd -- '/work/harbor' && '/usr/bin/node' '.ai/rungs.mjs' 'upgrade' '--apply'`; archive uses
`cd -- '/work/harbor' && '/usr/bin/node' '.ai/rungs.mjs' 'backlog' 'archive'`. Label the shell and
keep these inert until copied. In production the backend supplies the actual executable, quoting
and supported arguments; the frontend does not construct them.

## Visual and interaction direction

Aim for a calm, precise engineering instrument: light paper surfaces, white evidence panes, dark
ink, restrained blue for actions and selection, and teal only where its meaning is clear. Starting
tokens from the current app are paper `#f5f7fa`, ink `#22334b`, muted `#607086`, blue `#315cbd` and
teal `#177765`. Refine them as a proposal with measured contrast. Keep the small ladder/rung brand
motif. Use a local system sans-serif for prose and monospace only for paths, ids, commands and hashes.

Create hierarchy with spacing, typography, alignment and modest borders. Prefer dense, scannable
rows and structured detail over long card stacks. Provide compact and comfortable density states
in the component design. Reserve primary emphasis for the next explicit operation; neutral metadata
must not compete with failures or selection. Show real selected, hover, focus, disabled, busy and
error states. No decorative charts, gradients, glowing effects, stock illustrations or activity theatre.

Design at 1440×900, an 840×900 editor-side browser pane, 768×1024 tablet and 390×844 phone. Use
content-driven breakpoints: reduce columns and switch the evidence pane to a full-screen view before
text becomes squeezed. Keep tables horizontally scrollable only where necessary; the page must not
overflow. Keep desktop navigation concise and ensure it remains usable on touch layouts.

Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/): measure text/control contrast, use visible keyboard focus, semantic headings
and tables, labelled controls, non-colour status cues, appropriate targets, zoom/reflow and reduced
motion. Modal focus is trapped/restored; an inline non-modal pane must not trap it. Maintain search
focus during filtering and offer accessible status announcements without stealing focus. Source
line navigation should highlight the requested line and preserve a readable surrounding context.

Shortcuts may accelerate existing navigation, search and closing a pane. If you include a palette,
list only supported navigation/inspection commands; selecting a check command opens its plan.
Routes/bookmarks must not contain a launch secret or imply durable sharing across app launches.

## Deliverables

1. A short design rationale and one coherent visual direction, grounded in the operator tasks.
2. A high-fidelity interactive prototype with the connected flows below; do not stop at a moodboard,
   landing page or one static screen. If your environment cannot create the interactive artifact,
   state that limit and deliver linked screen specifications instead of claiming it works.
3. A component/token sheet covering navigation, repository identity, tables, filters, badges,
   evidence pane/breadcrumbs, plan review, job progress, previews and empty/error states.
4. A screen/state matrix and implementation handoff mapping each design element to existing data
   or explicitly proposed client behaviour. Identify any new server/data requirement separately.
   The production client is framework-free JS/CSS/HTML; a prototype toolchain is not a migration decision.
5. A compact prioritised improvement list with expected operator benefit, maintenance cost and
   unresolved design assumptions. Benefits remain hypotheses until tested with operators.

The prototype must demonstrate:

- Filter to TASK-021 → open DEC-004 → inspect a source → Back to the same item and filtered row.
- Review the fast plan → Run the simulation → inspect the failure and all six findings → locate source.
- Change the simulated files → keep the old result visibly stale → refresh without running checks.
- Inspect the diverged file → preview upgrade → identify unpreviewed phases → copy the CLI handoff.
- Find eligible completed work → preview archive from Work → inspect held-item reasons.
- Identify an explain-only observation, a failed check and a detector error without confusing them.
- Use keyboard navigation and the narrow layout; demonstrate pin-mismatch and read-only Run refusal.

Start by briefly stating your design direction and key assumptions, then produce the design.
Treat all new interactions as proposals. Do not add dependency readiness, changed-path check routing,
new registers, editing, automated apply or agent orchestration to make the prototype look more complete.
