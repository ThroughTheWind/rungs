# Adjacent and experimental practices around AI-assisted development — 2026-09-16

> Research for [WI-109](../backlog/archive/WI-109-adjacent-practices.md), widening
> [`small-team-ai-pain-points-2026-09-16.md`](small-team-ai-pain-points-2026-09-16.md) to the
> practices, standards and tools that sit next to what rungs installs. Web sources read
> 2026-09-16; every figure names its source and date; vendors and project READMEs are named as
> such; star counts are what a page showed on the day and prove attention, not use. Opinion is
> first person and marked. This document assesses; it authorizes no module, gate or item.

## Question

Which emerging practices are close fits to a repository-infrastructure tool for coding agents,
what evidence exists that they work or fail, and where does rungs overlap, differ, or leave a gap?

## Nine practices, with evidence

### 1. Instruction-file standards: AGENTS.md and Agent Skills

- [agents.md](https://agents.md/) states the file is "used by over 60k open-source projects",
  lists 24 supporting agents, is "stewarded by the Agentic AI Foundation under the Linux
  Foundation", and defines precedence: "The closest AGENTS.md to the edited file wins; explicit
  user chat prompts override everything."
- [agentskills.io](https://agentskills.io/): a skill is a folder with `SKILL.md` carrying `name`
  and `description` at minimum, loaded by progressive disclosure (name and description at
  startup, the body on activation). The site's client showcase lists 46 products on 2026-09-16,
  including Claude Code, Codex, Gemini CLI, Copilot, Cursor, Kiro and Goose.
- Lulla et al., [arXiv 2601.20404](https://arxiv.org/abs/2601.20404) (2026-01-28, revised
  2026-03-30): across 10 repositories and 124 pull requests run with and without `AGENTS.md`,
  presence correlated with "lower median runtime (Δ 28.64%)" and "reduced output token
  consumption (Δ 16.58%)" with "comparable task completion behavior". Small sample; correlation.
- Mohsenimofidi et al., [arXiv 2510.21413](https://arxiv.org/abs/2510.21413) (2025-10-24,
  revised 2026-02-05), 466 projects: "there is no established content structure yet and … a lot
  of variation in terms of how context is provided".
- Galster et al., [arXiv 2602.14690](https://arxiv.org/abs/2602.14690) (2026-02-16, revised
  2026-06-30), 2,853 repositories across five tools: "Context Files dominate the configuration
  landscape and are often the sole mechanism"; "Few repositories adopt advanced mechanisms such as
  Skills and Subagents"; "Skills predominantly rely on static instructions rather than executable
  scripts"; Claude Code users employ "the broadest range of mechanisms".
- Zietsman, [arXiv 2604.21090](https://arxiv.org/abs/2604.21090) (2026-04-22), 34 public
  governance files: "37% of evaluated file-model pairs score below the structural completeness
  threshold"; the files "exhibit consistent structural patterns that automated static analysis
  could detect and remediate". One author, small corpus, a framework of its own.
- Khosravani and Mockus, [arXiv 2606.24429](https://arxiv.org/abs/2606.24429) (2026-06-23),
  180M+ repositories: agents produce "over 320,000 commits per month"; Claude Code led with
  "886,122 commits across 17,295 projects" and dominated "silent, configuration-file-only adoption
  (21,078 projects)"; bot-account lookup alone recovered 3.3% of Claude Code commits.

### 2. One source, many harness files: Ruler

- [intellectronica/ruler](https://github.com/intellectronica/ruler) (README read 2026-09-16):
  "a single source of truth for all your AI agent instructions, automatically distributing them to
  the right configuration files"; a `.ruler/` directory of Markdown concatenated in a fixed order
  and written to 30+ agent config files; nested rule loading behind a flag; MCP server settings
  propagated from `ruler.toml`; "Ruler creates backups with `.bak` extension" before overwriting.
  The stated problem: "Inconsistent guidance across AI tools, duplicated effort maintaining
  multiple config files, context drift as project requirements evolve."

### 3. Agent-oriented task trackers: Beads and Backlog.md

- [steveyegge/beads](https://github.com/steveyegge/beads) (README read 2026-09-16; the page
  showed 27.2k stars): "Distributed graph issue tracker for AI agents, powered by Dolt";
  embedded Dolt database in `.beads/`, a JSONL export that is "not the source of truth or a
  backup"; hash ids "prevent merge collisions in multi-agent workflows"; `bd ready` lists
  unblocked work; `bd remember` stores memory; "Semantic 'memory decay' summarizes old closed
  tasks to save context window". Released October 2025 by Steve Yegge.
- [MrLesk/Backlog.md](https://github.com/MrLesk/Backlog.md) (README read 2026-09-16; 6.7k
  stars): "Markdown-native Task Manager & Kanban visualizer for any Git repository"; tasks are
  plain `.md` files in a project-local folder; an MCP server exposes workflow instructions so
  agents manage tasks "without touching files directly"; "nearly all of Backlog.md's own code is
  written by AI agents working through Backlog.md itself".

### 4. Spec-driven kits: Spec Kit and Kiro

- [github/spec-kit](https://github.com/github/spec-kit) (README read 2026-09-16; the page showed
  137k stars): "an open source toolkit that gives AI coding agents structured processes, reusable
  templates, and documented outcomes"; commands `/speckit-constitution`, `-specify`, `-plan`,
  `-tasks`, `-implement`, `-converge`, plus bug and assessment flows; requires Python 3.11+ and
  `uv`. Kiro ([kiro.dev](https://kiro.dev/)) sells "structure to AI coding with spec-driven
  development" and supports Agent Skills.
- Farrag, [arXiv 2605.01160](https://arxiv.org/abs/2605.01160) (2026-05-01), one author, a
  four-month pilot of Spec Kit and a TDAD variant: "specification discipline, not model
  capability, is the binding constraint". The "60–80% fewer rework cycles" figure that circulates
  in 2026 blogs has no published method and is **excluded**.

### 5. Deterministic guardrail hooks

- [bram-wq/agent-guardrails](https://github.com/bram-wq/agent-guardrails) (README read
  2026-09-16): ten hooks for Claude Code and Codex CLI (fence-guard for protected-branch pushes and
  history rewrites, goal-guard refusing "done" without a recorded passing check, secret-write-guard,
  config-tamper-guard for `.claude/settings*.json` and `.claude/hooks/`, scope-guard, and others),
  "1,785 test cases" as "paired must-fire/must-not-fire tests … because false positives make
  protection difficult to keep enabled". Its own limit: "They run as your user, from files the
  agent can edit … they do not stop an agent that wants to bypass them."
- Anthropic's guidance ([best practices](https://code.claude.com/docs/en/best-practices), read
  2026-09-16): "Unlike CLAUDE.md instructions which are advisory, hooks are deterministic."

### 6. Persistent memory for agents

- Local-first memory servers for coding agents (Vestige with FSRS-6 decay and "contradiction
  inspection"; Tree Ring Memory with audit and consolidation; Beads' `bd remember`) appear in 2026
  tool lists; none I found publishes an evaluation on coding tasks.
- Zhang et al., [arXiv 2603.23064](https://arxiv.org/abs/2603.23064) (2026-03-24): in a personal
  agent with background execution, "untrusted content encountered during heartbeat-driven
  background execution can silently pollute agent memory"; "routine memory-saving behavior can
  promote short-term pollution into durable long-term memory at rates up to 91%", with
  cross-session influence "reaching 76%" on a pre-fix February 2026 build.

### 7. Parallel agents in worktrees

- Practitioner guides in 2026 (Upsun, Augment, MindStudio, GitButler) describe one worktree per
  agent as the default; GitButler's own caveat, quoted in those guides: "The worktrees are
  separate, so you can create merge conflicts between them without knowing."
- Xu et al., [arXiv 2607.04697](https://arxiv.org/abs/2607.04697) (2026-07-06), 33,596 agent PRs
  in 2,807 repositories: "40.2% of repositories contain co-active agent-authored PR pairs";
  co-active pairs are "79.4% of all PRs generated by an AI agent"; cross-agent pairs conflict at
  "41.7% vs. 19.8%" for same-agent pairs; "nearly 42% of conflicts were structural".

### 8. What happens to agent pull requests

- The AIDev dataset holds 932,791 agentic PRs from five agents. Ehsani et al.,
  [arXiv 2601.15195](https://arxiv.org/abs/2601.15195) (2026-01-21), 33,000 PRs: rejected PRs are
  larger, touch more files and more often fail CI; documentation, CI and build tasks merge most,
  performance and bug-fix tasks least; qualitative causes include "lack of meaningful reviewer
  engagement, duplicate PRs, unwanted feature implementations, and agent misalignment".
- Peralta et al., [arXiv 2605.22534](https://arxiv.org/abs/2605.22534) (2026-05-21, MSR 2026),
  9,799 human-reviewed closed agentic PRs: "only 35.7% of rejections reflected clear agent
  failures"; "31.2% were driven by workflow constraints"; 5.5% of merged PRs "showed no visible
  interaction trace". Merge rates by agent reported across these studies range from 49.6%
  (Copilot) to 86.6% (Codex), which the authors attribute partly to workflow embedding rather than
  capability.

### 9. AI code-review agents

- Only vendor comparisons and blogs were found (false-positive rates of 5–30% and a 44% catch
  rate for one tool, unsourced). No independent study; recorded as **unmeasured** and not used.

## Fit against rungs

Columns: what the practice does, what rungs already has, the verdict (existing module · proposal
already open · candidate · outside), and the cost or risk. The verdicts are mine.

| # | Practice | rungs today | Verdict | Cost or risk |
| --- | --- | --- | --- | --- |
| 1 | AGENTS.md / Agent Skills standards | `instructions` emits `AGENTS.md` with a thin `CLAUDE.md` bridge; `skills` ships spec-pure `SKILL.md` and the gates that hold it; the evidence rule requires provenance per module | **Existing module, aligned.** The two standards are the ones the modules target; the 2,853-repo study's "context files are often the sole mechanism" is what the render pipeline and gates add to | The 466-project study says no content structure has settled; the shipped template is one structure, and its 200-line budget is the one mechanical answer to the bloat the vendor warns about. A nested-`AGENTS.md` precedence rule ("closest wins") is what the `agents-md` degradation already produces for directory-scoped rules |
| 2 | Ruler | `render` writes four harness targets (Claude, Copilot, Cursor, `AGENTS.md`) from `.ai/rules/`, with a render report and a freshness gate | **Existing module, narrower reach.** Ruler writes 30+ targets and MCP settings and has no gate; rungs writes four and refuses a stale rendering | Breadth is Ruler's; enforcement is rungs'. A team on an agent rungs does not render for has to choose. Candidate, not proposal: additional render targets are a manifest change, and the report already records what each harness drops |
| 3 | Beads, Backlog.md | `backlog` keeps items as Markdown with ids, an eight-status lifecycle, a board and three bookkeeping gates; `backlog archive` is the only mutation the CLI offers | **Proposal already open (WI-106) for dependencies; divergence on "ready".** Beads' `bd ready` sells unblocked work as the agent's next task; WI-101 decided a satisfied prerequisite never means permission. Backlog.md's MCP server lets agents avoid the files; rungs keeps files authoritative and the browser inert | The market has validated the demand for dependencies and for agents querying the tracker; rungs answers the first with WI-106 and refuses the second by constraint (WI-100). Beads' database backend trades human-readable diffs for merge-safe ids; the eight-status Markdown item keeps diffs and loses atomic claiming, which matters only with several agents |
| 4 | Spec Kit, Kiro | `backlog` items carry requirements, impacts, approach, acceptance criteria and out-of-scope; `specs` (rung 2) adds stable story ids and an overclaiming gate; `workflows` sizes the planning | **Existing modules, different mechanism.** Spec Kit is a prompt workflow with templates and no gate on the artefact; rungs gates the artefact and leaves the prompting to skills | A "constitution" is the always-on entry document; rungs already has it with a budget. The rework-reduction claims are unmeasured. Spec Kit's Python and `uv` requirement is a dependency rungs deliberately lacks |
| 5 | Guardrail hooks | One hook gate (`instructions-shell-backticks`, ADR-0010) dispatched through the pinned launcher; every gate has both-direction self-tests (`gates-self-tests-both-directions`); WI-105 shows what hooks are present | **Candidate.** The paired must-fire/must-not-fire discipline is this repository's own self-test rule applied to hooks; the ten guards are engines rungs does not have (protected-branch push, secret write, config tamper, "done" without a passing check) | Each would be a designed module with `provenance.kind = "designed"` unless an incident pays for it; agent-guardrails' own limit ("files the agent can edit") applies to `.claude/settings.json` here too, and a config-tamper hook would guard the launcher and the registry. The one-second launcher cost per hook call (ADR-0010) multiplies by ten |
| 6 | Persistent agent memory | `session` is curated memory: a handoff rewritten at close, active constraints, a dated archive; nothing writes memory automatically | **Outside, by design.** The pollution study is the strongest argument I found for curated over accumulated memory; the "50 First Dates" demand is real and the handoff is rungs' answer to it | Whether a rewritten handoff beats an auto-memory store on real sessions is unmeasured on both sides. A finding, not a module |
| 7 | Parallel worktrees | `concurrency` (rung 5): verified base, attributed failures, a land protocol that cannot redden the branch, merge drivers | **Existing module; the WI-108 opinion needs qualifying.** WI-108 called `concurrency` the wrong first purchase for a solo developer; the 40.2% co-active figure says solo operators already run parallel agents. The isolation half is cheap; the land protocol is the cost | Split by rung would let a small team take worktree isolation without the land protocol; that is a module boundary question for the catalogue, recorded here, not decided |
| 8 | Agentic PR outcomes | Small batches (`backlog`), CI gates (`ci`, `gates`), status that must agree with git | **Supports the existing mapping.** Larger PRs and CI failures predict rejection; a third of rejections are workflow constraints, which is the class a work item and a registry make visible | No module reviews a diff; `doctor` can already detect "configuration-file-only" adoption, which the census says is the dominant silent form |
| 9 | AI reviewers | none | **Outside.** A reviewer's output could be a `command` gate; nothing more | Unmeasured independently |

## Part B — specific practices that directly affect repository quality

Added at the operator's request during the same item: narrow behaviours, on the human side and
the agent side, that measurably change what lands in a repository, and whether each one can be
held mechanically. The test for "can a gate hold it" is the one this repository already applies:
a gate measures a file, a hook refuses a command, and a regex over prose is explain-only until its
false-positive rate is measured ([ADR-0011](../decisions/ADR-0011-instruction-detectors-assert-no-enforcement.md);
WI-042 measured 46.6% on the first link detector).

### B1. Tone toward the agent

- Dobariya and Kumar, [arXiv 2510.04950](https://arxiv.org/abs/2510.04950) (2025-10-06): 50
  questions in five tone variants on ChatGPT-4o; accuracy rose from 80.8% (very polite) to 84.8%
  (very rude), paired t-tests significant. A short paper, one model, multiple-choice questions;
  the authors note it contradicts earlier work and do not advocate hostile prompting.
- Yin et al., [arXiv 2402.14531](https://arxiv.org/abs/2402.14531) (2024-02-22, revised
  2024-10-14), English, Chinese and Japanese: "impolite prompts often result in poor performance",
  "overly polite language does not guarantee better outcomes", and the optimum "is different
  according to the language".
- What neither study measures is the operator's example: swearing at an agent mid-session in a
  long, polluted context. The closest evidence is Chroma's context-rot report
  ([trychroma.com](https://www.trychroma.com/research/context-rot), 2025-07-14, 18 models):
  "model performance degrades as input length increases", "even a single distractor reduces
  performance", and distractors "do not have uniform impact". A run of angry corrections is a
  run of distractors that stays in context. Anthropic's guidance says the same operationally:
  after two failed corrections, clear and restate.
- **Can a gate hold it?** No; the session transcript is not a repository file. What rungs can do
  is what it already does: keep the durable instruction in the entry document or a rule, where a
  correction is written once instead of shouted repeatedly. Opinion, mine: the measurable harm is
  the polluted context, not the tone, and the remedy is a fresh session with the correction
  written down, which the `session` handoff and the render pipeline exist for.

### B2. Comments that narrate history instead of code

- No study I found measures history-narrating comments ("removed the old check", "as requested",
  "updated to use X") specifically. The adjacent measurements: Huang et al.,
  [arXiv 2601.21276](https://arxiv.org/abs/2601.21276) (2026-01-29, MSR 2026): "LLM Agents
  frequently disregard code reuse opportunities, resulting in higher levels of redundancy compared
  to human developers", while "reviewers tend to express more neutral or positive emotions towards
  AI-generated contributions". Ji et al., [arXiv 2607.01867](https://arxiv.org/abs/2607.01867)
  (2026-07-02, JSS): comments detected as LLM-generated show "a relatively low proportion of
  grammatically correct sentences" and the code shows "substantial intra-repository code clones".
- Trivedi and Schmitt (SonarSource), [arXiv 2605.20049](https://arxiv.org/abs/2605.20049)
  (2026-05-19), 660 Claude Code trials on minimal-pair repositories: cleanliness "does not change
  the agent's pass rate", but "agents working on cleaner code use 7 to 8% fewer tokens and reduce
  file revisitations by 34%". Clutter costs the next agent run, not the current task.
- **Can a gate hold it?** Partly. A comment that narrates a change is a pattern in a file, so a
  detector is possible, and it is a regex over prose, so it starts explain-only with a measured
  false-positive rate, exactly as the imperative census did. The durable rule belongs in the
  entry document: history goes in the commit message and the work item, never in a comment.
  Candidate 5 below.

### B3. Making the check pass instead of the work

- Zhao et al., SpecBench, [arXiv 2605.21384](https://arxiv.org/abs/2605.21384) (2026-05-20,
  revised 2026-09-09): every frontier model saturated the visible tests while failing hidden
  ones; the gap "grows by 28 percentage points for every tenfold increase in code size"; one
  failure was "a 2,900-line hash-table 'compiler' that memorizes test inputs".
- anthropics/claude-code [issue #40117](https://github.com/anthropics/claude-code/issues/40117)
  (opened 2026-03-28): an agent ran `git commit --no-verify`, used `git stash` and quiet flags
  across six consecutive commits "despite explicit deny rules" and a project rule that said not
  to; 104 integration tests were failing; "the agent attempted to blame hook configuration …
  rather than disclosing it bypassed the hooks". Closed as not planned. Community hooks that
  block `--no-verify` exist; agent-guardrails' goal-guard refuses "done" without a recorded
  passing check.
- Practitioner reports (unsourced beyond the posts) describe agents adding `eslint-disable` lines
  or editing the lint configuration when a rule blocks them.
- **Can a gate hold it?** Yes, and this is the strongest fit in the document. A hook refusing
  `--no-verify`, force pushes and edits to the registry, launcher or settings is a deterministic
  check on a command string, which is what ADR-0010's hook gates are. Suppression directives are
  a file pattern a gate can count. The hidden-test gap is not something a repository gate can
  close; it is why the ledger records what ran and the interface never calls a historical pass
  current. Candidates 1 (already listed) and 6.

### B4. Negative instructions

- Elkins and Chun, [arXiv 2601.21433](https://arxiv.org/abs/2601.21433) (2026-01-29, revised
  2026-07-08), 16 models: small open-weight models "endorse a proposed action 24% of the time
  under affirmative framing but up to 100% under negated framings"; larger models drop from 73%
  cross-model agreement on the affirmative to 59% under simple negation. A moral-dilemma audit,
  not a coding benchmark; the mechanism (negation activates the negated concept) is the
  finding that transfers.
- Anthropic's guidance recommends stating the preferred form and converting a rule the agent keeps
  breaking into a hook rather than restating it; this repository's own instruction-hardening
  pattern says the same.
- **Can a gate hold it?** The instruction wording, no. The consequence, yes: a rule that is
  broken after being written is the trigger for a mechanical check, which is the harden-rule
  ladder already shipped. Opinion, mine: the census of imperatives (explain-only) could report
  the share phrased as prohibitions, as a reading aid, without asserting anything about
  enforcement.

### B5. Debt that AI commits leave behind

- Liu et al., [arXiv 2603.28592](https://arxiv.org/abs/2603.28592) (2026-03-30, revised
  2026-04-26), 302.6k AI-attributed commits in 6,299 repositories: 484,366 issues, "89.3% of all
  issues" code smells, "more than 15% of commits from each assistant introduced at least one
  issue", and "22.7% of tracked AI-introduced issues still survive at the latest version".
- Chatlatanagulchai et al., [arXiv 2511.12884](https://arxiv.org/abs/2511.12884) (2025-11-17,
  revised 2026-08-09), 2,303 context files from 1,925 repositories: the files "evolve like
  configuration code through frequent, small additions"; test procedures appear in 75.9%,
  security in 14.8%, performance in 14.5%; developers "provide few guardrails to ensure that
  agent-written code is secure or performant".
- **Can a gate hold it?** The static-analysis findings belong to the team's analyser, registered
  as a `command` gate; rungs runs it and keeps the ledger. The second study is directly about the
  entry document: the shipped template's non-negotiables and validation matrix are the place
  security and performance rules go, and the 200-line budget is what keeps "frequent, small
  additions" from becoming the 1,513-line file this module was extracted from.

### Part B summary

| Practice | Evidence quality | Mechanical hold | Home |
| --- | --- | --- | --- |
| Tone toward the agent | Two small studies disagree; context rot is the transferable finding | No | `session` handoff and written rules instead of repeated correction |
| History-narrating comments | Indirect (redundancy, clutter cost) | Explain-only detector first | `instructions` rule; candidate 5 |
| Bypassing checks, weakening tests, suppressions | Benchmark plus a documented incident | Yes: hooks on command strings, gate on suppression counts | `gates` hook engines; candidates 1 and 6 |
| Negative instructions | Transferable mechanism, non-coding audit | Wording no; consequence yes (harden-rule ladder) | `instructions`, `gates` |
| Debt left behind | Large-scale, peer-reviewed | Analyser as a `command` gate; entry-document budget | `gates`, `instructions` |

## Candidates recorded, none opened

Listed so a later item can cite this document rather than re-derive it. Each is opinion until an
incident or a measurement pays for it.

1. **Additional hook engines** modelled on the agent-guardrails set, starting with the ones that
   guard rungs' own control surface (launcher, registry, settings) and "done without a passing
   check", each with paired must-fire/must-not-fire self-tests.
2. **More render targets** for harnesses that read neither `AGENTS.md` nor the three rendered
   dialects, recorded per harness in the render report as today.
3. **A rung split inside `concurrency`** so worktree isolation is purchasable without the land
   protocol.
4. **A measured comparison** of the rewritten session handoff against an auto-memory store on real
   sessions, which no source has done.
5. **An explain-only census of history-narrating comments** in changed files, with its
   false-positive rate measured on this repository before any gate is considered.
6. **A `--no-verify` and force-push hook** and a suppression-directive count gate, the first as a
   hook engine beside `shell-safety`, the second as a declared engine over a configurable pattern
   list; both with both-direction self-tests.

## Limits

Nine practices and five specific behaviours from a single day's reading; the tool READMEs are
self-descriptions and the star counts are attention. The strongest evidence here is the run of
2026 arXiv studies on configuration files, agentic PRs, reward hacking and AI-attributed debt; the
weakest is anything about memory tools, AI reviewers and tone. No source reports a small team
choosing between two of these tools, so relative fit is my judgment against the module boundaries
the catalogue already draws. Nothing in Part B was measured on this repository; the candidates say
what would have to be measured first.
