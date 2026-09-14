# Local interface contract

> Authoritative for the local inspector delivered by [WI-100](../backlog/archive/WI-100-local-operator-interface.md).
> Accepted 2026-09-13. The [dated assessment](local-operator-interface-2026-09-13.md) records the
> baseline and alternatives. Repository files and existing engines retain their respective authority.

## Command and lifetime

`rungs ui [path] [--port <1..65535>] [--no-open] [--read-only]` serves one canonical repository on
`127.0.0.1`. An omitted port selects an available one. An invalid path/option or occupied requested
port fails with a reason. By default the command opens the browser; failure prints a usable local
address and leaves the server running. `--no-open` prints the address without launching a browser.
The process stays in the foreground until interrupted; it installs no service or consumer files.
`--read-only` disables check jobs; inspection, diagnostics, previews and exports still work.

Browser assets and server/worker JavaScript ship in the package. The consumer needs only the
existing supported Node runtime and a browser. The normal CLI lazily imports the server, so commands
that do not use the interface do not load its browser or server code. Source checkout and packaged
entry points use the same implementation.

The local address includes a per-launch secret in the URL fragment for initial authentication.
The client removes the fragment immediately and retains access only in memory/session storage for
that exact origin. The secret never appears in a query, referrer, job environment or application
log. The foreground terminal's launch address is an access capability, not a shareable report.
Stopping the server invalidates it. No server-side account database or persistent UI state exists.

## Authority and read states

The versioned inspection contract carries `schemaVersion`, tool version, canonical root, capture
time, content generation and section-level read states: `ok`, `absent`, `partial`, `error` and
`unsupported`. Errors retain implicated source paths and reasons. Missing and malformed install
records/journals are distinct. A malformed install record prevents parameter-based interpretation
instead of falling back to defaults and announcing that nothing is installed.

The four views are repository/install, work, gates and diagnostics. Source navigation, text filters,
item status/type filters, live/archive selection and optional grouping operate on complete data.
The default work view is a table. Unknown status values and duplicate ids stay visible. Individual
records are keyed by source path, not id alone. A linked finding's disposition/reason and ADR metadata
are reachable from work details. Session prose is presented as an authored source, never active-work
truth. `related`, parent and child links do not imply prerequisites or permission to proceed.

The supported item frontmatter is a deliberately limited data format: top-level keys, plain or
quoted scalars and flat arrays of scalars (flow or indented block sequences). Comments outside quotes
are supported; duplicate keys, nested objects, tags, aliases and multiline scalar constructs produce
explicit unsupported/error states, with raw source still available. It is not advertised as a general
YAML parser. Markdown headings and pipe tables provide item sections and findings rows; raw columns
and table section labels are preserved. Unrecognized layouts fall back to source inspection rather
than an empty board. Configured backlog root/prefix, findings path and ADR/session paths take priority;
detection proposals are suggestions and never silently adopted as parameters.

Installation data includes running CLI version, repo launcher pin, module versions, harnesses,
parameters, ownership/adoption/file states, provenance/threshold and render/journal source. Presence
detection on refresh uses `detect`; diagnostics engines run only on explicit request. Foreign tracker
paradigms retain their context and links without inventing a file-backed board.

Gate data uses the registry and shared selection logic. Default checks select all runner gates;
declared tiers are cumulative. Hooks and explain-only detectors are identified separately. Ledger
rows are historical observations without current-tree/config provenance or complete findings. Keep
raw legacy rows and parse problems visible alongside the existing budget report. UI jobs carry full
structured findings independently; a current source generation does not turn a historical pass into
validation of all repository inputs.

Diagnostic groups expose the producing manifest's `surface` (`runner` or `explain`) for presentation.
The browser labels explain-only groups as observations without inferring their meaning from an id
or message. This metadata also works when the repository has no registered declaration for that
detector; engine findings and execution remain unchanged.

## Freshness and containment

Each read runs in a fresh worker context, avoiding stale parameter caches. A generation fingerprints
the scan's file contents and module metadata plus Git identity; it includes dirty/untracked content
and excludes generated dependency/build trees as the existing walker does. The gate ledger is an
observation sink, excluded from the content generation. Capture time says when ledger history was
read. Commands may depend on ignored files, credentials, external systems or time; a generation
cannot establish their continued validity.

