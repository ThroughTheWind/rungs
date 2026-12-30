# Evidence layer: specification and architecture

> **Status: Phase 1 accepted and implemented 2026-12-28, Phase 2 accepted in a smaller form and
> implemented 2026-12-30, both under [WI-110](../backlog/items/WI-110-evidence-driven-evolution.md).
> EVO-106, EVO-207 and EVO-208 were left out of Phase 2 and are not implemented. Every requirement of
> a later phase is proposed.**
>
> **Authoritative for, in accepted phases:** what Rungs records about its own runs, how that record is
> read, and how it may be used to change a control. **Not authoritative for:** what Rungs is
> ([product brief](product-brief.md)), what each module ships ([module catalog](module-catalog.md)),
> tier semantics ([ADR-0008](../decisions/ADR-0008-gate-tiers-are-levels.md)) or the refusals in
> [ADR-0005](../decisions/ADR-0005-self-instrumentation.md), which all stand. Measurements behind it:
> [assessment](evidence-evolution-2026-12-27.md).

## 1. Objectives and non-goals

The layer lets a repository owner answer, from local files, what their controls cost, when they
fire, what is not known, and whether a change to a control made a difference.

It does not execute agents, choose models, score people or workflows, send data anywhere, or change
a control by itself. It adds no service, database or required dependency.

## 2. Terms

| Term | Meaning |
| --- | --- |
| **Run** | One execution of the gate runner, identified by the existing `run` value |
| **Run row** | A new ledger line describing the run itself |
| **Gate row** | The existing ledger line, one per gate per run |
| **Fired** | The gate evaluated its input and refused it |
| **Could not run** | The gate did not evaluate its input: it timed out or could not start |
| **Coverage** | How many of the relevant items a derived figure is based on, printed beside it |
| **Control** | A gate, hook, rule or required procedure |
| **Floor** | The lowest plan tier a touched path allows |

## 3. Functional requirements

