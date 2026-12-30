# Evidence-driven evolution: assessment, feasibility and priorities, 2026-12-27

> **Authoritative for:** what was measured on 2026-12-27 and 2026-12-28 about how Rungs records and
> uses evidence, the verdict on each candidate capability, and the order they are proposed in.
> **Not authoritative for:** the proposed behaviour, which is [`evidence-layer.md`](evidence-layer.md);
> phase status, which is [`../roadmap.md`](../roadmap.md); or work status, which is each item's file.
>
> Produced for [WI-110](../backlog/items/WI-110-evidence-driven-evolution.md). Nothing here
> authorizes implementation; Phase 1 was accepted separately on 2026-12-28.

Labels used below. **Verified**: read in source or measured, with the command. **Hypothesis**: not
validated, with the experiment that would settle it. **Opinion**: mine, in the first person.
**Owner**: needs a decision by the repository owner.

## 1. The short version

Rungs already records gate outcomes, and that record had never been read as a whole. Reading it
found three defects in Rungs' own controls within a day, one of which accounts for over a third of
all recorded gate time here. The record also turned out to be missing where most agent work happens.

**Opinion.** The next step is therefore to make the existing record trustworthy and readable, and to
use it to simplify. Evaluation harnesses, risk engines and orchestration can wait, and some of them
should never be part of Rungs.

## 2. Baseline and method

- Source tree: local `main` at `697bb17` (2026-09-16), 22 commits ahead of `origin/main` at
  `6c9277a`. `node src/cli.ts check` on 2026-12-27: 32 pass, 0 fail, 11,954 ms.
- Ledger of this repository: `.ai/.gate-ledger.jsonl`, 16,088 rows from 2026-08-14 to 2026-09-16,
  aggregated per gate with a throwaway script. Only 2,736 rows carry a `run` id, which gives 86
  identifiable runs. Older rows support per-gate counts and nothing per run.
- One **private pilot consumer** of Rungs, read without modification. Only aggregates about Rungs'
  own behaviour appear here. Its ledger holds 535 rows in 12 runs over 25 days.
- Profile: `node --cpu-prof src/cli.ts check`, and a `git` wrapper on `PATH` that counted spawned
  processes, both on 2026-12-27.
- Outside sources are listed in §8 with what each one does and does not show.

What this method cannot show: whether any gate prevented a defect. A ledger row says a gate ran and
whether it fired. It says nothing about value ([ADR-0005](../decisions/ADR-0005-self-instrumentation.md)).

## 3. Current state by workstream