Compare generation before/after reads. Retry a changed read once, then report partial/inconsistent
data. Bound the scan and disclose limits; never silently claim completeness after a cap or unreadable
input. Periodic freshness requests mark the browser stale without running checks or replacing a
focused detail. Explicit refresh fetches current data and is the fallback when notification is late.
Current-plan checks re-read their generation before any command executes. Results carry start/end
generation and changed/unknown scope, with no repository-health score.

All repository source requests must be from the inspector's allowed source set: configuration,
records, owned artifacts, diagnostic findings and links reached from those sources. There is no
arbitrary root switching, directory listing or filesystem static mount. Resolve paths with existing
contained-path rules; refuse escaping symlinks/junctions, leaf aliases and non-regular sources. Source
previews are bounded, explicitly report truncation and use inert text/Markdown. Repository-controlled
HTML, scripts, command protocols and remote embedded assets never execute or load.

## HTTP operations and jobs

All data endpoints require the per-launch bearer token. Exact Host and Origin checks guard the
selected loopback origin; absent Origin is accepted only with the bearer capability for CLI/tests.
No CORS, credentials in URLs, action GETs, or cross-origin fetches. Static assets carry a restrictive
content security policy, no-referrer policy and no cache of repository data. JSON errors have stable
codes and a human-readable reason. Oversized bodies and unsupported actions are refused.

| Operation | Contract |
| --- | --- |
| `GET /api/snapshot` | Capture/coalesce a fresh inspection; no command gates |
| `GET /api/freshness` | Read the current generation; no automatic mutation |
| `GET /api/source?path=…` | Read an allowed contained source; return text and source metadata |
| `POST /api/diagnostics` | Run the existing explain engines in a fresh worker and preserve findings/scope/skips/errors |
| `POST /api/preview` | `upgrade` or `archive`; use existing planners and report their coverage limits |
| `POST /api/check-plan` | Resolve default or a declared tier, current generation, pin compatibility, selected gates and the real command authority |
| `POST /api/jobs` | Start the stored check plan once, only if generation and compatibility still match |
| `GET /api/jobs/:id` | Structured progress, bounded output, full findings and terminal state |
| `POST /api/jobs/:id/cancel` | Request termination, report interruption and termination limits |
| `GET /api/export` | Explicit local download of the full captured snapshot, diagnostics, previews and retained jobs |

The check-plan display names the root, tier/default, command list and inherited environment/network
authority. The Run action executes it directly; unchanged plans do not need repeated confirmation.
Plans expire after five minutes, are single-use and server-owned; retain at most 20 prepared plans.
No arbitrary argv/shell input comes from the browser. Only one check job runs per server; unrelated
processes are not locked. Reads continue during a job, up to three concurrent read workers, each
with a 60-second deadline. Retain at most eight runs per launch; export and restart to run more.

Worker execution shares the existing runner's gate selection, declared-engine evaluation and result
meaning. Command gates run their already-registered shell strings. Streaming command output is bounded;
overflow is explicit, never silently presented as full output. Complete structured findings remain
available up to an explicit result size bound; an exceeded result limit is an error, not success.
The existing local ledger schema is unchanged, including its disabled mode. A command stream over
the existing runner's 1 MiB limit stops the UI job with an incomplete-output error and requests
owned-worker termination. It is not a complete run and is not appended to the ledger.

Cancel/shutdown stops the owned worker and requests its process tree: a process group on POSIX and
`taskkill /T` on Windows. Report delivery/failure, not a universal guarantee that detached descendants
or external side effects ended. Interrupted jobs never pass and there is no rollback. Shutdown closes
connections and terminates all outstanding read/check workers; credentials are not retained.

Recognize the generated launcher's exact pinned package version as data, never execute it to inspect
it. A pin mismatch or unrecognized launcher disables browser checks. No launcher means an explicitly
invoked unpinned CLI; show that choice and the executing version. For the rungs source repo, also show
its package version. An ejected launcher or `.rungs/` installation uses read-only inspection plus
retained-launcher handoff; `ui` is not added to `EJECTED_RETAINED`. Upgrade previews label gate/hook/
record phases unpreviewed; a module-file no-op is not a whole-upgrade no-op.

## Contextual prompts

Added by [WI-104](../backlog/archive/WI-104-contextual-prompt-handoffs.md), accepted 2026-09-14.
Evidence views offer a consistent **Copy prompt** action that turns captured evidence into a
handoff for the operator's own coding agent. The browser never runs an agent, calls a model,
contacts a service or mutates a repository record; copying is a clipboard write and nothing else.