Phase refers to [the roadmap](../roadmap.md#evidence-driven-evolution-proposed). "Gated" means a test
or gate holds the requirement; "review-only" means a person does.

### Recording

| Id | Requirement | Phase | Held by |
| --- | --- | --- | --- |
| EVO-101 | Every recorded run appends exactly one run row carrying: schema version, run id, start time, total wall-clock, Rungs version, requested tier or `all`, number of gates selected, `HEAD` commit, whether tracked content differed from `HEAD`, whether untracked files existed, OS family, Node major version, and surface (`cli` or `ui`, plus whether `CI` was set). `land` checks scratch trees and records nothing, as before | 1 | gated |
| EVO-102 | A run row never contains a user name, host name, absolute path, branch name, prompt, command output or finding text | 1 | gated |
| EVO-103 | Existing gate rows keep their fields and meaning. The 0.5.0 readers ignore a run row without error | 1 | gated |
| EVO-104 | A gate that timed out or could not start is recorded with that reason, separately from one that fired. It still blocks. "Could not start" means a POSIX shell answered 127; `cmd.exe` answers 1, so on Windows a missing command stays a refusal. `land` never calls a timeout inherited | 2 | gated |
| EVO-105 | Failure to read git state or write the ledger never changes the outcome of a check. Unknown values are recorded as `null`, never guessed | 1 | gated |
| EVO-106 | *Left out 2026-12-30: the ledger of a fresh checkout already holds exactly that run, without quoting findings. Reopen when a tool needs the findings.* `check --json <file>` writes one versioned document holding the run row, gate rows and findings. A run with the option and one without it return the same exit code | unscheduled | — |

### Reporting

| Id | Requirement | Phase | Held by |
| --- | --- | --- | --- |
| EVO-201 | `doctor --evidence` is read-only and prints, per gate: runs, times fired, times it could not run, last fired, median, 90th percentile and maximum duration, and share of recorded time | 1 | gated |
| EVO-202 | Every figure shows its sample size. Percentiles are withheld below ten runs, and a gate with fewer than three runs is listed as "too few runs" | 1 | gated |
| EVO-203 | The report states its span, the number of runs, rows without run context, unreadable rows, and that runs in other checkouts are absent | 1 | gated |
| EVO-204 | The report names registered gates whose engine and resolved table are identical, because they perform the same check | 1 | gated |
| EVO-205 | Observations are phrased as facts or questions. No score, grade, ranking by value or recommendation to remove a gate is printed | 1 | review-only |
| EVO-206 | `--from <path>` adds a gate ledger from another checkout, or every `.jsonl` file in a folder. An identical run counts once. Two different contents for one run id are reported as a conflict and neither is used. Rows with no run id are left out and counted. A damaged, oversized, newer or foreign file is refused by name | 2 | gated |
| EVO-207 | *Left out 2026-12-30: nothing reads it.* `--json` prints the same facts in a versioned form | unscheduled | — |
| EVO-208 | *Deferred 2026-12-30: tried once by hand in the pilot ([WI-119](../backlog/items/WI-119-read-only-pilot.md)).* Delivery facts are derived from git when the report runs and are never stored: status transitions of work items, and commits of type `fix` that cite an item already `done`. Each figure shows its coverage. The words "rework rate" are not used | 2, needs [ADR-0013](../decisions/ADR-0013-delivery-facts-derived-from-git.md) | gated |

### Control lifecycle

| Id | Requirement | Phase | Held by |
| --- | --- | --- | --- |
| EVO-301 | Lifecycle state is derived from the registry, git history and ledger. No new required field is added to a gate | 3 | review-only |
| EVO-302 | `doctor --evidence <gate-id>` gathers one gate's reason, provenance, first registration, counts, cost and identical checks | 3 | gated |
| EVO-303 | `/harden-rule` gains a section on merging, retiering and retiring a control. It requires the hazard to be restated and one of: another control covers it, the hazard no longer exists, or the control cannot fire here. Never having fired is not sufficient | 3 | review-only |
| EVO-304 | The disposition is recorded in the existing findings register with its evidence. No new register is created | 3 | review-only |
| EVO-305 | Rungs never weakens, retiers or removes a control automatically | all | review-only |

### Validation

| Id | Requirement | Phase | Held by |
| --- | --- | --- | --- |
| EVO-401 | Gates that share an engine report only findings of their own rule. The same rule is not evaluated twice in one run | 1 | gated |
| EVO-402 | Every shipped sentence about `check` states the tiers it runs. Behaviour without a tier is unchanged | 1 | gated |
| EVO-403 | A `command` gate may declare `timeout_ms`. When it expires, the gate's process tree is stopped and EVO-104 applies. Without it, behaviour is unchanged. An unusable limit blocks by name. A process that detached itself is out of reach | 2 | gated |
| EVO-404 | Validation routing explains which gates guard a change ([WI-107](../backlog/items/WI-107-validation-routing.md)). A path no route covers is named, and the handoff is the full set | 4 | gated |
| EVO-405 | No boundary runs fewer gates because of a route, cache or prior result. `land` and release always run everything | all | gated |

### Risk, autonomy and completion

| Id | Requirement | Phase | Held by |
| --- | --- | --- | --- |
| EVO-501 | A route may declare a plan-tier floor. The effective tier is the highest of the declared tier and every floor touched | 4 | gated |
| EVO-502 | The floor is recomputed from the actual diff at review and at `land`, so a change of scope invalidates an earlier classification without anyone noticing it first | 4 | gated |
| EVO-503 | An author may raise a tier. Lowering a floor is a change to the declaration, which carries the highest floor itself | 4 | gated |
| EVO-504 | An unmatched path has no floor and is reported. With no declaration, nothing changes for the repository | 4 | gated |
| EVO-601 | When a declared limit fires, the handoff names the objective, attempts, evidence, approaches ruled out, remaining uncertainty, and the decision or permission needed | 3 | review-only |
| EVO-602 | Any stated limit says whether it is enforced and by what, or that it is only declared. Rungs claims no isolation it does not provide | 3 | review-only |
| EVO-603 | A work item entering review names, per acceptance criterion, the command or observation, and the revision it was made on. "Not verified" is a valid entry | 3 | review-only |

## 4. Non-functional requirements

| Id | Requirement |
| --- | --- |
| EVO-901 | No network access, no new runtime dependency, no background process |
| EVO-902 | Recording run context adds less than 150 ms to a run, measured on Windows, macOS and Linux |
| EVO-903 | The report reads a 20,000-row ledger in under two seconds on the slowest CI platform |
| EVO-904 | A repository that upgrades and changes nothing sees the same gates, order, exit codes and files, apart from the run row |
| EVO-905 | `rungs eject` keeps recording and `check`; the report is a CLI feature and is not retained |
| EVO-906 | Nothing depends on a particular agent, model or harness. A repository with only human contributors gets every Phase 1 and 2 feature |

The numbers in EVO-902 and EVO-903 are budgets I chose, not measurements. On Linux on 2026-12-28,
reading the tree and building the row took a median of 47 ms over 15 calls in this repository.

## 5. Module responsibilities

| Home | Owns | Placement |
| --- | --- | --- |
| Core CLI | Run row, `doctor --evidence`, reading other ledgers, time limits | Core: only the runner observes these |
| `gates` | Registry fields `timeout_ms` and `[[route]]`; the control review section of `/harden-rule` | Existing module |
| `backlog` | Separate id and blocker rules; completion evidence line in the template | Existing module |
| `workflows` | Plan tiers with floors; the handoff at a limit | Existing module |
| `instructions` | Rendered validation matrix (WI-107) | Existing module |
| `ci` | Commented example that keeps the ledger as a build artifact | Existing module, opt-in |
| Harness adapter | Import of harness telemetry | Outside this specification. Deferred |
| Evaluation companion | Trials, task snapshots, model comparison | Outside Rungs. Reads gate ledgers |

No new module is proposed.

## 6. Architecture

### 6.1 Components

```mermaid
flowchart LR
  subgraph repo[Consumer repository]
    REG[.ai/gates.toml]
    LED[(gate ledger, gitignored)]
    GIT[(git history)]
    DOCS[backlog, findings, ADRs]
  end
  subgraph cli[Rungs CLI, existing process]
    RUN[runner]
    REP["doctor --evidence"]
  end
  CI[CI or another checkout]
  REG --> RUN
  RUN -->|gate rows, run row| LED
  CI -->|"kept by the owner"| FILE[/ledger file/]
  LED --> REP
  FILE -->|"--from"| REP
  GIT --> REP
  REP -->|facts and questions| P[Person or agent]
  P -->|finding, work item, control change| DOCS
  P --> REG
```

There is no arrow from the report to the registry. Every control change passes through a person or
an agent making a reviewable commit.

### 6.2 Data model

```json
{"kind":"run","v":1,"run":"2026-12-28T09:00:00.000Z","tier":"(run)","ms":6584,
 "rungs":"0.5.0","requested":"all","gates":32,"head":"<commit>","dirty":false,
 "untracked":true,"os":"linux","node":22,"surface":"cli","ci":false}
```

- `requested` is the tier asked for. `tier` is a fixed value that names no tier: version 0.5.0 sums
  `ms` by `tier`, and this keeps its budget report unchanged.
- The tree is read before the gates run, because that is the tree they examine.
- The gate row is unchanged. It gains an optional `reason` (`timeout` or `could-not-start`) only when
  EVO-104 applies.
- **Correlation** happens at read time through `head`. A commit leads to its work item and, where the
  harness adds a trailer, to its session. Neither is copied into the ledger.
- A dirty tree is marked, because its content cannot be recovered from the commit. Results from it
  count for cost and firing, and never as evidence about the revision.
- The run row is written once, after the gates, in the same append. An interrupted run leaves no run row, and any gate
  rows it left are reported as lacking context.
- A ledger kept from CI is the same file. It holds gate ids and timings and never finding text.

### 6.3 Flow of one control change

```mermaid
sequenceDiagram
  participant W as Worker
  participant R as Runner
  participant E as doctor --evidence
  participant F as Findings
  W->>R: check
  R->>R: gate rows, run row
  W->>E: what costs, fires, repeats?
  E-->>W: facts with sample sizes
  W->>F: record finding
  Note over W,F: hazard restated, another control or reason named
  W->>W: change control in a reviewed commit
  W->>R: check
  W->>E: compare runs before and after that commit
```

### 6.4 Contracts and extension points

- **Schema.** `v` changes only when a field changes meaning. Readers ignore unknown fields and kinds.
- **The ledger file.** This is the interface for CI and companions. No second format was added.
- **Validation boundaries.**

| Boundary | Runs | Unknown is treated as |
| --- | --- | --- |
| During implementation | `check fast`, or a named tier | Not covered, stated |
| Before review | `check`, every tier | Blocking |
| Before merge | `land`, every tier on the exact merge | Blocking |
| Release | Every tier in CI on the release candidate | Blocking |

- **If cross-run caching is ever reopened**, all of these must hold: inputs are declared and
  complete, including parameters, Rungs version, platform and environment; an undeclared read is
  detectable; the gate has no side effects; a hit is recorded as `cached` and never as a run; and
  `land` and release never use it.

### 6.5 Failure and recovery

| Failure | Behaviour |
| --- | --- |
| Ledger unwritable, full or locked | The check's result stands. One warning |
| Unparsable or truncated row | Skipped and counted (existing for `doctor`) |
| Not a git repository, or shallow history | `head` is `null`; derived facts report zero coverage |
| Two checkouts append at once | Separate ledgers. Within one, rows are appended in a single write per run |
| Newer schema than the reader | Row ignored and counted as unreadable |
| Owner deletes the ledger | Supported. The next run starts a new one |
| Roll back to 0.5.0 | Old readers ignore run rows (EVO-103). Nothing to migrate |

## 7. Trust boundaries and threats

| Threat | Exposure | Response |
| --- | --- | --- |
| Secrets, prompts or personal data in the record | Low by construction | EVO-102 is an allow-list with a test. Telemetry import is out of scope |
| A ledger kept as a public CI artifact exposes gate names and timings | Low | Opt-in, documented where it is enabled, and the example ships commented out |
| An agent edits the local ledger | Possible. Anything the agent can write, it can forge | The ledger is never accepted as proof. `land` and CI recompute |
| An agent games a metric, such as firing counts or duration | Likely wherever a metric becomes a target | No score, no per-agent figure, no threshold that blocks on a metric |
| A narrower route or lower floor hides a risky change | Phase 4 | EVO-405, EVO-503, and the declaration is itself routed |
| A malicious ledger passed to `--from` | Low | Parsed as data, size-capped, never executed |
| Correlating people through commits | The history already contains it | Reports never group by author |

Rungs does not sandbox agents. A budget or permission stated in a rule is a declaration, and only the
harness or operating system can enforce it.

## 8. Compatibility and migration

- Existing registries are valid unchanged. All new fields are optional.
- Existing ledgers are read. Rows without run context appear in per-gate counts and are reported as
  such.
- EVO-401 changes which gate id reports a stale blocker or a duplicate id. The set of refusals is the
  same. The changelog must say so, because a consumer may filter by gate id.
- Adoption is by upgrade for Phase 1. Every later capability is off until declared.

## 9. How this answers the owner's nine questions

| Question | What Rungs could say | What it cannot say |
| --- | --- | --- |
| Which controls improve outcomes? | Where a control fired and what changed next | That it caused an outcome |
| Which consume resources without demonstrated value? | Cost share, firing history, identical checks | That "not demonstrated" means "none" |
| Which workflow for which risk? | After Phase 4, floors against plan tiers and later fixes | Before enough changes have passed through it |
| Which agent or model for which task? | Nothing by itself. A companion can use the result format | Anything from a handful of trials |
| How much human intervention? | Nothing without harness telemetry | Whether a prompt was an intervention |
| Where does time go? | Gate time precisely, item time with coverage | Thinking and waiting time |
| How often do mistakes repeat? | Repeated firings, fixes that cite finished items, linked findings | Mistakes nobody recorded |
| Are governance changes helping? | Before and after comparison around the commit that changed a control | Separation from everything else that changed |
| Can the process be simpler without being less reliable? | Candidates, plus the evidence to retire each | A guarantee. Retiring stays a judgement |