| Workstream | Verified today | Partial or missing |
| --- | --- | --- |
| A. Observability | Per-gate ledger row `{at, run, id, status, ms, examined, tier}` (`src/check.ts` `appendLedger`); fast-tier budget report; two `doctor` questions; the local inspector shows rows | No revision, working-tree state, requested tier, platform or invocation source. No run-level row. Per checkout only |
| B. Control lifecycle | Every gate carries `why`, provenance and both-direction self-tests; `/harden-rule` covers introduction | No procedure for reassessing, merging or retiring a gate. Nothing detects two gates doing the same work |
| C. Validation | Cumulative tiers ([ADR-0008](../decisions/ADR-0008-gate-tiers-are-levels.md)); `land` verifies the exact merge and separates inherited from introduced failures | `runGates` is serial; `command` gates run through `execSync` with no timeout; no change awareness. [WI-107](../backlog/items/WI-107-validation-routing.md) proposes explanation only |
| D. Risk | Plan tiers 0 to 2 with triggers (`modules/workflows/rules/planning-tiers.md`) | The author declares the tier. Nothing compares it with what the change touched |
| E. Evaluation | Gate self-tests; a false-positive census; a hand-classified oracle for one detector | No way to compare agents, models or instructions. Extracted boundaries exist for [Inspect AI](../research/follow-on/evaluations/inspect-ai.md) and [DSPy](../research/follow-on/evaluations/dspy.md) |
| F. Context | Always-loaded line budget, link and path checks, stale-command gate, path-scoped rules, Agent setup view | No duplicate or overlap detection. Actual consumption is visible only to the harness |
| G. Orchestration | None, by stated non-goal ([brief §8](product-brief.md#8-non-goals)); boundary rules exist | Nothing missing. See §6 |
| H. Verification | `land` refuses unknowns; `preflight` compares claims with merge effects | A work item's Review section is prose and need not name the revision or run it relies on |
| I. Bounded autonomy | `bounded-agent-loop` rule: declare limits and the terminal artifact | Review-only. No shared shape for the handoff when a limit fires |
| J. Improvement loop | Findings, work items, ADRs, `/harden-rule`, archives | Nothing closes the loop by comparing the record before and after a control changed |

## 4. What reading the record found

### 4.1 Two gates perform the same check (F-065)

`backlog-ids` and `backlog-stale-blocker` name the same engine and the same table, and
`id-integrity` always receives the whole table (`src/engine-table.ts`). Each gate therefore runs
both rules. In all 86 identifiable runs the two gates agree on status **and** on files examined. A
duplicate id is reported twice, once under a gate whose stated reason is something else.

### 4.2 That check is slow because of how one pattern is written (F-066)

The two gates took 36.6% of all recorded gate time in this repository (`backlog-ids` 18.5%,
`backlog-stale-blocker` 18.1%). In the pilot consumer, whose backlog is about five times larger, each
has a median of 3.3 s, and together they take roughly a quarter of its median fast tier (24.9 s
against a 30 s budget).

The profile attributes 2.1 s of an 11.0 s run to five regular expressions that each begin with an
optional 60-character window. In a scratch copy I matched the phrase first and read the window
afterwards. Both gates then took 11 to 33 ms over three runs, down from 991 to 1,880 ms, with the
same pass result. My first guess, a quadratic filter in the same function, changed nothing when
tested. That the rewrite is equivalent on failing input is **not** verified: only this passing tree
was run.

### 4.3 The most expensive gate re-verifies the package, not the repository (F-070)

`gates-self-tests-both-directions` takes 44.8% of recorded time here. It spawned 162 of the 170 `git`
processes in one run to build fixtures. It reads tables from the installed CLI and resolves them with
module defaults (`src/engines.ts` `parseTable`), so for a given CLI version and set of registered
gates its answer does not depend on the consumer's content. In this repository that is right, because
this is where engines change. In a consumer it repeats a check that a release already passed.

### 4.4 The documented default differs from the behaviour (F-067)

`rungs check` with no tier runs every tier (`selectRunnerGates`). The shipped
`concurrent-sessions.md` says the same command is "The fast tier. Run it constantly". The `gates`
fragment is ambiguous. The consumer independently recorded the cost of believing the documentation.

### 4.5 The record is absent where the work happens (F-068)

The ledger is gitignored and belongs to one checkout. In the pilot consumer it holds 12 runs for a
month in which several hundred pull requests merged, because most sessions ran in cloud containers
or temporary worktrees that were then discarded. "This gate has never fired" is therefore a statement
about one checkout. ADR-0005 pins this for CI. It does not say it for ephemeral sessions, which are
now the common case there.

### 4.6 Low failure counts mislead in both directions

At least ten gates here have never failed in hundreds of runs. Some guard exactly what their
absence of failures suggests they guard. In the consumer, the gate that failed most often after the
working-tree check failed because a shell was missing from `PATH`, not because of a defect. A count
alone would keep the second and question the first.

### 4.7 Status history cannot carry duration metrics unaided

Of 101 work items with history on `origin/main`, 75 were only ever recorded as `done` and 13 were ever
`in_progress`. The consumer shows the same shape at larger scale. A median duration computed from
status fields would describe a minority of items without saying so.

Commits carry more. In the consumer about nine in ten non-merge commits name the agent session in a
trailer, and more than three quarters of subjects name a work item. **Opinion:** the revision is the
right join key, and Rungs should record it and derive the rest.

## 5. Feasibility by capability

Overhead is what a consumer pays. "None" means no new file, field or habit.

| Capability | Problem and evidence | Verdict | Overhead | Main risk and uncertainty |
| --- | --- | --- | --- | --- |
| Run-level record | §3 A, §4.5; `tool-evaluation-2026-09-05.md` already recommended structured results | **Build first** | None. One more row per run | Older readers must ignore the new row |
| Evidence report | §4.1 to §4.3 were all found by hand | **Build first** | None until run | Being read as a score |
| Portable results | §4.5 | **Build second** | One optional CI step | Imported files can be forged or duplicated |
| Time limits | `execSync` has no timeout; one consumer lint run took 2,754 s against a median of 94 s | **Build second** | One optional field | Killing a process tree on Windows |
| Delivery facts from git | §4.7 | **Build second, with coverage** | None | Reads as precision it does not have. **Owner:** [ADR-0013](../decisions/ADR-0013-delivery-facts-derived-from-git.md) |
| Control review | §4.1, §4.3, §4.6 | **Extend `/harden-rule`** | One review when evidence warrants | Retiring a rare but important gate |
| Handoff at a limit | `bounded-agent-loop` has no shared shape | **Extend one rule** | Written only when a limit fires | Becoming a form |
| Completion evidence | A test-gaming study found the visible-to-hidden gap grew about 28 points per tenfold increase in size ([adjacent practices](../research/adjacent-practices-2026-09-16.md)) | **Extend the item template** | One line per item in review | An agent can write the line without doing the work |
| Validation routing | [WI-107](../backlog/items/WI-107-validation-routing.md) | **Accept WI-107, explanation only** | One declaration per repository | Read as "these gates are enough" |
| Risk floor | The author declares the plan tier | **Validate after routing** | A `floor` on a route | A path is a weak proxy for risk |
| Parallel command gates | Two consumer gates take 84% of recorded time and are independent processes | **Experiment** | One field per gate | Contention can make both slower. Unmeasured |
| Cross-run caching | §4.2 and §4.3 can be fixed without it | **Defer** | High: complete input declarations | A stale pass. Nx documents undeclared inputs producing stale hits |
| Skipping gates by change | Meta's selection halved cost and still reported over 99.9% of faulty changes, trained on a very large history | **Reject for now** | High | No consumer has that history |
| Harness telemetry import | Claude Code and Codex both export OpenTelemetry, off by default | **Defer to an optional adapter** | A collector | Conventions are still "Development" and can be renamed |
| Agent and model evaluation | Single runs vary by 2.2 to 6.0 points | **Companion, feasibility spike only** | High token cost | Small samples mislead. See §5.1 |
| Duplicate instruction detection | Two gate families overlap in prose here; prevalence unknown | **Experiment on the existing corpus first** | None | False positives; contradiction needs judgement |
| Adaptive orchestration | Multi-agent gains depended on task type: +80.8% on parallel work, −39% to −70% on sequential, no coding benchmark | **Reject for core** | High | Turns Rungs into a runtime |
| Composite score, agent ranking | None | **Reject permanently** | | Goodhart. ADR-0005 already refuses it |

### 5.1 Why evaluation is not Phase 2

Detecting an improvement in success rate from 60% to 80% with 80% power at the 5% level needs about
79 independent trials per arm. From 60% to 70% it needs about 354 (two-proportion normal
approximation, computed for this document). A small team will not run 700 agent trials to choose a
sentence in `AGENTS.md`.

Ten historical tasks with three trials each can expose a large regression and test whether the
harness works. They cannot rank two good models. **Opinion:** saying that plainly is worth more than
shipping a benchmark command. Tasks drawn from a public repository are also likely to be known to the
model: OpenAI stopped reporting SWE-bench Verified in February 2026, partly because every frontier
model it tested could reproduce reference details for some tasks.

### 5.2 Which metrics are available

| Metric | Source | Status |
| --- | --- | --- |
| Gate duration, failures, could-not-run | Runner | Observable now or with EVO-101 to EVO-104 |
| Request to merge, item duration | Git history and status transitions | Derivable, incomplete, reported with coverage |
| Later fix citing a finished item | Git history | Derivable as a **count of citations**. Not a rework rate |
| Validation failures before merge | `land`, imported results | Derivable where results are kept |
| Tokens, model, tool calls, context size | Harness | Requires harness telemetry |
| Human interventions | Harness prompt events | Requires telemetry; a prompt is not necessarily an intervention |
| First-pass acceptance, instruction adherence, scope violations | Person or judge | Requires judgement. Not proposed |
| Which control prevented a defect | Nobody | A counterfactual. Refused by ADR-0005 |
| Commits, lines, agents, concurrency | Easy | Reported as volume at most, never as value |

## 6. Rejected and deferred, with what would reopen each

| Candidate | Disposition | Reopens when |
| --- | --- | --- |
| Orchestrator, agent runner, model router | Reject. Policy belongs in rules, execution in the harness | Never as core. A companion may consume the structured results |
| A separate Tier 0 to 3 risk ladder | Reject as a new vocabulary. Rungs already has maturity rungs, gate tiers and plan tiers | The plan tiers prove unable to carry a floor |
| Owner, review date and expiry on every gate | Reject. Cost and firing history can be derived | Two maintainers dispute who owns a gate |
| An evidence database or hosted dashboard | Reject. JSON lines plus the local inspector | A ledger too large to read in a second. Today's is 1.5 MB |
| An evaluation module in the installed set | Defer to a companion | The WI-120 spike reproduces a known difference |
| Cross-run cache | Defer | A deterministic gate with complete declared inputs still dominates cost after WI-111 |
| Changed-path skipping | Reject for now | Routing's explanation has been compared with full runs and missed none of their failures, over a number of failures the owner sets beforehand |
| OpenTelemetry in core | Defer | The agent conventions reach a stable tagged release |
| Automatic retirement or weakening of a gate | Reject permanently | |
| Exception review | Already deferred by [WI-101](workflow-extensions-2026-09-15.md) | The trigger recorded there |

## 7. Governance cost of the proposal

| Proposal | Authoring | Per run | Removes |
| --- | --- | --- | --- |
| Faster, separate backlog gates | None | About −2.2 s here; about −6.6 s at the consumer's median, if the ratio holds | One duplicate finding per failure |
| Run row | None | One append | Guessing which tree a result came from |
| Report | None | On request only | Hand-written ledger scripts |
| Portable results | One CI step, optional | One file | |
| Time limits | One field where wanted | None | Runs that never end |
| Control review | One section in an existing skill | None | Gates, when evidence supports it |
| Routing and floor | One declaration | Milliseconds | The hand-written matrix |

No proposal adds a mandatory field, register or service. **Opinion:** if the first two phases do not
lead to at least one control being merged, retiered or retired, the programme has added governance
without paying for it and should stop there.

## 8. Outside evidence

Read 2026-12-27. Where I read only an abstract or a summary, the entry says so.

- [Claude Code monitoring](https://code.claude.com/docs/en/monitoring-usage.md): opt-in
  OpenTelemetry with session ids, token and estimated cost counts. Prompt text is redacted by
  default. No file exporter is listed.
- [Codex advanced configuration](https://learn.chatgpt.com/docs/config-file/config-advanced):
  `[otel]` off by default, `log_user_prompt = false`, and project `hooks.json` with `PreToolUse`.
  ADR-0010 calls Claude Code the one harness with hooks, which this contradicts (F-069).
- [OpenTelemetry generative AI conventions, explained](https://www.dash0.com/knowledge/opentelemetry-genai-semantic-conventions-explained):
  still at Development status in September 2026. A vendor's summary, not the specification.
- [On Randomness in Agentic Evals](https://arxiv.org/abs/2602.07150) and
  [Identical Runs, Different Results](https://arxiv.org/abs/2609.33812): run-to-run variation is as
  large as the differences usually reported. The second uses one tabular task.
- [Why we no longer evaluate SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/):
  59.4% of 138 audited problems had material issues.
- [Predictive Test Selection](https://arxiv.org/abs/1810.05286) (abstract): cost halved, over 95% of
  individual failures and over 99.9% of faulty changes still reported.
- [Nx sandboxing](https://nx.dev/docs/features/ci-features/sandboxing): an undeclared input can lead
  to a stale result being served.
- [Towards a Science of Scaling Agent Systems](https://arxiv.org/abs/2512.08296): 180
  configurations, four benchmarks, none of them coding.
- [Cross-Context Review](https://arxiv.org/abs/2603.12123) (F1 28.6% in a fresh session against
  24.6% in the same one) and [its follow-up](https://arxiv.org/abs/2610.01471): a fresh session
  helped modestly, and a second model found partly different errors. One author, planted errors, and
  artifacts that are mostly Korean tutorials. This supports optional fresh-session review on risky
  changes and nothing stronger.