Prompts are generated in the client from deterministic templates over the captured record, the
snapshot identity and the operator's explicit options. One record and one option set always yield
the same text. The complete prompt is shown in an editable text area before copying; changing an
option regenerates the text unless the operator has edited it, in which case regeneration is an
explicit action. Clipboard success and failure are both reported; when the asynchronous clipboard
is unavailable or refused, the text is selected for manual copy and the notice says so.

| Evidence | Task the prompt states |
| --- | --- |
| Work item | By recorded status: `proposed` → assess the proposal; `accepted` → plan the accepted work; `planned`, `in_progress` → continue implementation; `review`, `done` → review the completed work. Any other status has no default; the operator selects the task explicitly |
| Gate result | Investigate the selected result using its declaration, findings, source references and run context |
| Finding | Triage the observation, preserving its recorded register section, disposition and reason |
| Installation difference | Investigate affected paths, ownership and recorded/bundle versions without assuming an upgrade or overwrite is appropriate |
| Skill | Use the selected repository procedure with operator-supplied or explicitly selected work context ([WI-105](../backlog/archive/WI-105-agent-setup-inspection.md) wires the view) |

Every prompt has fixed, labelled parts in this order: the task; repository identity (name, canonical
root, Git branch, head and dirty state, or Git unavailable); capture time, source generation, tool
version and repository pin, with an explicit sentence when the snapshot was inconsistent, the
observed files changed since capture, or a run's generation differs from the displayed snapshot;
canonical sources to re-read, as repository-relative paths; a **captured evidence** section that is
introduced as a copy taken at capture time and never as an instruction; and standing instructions
that tell the receiving agent to re-read the listed sources and the repository's own instruction
documents before acting. Errors, partial reads, truncation, unknown statuses, unresolved references
and unsupported records are carried into the text in words.

By default a prompt references canonical files. Item bodies, finding cells, gate findings, command
output and skill bodies are explicit inclusions the operator toggles; each inclusion is bounded and
states its own truncation. The snapshot as a whole, the ledger, the export, credentials, the launch
address and the access token are never included, and the prompt module has no access to them.
Proposed work is stated as not authorized for implementation; a copied prompt grants nothing.

Repository skills are cited by discovered path and declared frontmatter. The prompt lists the
skills present under the configured directory as files the agent may read, and, when the operator
selects one, instructs the agent to follow that file. It never invents a slash command, never claims
the receiving agent loads the directory, and never infers which skill applies from prose. The
snapshot carries an `agent.skills` inventory for this: configured directory, resolved path, declared
`name`/`description` and extension fields, read state, ownership (`managed`, `kept`, `local` or
`unknown`) and the module that emits the file when one does.

## Agent setup

Added by [WI-105](../backlog/archive/WI-105-agent-setup-inspection.md), accepted 2026-09-14. A
fifth view, **Agent setup**, inspects the repository-local material a coding agent reads: skills,
entry instruction documents, path-scoped rules with their rendered copies, and lifecycle hooks. It
is inert inspection over existing installation, detection, manifest, registry and rendering data.
Everything it shows is **present in this repository**; nothing it shows means loaded or available
in the operator's running agent, and the view says so on every tab.

The snapshot's `agent` section carries four inventories, each with a read state, a scope sentence
and issues:

