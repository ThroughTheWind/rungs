# Small-team AI-assisted development: documented pain points against the module set — 2026-09-16

> Research for [WI-108](../backlog/archive/WI-108-small-team-ai-pain-points.md). Web sources read
> 2026-09-16; every figure names its source and the source's own date. Where a source is a vendor
> or a marketing blog, that is said. Where I judge, it is first person and marked as opinion. This
> document assesses; it authorizes no module, gate or item.

## Question

What do developers working alone or in teams of a few say goes wrong when they develop with AI
assistants and agents, and which of those problems can repository infrastructure of the kind rungs
installs address, partly address, or not touch at all?

## Method

Primary sources first: the 2025 Stack Overflow, JetBrains and DORA surveys, the METR randomized
trial and its 2026 update, GitClear's repository-scale code-quality measurements, Faros AI's
telemetry study, GitHub's Octoverse, Qodo's survey, two 2026 arXiv papers and the vendor's own
Claude Code guidance. Secondary blogs were used only to find primary sources; the "vibe coding
rescue" statistics circulating in 2026 marketing posts (8,000 startups, $50k–$500k rebuilds, 45%
vulnerable code) were not traceable to a published method and are **excluded**. Small-team
specificity is thin in every source: the surveys report by company size at best, and none isolates
solo developers. Where a finding is about developers in general, it is applied to small teams with
that caveat stated.

## What the sources say

### Frequency and trust

- Stack Overflow 2025 (49,009 responses, 166 countries; [survey AI section](https://survey.stackoverflow.co/2025/ai),
  published July 2025): 84% use or plan to use AI tools; 46% actively distrust AI accuracy versus
  33% who trust it; 3% "highly trust". The top frustration is "AI solutions that are almost right,
  but not quite" at 66%, followed by "debugging AI-generated code is more time-consuming" at
  45.2%; 75.3% would still ask a person "when I don't trust AI's answers". Agents: 31% use or plan
  to use them, 37.9% do not plan to.
- JetBrains State of Developer Ecosystem 2025 (24,534 developers, April–June 2025;
  [blog](https://blog.jetbrains.com/research/2025/10/state-of-developer-ecosystem-2025/)): 85%
  use AI tools regularly, 44% say AI is fully or partially adopted into their workflow; the stated
  fears centre on "losing control" while caring about quality, reliability and security.
- DORA 2025 (Google Cloud, [announcement](https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report),
  2025-09-23): 90% use AI at work; more than 80% believe it raised their productivity; 30%
  report little or no trust in AI-generated code.
- Qodo 2025 (609 developers, vendor survey; [report](https://www.qodo.ai/reports/state-of-ai-code-quality/)):
  65% say AI "misses relevant context" during refactoring; 26% of top-three improvement votes ask
  for better contextual understanding, 24% for fewer hallucinations; 51% of active AI users work
  at companies with 10 or fewer developers. This is the only source with a small-company split,
  and it is a vendor's.

### Measured effect on work, not on feeling

- METR randomized trial (16 experienced open-source developers, 246 issues, February–June 2025;
  [blog](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)): developers
  took 19% longer with AI allowed, expected a 24% speedup beforehand and still believed in a 20%
  speedup afterwards. Repositories were mature (1M+ lines) with implicit standards around
  "documentation, testing coverage, or linting/formatting". The [2026-02-24 update](https://metr.org/blog/2026-02-24-uplift-update/)
  reports selection bias in the follow-up, an estimated −18% (CI −38% to +9%) for the 10 original
  participants and −4% (CI −15% to +9%) for 47 new ones, and a change of design. The direction is
  uncertain; the perception gap is the stable finding.
- Faros AI telemetry (10,000+ developers, 1,255 teams, published 2025-07-23;
  [report](https://www.faros.ai/blog/ai-software-engineering)): teams with high AI adoption
  complete 21% more tasks and merge 98% more pull requests, but review time rises 91%, average PR
  size 154% and bugs per developer 9%, and "we observed no significant correlation between AI
  adoption and improvements at the company level".
- GitHub Octoverse 2025 ([post](https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/),
  2025-10-28): commits up 25.1% to nearly one billion, pull requests created up 20.4%, comments
  on commits down 27%; more than one million pull requests opened by a coding agent between May
  and September 2025.
- GitClear ([2025 report](https://www.gitclear.com/ai_assistant_code_quality_2025_research), 211M
  changed lines 2020–2024; [2026 report](https://www.gitclear.com/the_ai_code_quality_maintainability_gap),
  623M changes 2023–2026): copy/pasted lines rose from 8.3% to 12.3% of changed lines by 2024 and
  15.7% in the first half of 2026; moved (refactored) lines fell from about 25% in 2021 to under
  10% in 2024 and 3.8% in 2026; duplicated blocks per million changed lines rose from 40.3 (2023)
  to 73.0 (2026 to date); two-week churn up 15%; "long-term update percent" of legacy code fell 74%
  from 1.7% to 0.46%. GitClear sells the analysis; the corpus is large enterprise repositories,
  not small teams.
- arXiv 2605.02273 (Duma et al., 2026-05-04, AIDev dataset): "most AI-generated PRs receive no
  review and, when reviewed, are largely dominated by AI agents rather than humans"; human
  involvement appears as agent steering rather than independent evaluation.
- arXiv 2605.01160 (Farrag, 2026-05-01): argues that "specification discipline, not model
  capability, is the binding constraint on AI-assisted software dependability", naming the review
  bottleneck and the context window as amplifying mechanisms. One author, a four-month pilot;
  cited as a position, not a result.

### Practitioner and vendor guidance

- Pete Hodgson, 2025-05-22 ([post](https://blog.thepete.net/blog/2025/05/22/why-your-ai-coding-assistant-keeps-doing-it-wrong-and-how-to-fix-it/)):
  the assistant is "a brand new hire" every session and "will not learn as it goes"; conventions,
  preferred libraries and test procedures must be written into rules files, "onboarding materials
  for an LLM that's having a permanently recurring first day on the team". Personal experience,
  no measurement.
- Anthropic, Claude Code best practices ([page](https://code.claude.com/docs/en/best-practices),
  read 2026-09-16): "Bloated CLAUDE.md files cause Claude to ignore your actual instructions";
  "Treat CLAUDE.md like code: review it when things go wrong, prune it regularly"; "Unlike
  CLAUDE.md instructions which are advisory, hooks are deterministic"; "Give Claude a check it can
  run"; "If you can't verify it, don't ship it"; put occasional workflows in skills so they load on
  demand; use a fresh session or subagent to review, because a model "won't be biased toward code
  it just wrote".
- DORA's AI Capabilities Model ([report](https://dora.dev/ai/capabilities-model/report/), 2025)
  names seven amplifiers: clear and communicated AI stance, healthy data ecosystems, AI-accessible
  internal data, strong version control practices, working in small batches, user-centric focus,
  quality internal platforms. The 2025 report's own sentence: "Without robust control systems,
  like strong automated testing, mature version control practices, and fast feedback loops, an
  increase in change volume leads to instability."

## The pain points, consolidated

Eight recurring problems, each with its strongest evidence. The small-team column is my reading
of how the problem changes when there is no second reviewer, no platform team and no process
owner; it is opinion unless a source is named.

| # | Pain point | Strongest evidence | Why it is worse for one to three people (opinion unless cited) |
| --- | --- | --- | --- |
| P1 | Almost-right output whose debugging costs more than it saved | SO 2025: 66% and 45.2%; METR: perceived +20%, measured −19% | The person who prompted is the only person who can notice; there is no reviewer with fresh eyes, so the perception gap goes uncorrected |
| P2 | Context loss and convention drift between sessions: the assistant repeats corrected mistakes and ignores project patterns | Qodo: 65% "misses relevant context"; Hodgson; Anthropic's own guidance on rules files | A solo developer also forgets, and often never wrote the convention down, so there is nothing to load |
| P3 | Instruction files that grow until they are ignored, or that name commands and paths which no longer exist | Anthropic: bloated files are ignored; this repository's own gates exist because `rift-forge` reached 1,513 lines ([instructions module incident](../../modules/instructions/module.toml)) | Nobody else reads the file, so drift is found by the agent misbehaving, not by review |
| P4 | Review becomes the bottleneck; PRs grow and merge with less human attention | Faros: +98% PRs, +91% review time, +154% PR size, +9% bugs; Octoverse: commit comments −27%; arXiv 2605.02273 | With one reviewer, review is the whole team's capacity; "31% more PRs merging with zero review" in vendor telemetry is the daily condition for a solo developer, not an anomaly |
| P5 | Verification is skipped because nothing forces it; "looks done" is the only signal | Anthropic: "Without a check it can run, 'looks done' is the only signal available"; DORA: change volume without control systems leads to instability | Small teams rarely have CI gates beyond a test run, and the agent stops when the stop looks plausible |
| P6 | Maintainability decay: duplication instead of reuse, refactoring collapses, churn rises | GitClear 2025 and 2026 series | No architect or code owner notices the fourth copy of a helper; the developer is the one who asked for it |
| P7 | Losing the thread across sessions and agents: what was decided, what is in flight, what was abandoned | JetBrains: "losing control"; the four extracted repositories' session-handoff and stale-status incidents ([synthesis](synthesis.md) §4); F-056 here | A solo developer runs several agent sessions a day and is the only memory between them |
| P8 | Distrust without a way to act on it: developers do not trust output but have no repository-level mechanism that would earn trust | SO 2025: 46% distrust; DORA: 30% little or no trust; JetBrains: control | Trust in a large team is delegated to process; a small team has to build the process itself, which is exactly the work AI was meant to remove |

Not in the table because no source measured it: the cost of setting up and maintaining the
guidance files, skills and hooks themselves. Every practitioner remedy above assumes that cost is
paid; none reports how often it is abandoned. I hold this as the main open question.

## Can a rungs module address them?

The module set was extracted from four repositories built by one operator with agents between
2026-03 and 2026-08 ([research index](README.md)), which is itself a small-team corpus. That is a
relevance argument, not proof: the eight failure modes in [synthesis §4](synthesis.md) were found
in repositories of one to a handful of contributors, and the module set is the response to them.
What follows maps each pain point to what is installed today, what the interface work added, and
what would still be missing. Rows say "reduces", "partly" or "no", never "solves".

| Pain point | Module(s) and mechanism | Verdict | What remains, and the cost |
| --- | --- | --- | --- |
| P1 almost-right output | `gates` runs the registry on every change; `ci` runs it in a matrix; the check plan and results are visible in the local interface (WI-100) | **Partly.** A gate catches what a gate checks: broken links, stale renderings, id integrity, a command that does not exist. It does not judge logic. | The team must register its own build/test/lint commands as `command` gates; rungs makes that one TOML entry and keeps the ledger. Nothing here closes the perception gap METR measured except the habit of reading the ledger |
| P2 context loss, convention drift | `instructions` (entry document with a line budget, path-scoped rules rendered per harness, `instructions-stale-commands`), `skills` (procedures loaded on demand, descriptions that route, neighbours named), `session` (handoff read first) | **Reduces.** This is the pain point the module set was built for; the render pipeline is the mechanism vendors describe by hand | The conventions still have to be written. `doctor` proposes what exists; it cannot author a rule. Cost: `render` after every rule edit, and the budget refusing growth |
| P3 instruction bloat and rot | `instructions-core-size` (200-line budget, Anthropic's guidance), `instructions-stale-commands`, `instructions-render-current`, `instructions-imperatives` census (explain-only, ADR-0011) | **Reduces.** The 200-line gate and the stale-command detector are direct, mechanical answers | The census counts imperatives and asserts nothing about enforcement; deciding what to cut is judgment. Cost: a gate that reddens when the file grows, which is the point |
| P4 review bottleneck | `backlog` (one item, one branch, status that must agree with git), `gates-*`, `concurrency` (verified base, `land` that refuses to redden the branch), `release` | **Partly.** Small batches and a merged-status gate make the queue visible and keep an unreviewed merge from lying about its state; `land` verifies the merged tree before advancing | Nothing reviews the diff. The vendor's fresh-context reviewer and WI-104's prompt handoff can hand a review to a second session, which a solo developer can run; whether that substitutes for a person is unmeasured. Cost: `concurrency` is rung 5 and priced for many sessions; a solo developer should stop at `backlog` + `gates` |
| P5 verification skipped | `gates` with declared tiers and a ledger; hooks through the launcher (`instructions-shell-backticks`); `ci` | **Reduces** where a check exists; **no** where it does not | rungs cannot write the team's tests. It can refuse a commit that names a command the repository lacks and can run what is registered. WI-107 (proposed) would show which gates guard a change; it cannot make a missing test exist |
| P6 maintainability decay | none directly; `audit` produces findings rows from a repeatable assessment; `findings` keeps the register | **No.** No module measures duplication, churn or refactoring | This is a code-analysis problem (GitClear-class tooling), outside repository infrastructure. A team can register such a tool as a `command` gate; rungs would run it and record it, nothing more |
| P7 losing the thread | `session` (resume point, active constraints, dated archive), `backlog` (`backlog-merged-status`, `backlog-stale-blocker`), `findings`, `adr` (immutable decisions with an admission rule); WI-105 shows what the agent has; WI-106 (proposed) would gate declared active items | **Reduces.** Directly extracted from this failure: F-056 is the local instance, and the handoff document exists because sessions re-derived and diverged | The handoff is prose and stays authored; only declared references can be checked (WI-101). Cost: a close-session ritual every time, which is the price of the next session starting warm |
| P8 distrust without mechanism | The ledger, `doctor --explain` evidence rows, the local interface's evidence pane and prompt handoffs, provenance on every module ("paid for once already") | **Partly.** rungs gives a small team the process a large team delegates to, in file form | It does not make output trustworthy; it makes what was checked visible. Whether that changes a developer's trust is unmeasured |

Two boundary statements, so the table is not read as more than it is:

- **Model quality is not in scope.** P1 and P6 are largely properties of the generated code; a
  repository module can surround them with checks and records, not remove them.
- **Adoption cost is unmeasured on both sides.** Every "reduces" above costs a ritual (render,
  check, close-session, keep the item honest). The sources never measure how often such rituals
  are kept by teams of one to three; this repository's own evidence is one operator over six
  months, and the interface work (WI-100 to WI-105) was started because the ritual was too spread
  out to keep. That is an argument for the tool and evidence that the cost is real.

## What a small-team profile would and would not include (opinion, mine)

The `minimal` and `tracked` profiles already exist ([module catalog](../design/module-catalog.md)).
Read against the table, a team of one to three gets the most for the least from `instructions`,
`gates`, `backlog`, `findings` and `session` (rungs 0–1, the `tracked` profile), plus their own
build and test commands registered as gates. `skills` earns its place once procedures repeat;
`adr` once a decision is relitigated. `concurrency` (rung 5) is priced for many sessions on one
branch and is the wrong first purchase for a solo developer even when running several agent
sessions, because its cost is the land protocol, not the worktrees. Nothing in the sources argues
for a new module; the gaps are a code-quality analyser (P6, outside scope) and a measured answer to
whether the rituals survive contact with a two-person team (P2–P7), which only adoption can give.

## Open questions this research cannot settle

1. No source isolates solo developers. Qodo's 51% at companies of ten or fewer is the closest,
   and it is a vendor sample of 609.
2. The direction of the productivity effect is unsettled (METR: −19% then −4% with wide
   intervals); the perception gap is the durable finding, and it argues for measurement (a ledger)
   over confidence.
3. Whether a written convention loaded every session reduces "almost right" output is asserted by
   vendors and practitioners, not measured anywhere I found.
4. Whether a small team keeps the rituals is the question WI-064 (Arena Lab adoption) exists to
   answer, and it has not been run.