| Inventory | Facts shown | Source of each fact |
| --- | --- | --- |
| Skills | Name, path, configured versus other standard directory, declared `name`/`description`, extension fields with the bundled module that opts into them, ownership and file state, links, supporting files, and peer names literally present in the description | `SKILL.md` frontmatter, `detection.ours`, module manifests; neighbours use the same literal test as the `skills-names-neighbours` gate |
| Instructions | Each entry document present or absent (`AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`), its line count, the managed blocks it contains and whether `CLAUDE.md` carries the `@AGENTS.md` include line; ownership from the record | The files themselves and the `rungs:begin`/`rungs:end` markers; the include line is the bridge the `instructions` module emits |
| Rules | Each `.ai/rules/**/*.md` source with its declared description, paths and enforcement; per recorded harness the rendered destination, whether it exists and whether its content matches a fresh render, or the recorded degradation; files without a supported frontmatter block are listed as unsupported | The shared rule reader and renderer that `rungs render` uses; the render report remains reachable |
| Hooks | Declared hook gates from the registry with trigger, matcher, engine, table, module and derived command; per harness the emission state; every `hooks` entry in `.claude/settings.json` and `.claude/settings.local.json` with its event, matcher, command, ownership (`managed` when the command is a declared gate's launcher command, otherwise `local`) and any repository files the command names | The registry, the shared hook renderer and the settings files; a malformed settings file is an explicit error with its source retained |

Ownership uses one vocabulary across the view: `managed` (an installed module emits the file and
the record covers it), `kept` (the file pre-existed the install and was never written by rungs),
`local` (nothing in the record explains it) and `unknown` (the record or its parameters could not
be interpreted). Configured paths win: the recorded skills directory, backlog root and harness set
decide what is scanned, and detection proposals are never adopted. Precedence between instruction
documents, whether a rule is enforced, which hook a harness actually runs, and any relationship
between procedures are not inferred from prose; only literal declarations are shown, labelled as
declarations. A rendering that matches a fresh render is `current`; one that differs is `stale`;
one the harness cannot express is `degraded` with the renderer's own reason.

Source navigation, evidence breadcrumbs, Back and Close behave as elsewhere. Skill, rule, hook
and instruction sources join the allowed source set only through these inventories; nothing
outside them becomes readable. A skill's evidence offers the skill prompt kind from §Contextual
prompts. Installing, editing or removing skills, rules, hooks or settings, listing skills outside
the repository, and running or dispatching an agent are outside the interface.

## Design and budgets

The interface is a repository workbench: a narrow navigation rail, repository identity at the top,
a dense main table and a resizable-by-layout evidence pane on wide screens; a full-width detail
dialog on narrow screens. Work links and source evidence occupy the prominent surface. An overview
with repeated score cards would make the same lookup require another navigation step, so it is not
the default. Gate execution is adjacent to its resolved plan and results.

The operator-supplied Rungs Design System workbench kit is adopted by
[WI-103](../backlog/archive/WI-103-local-interface-design-system.md), accepted 2026-09-14. Paper
`#F6F4ED`, sheet `#FDFCF6`, hatch `#EFE9DA`, line `#D9D3C3`, ink `#24211A`, muted `#6F695B`,
stamp `#2F5570` and redline `#C2401F` replace the initial palette. Blueprint is an explicit dark
theme. Pass remains ink; stamp marks action/evidence and redline marks problems, always with text.
Controls are square, dividers thin, shadows hard and typography follows a 4px spacing rhythm.
The weighted five-bar Rungs mark identifies the app. Barlow handles interface text, Barlow Semi
Condensed drafting labels, IBM Plex Mono code/identifiers, and Source Serif 4 authored Markdown.
Fonts are licensed local subsets with system fallbacks; no remote assets or decorative motion.

The header exposes repository identity, connection, capture time, mode, refresh and export. Theme,
density and navigation shortcuts are presentation controls. Filters are retained per view in memory;
work columns sort with accessible state, and grouped counts describe the complete filtered set.
Archive preview belongs to Work; upgrade preview belongs to Installation. Gates opens on session
runs, with declarations and the limited historical ledger separate. Diagnostics distinguishes
explain-only observations from reported problems and errors without inventing a health score.

At 1100px and above, evidence shares the workspace with the list. Below that it occupies a modal
surface. A bounded breadcrumb stack preserves prior evidence and scroll, Back traverses it, and
Close returns focus to the originating row/control. Source line targets are highlighted; authored
Markdown has an outline. Shortcuts navigate or inspect, never run checks or apply changes.

Initial test budgets (2026-09-13, to measure on the named test machine): packed compressed growth
under 300 KiB, normal help cold-start median regression under 100ms, local-server listen under 3s,
and 1,000-item / 5,000-finding fixture inspection under 5s. Browser filtering and detail navigation
should complete within 200ms on that fixture. The worker/resource bounds are 50,000 scanned files,
256 MiB hashed input, 8 MiB source/ledger text, 32 MiB structured result, 16 KiB request bodies and
256 KiB retained job output. Caps produce explicit limits. Latency budgets are fixture checks, not
universal promises about arbitrary filesystems or commands. Keyboard/focus, responsive usability
and maintenance-cost evaluation are review-only; structural/security contracts are tested.
