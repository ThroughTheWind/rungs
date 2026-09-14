---
id: WI-105
title: Inspect repository agent setup — skills, instructions, scoped rules and hooks
type: feature
status: review
branch: feature/WI-105-agent-setup-inspection
created: 2026-09-14
updated: 2026-09-14
related: [WI-100, WI-103, WI-104, ADR-0001, ADR-0010, ADR-0011]
epic:
children: []
---

## Proposal (rationale)

The local inspector shows work, gates, installation and diagnostics, but not the part of the
repository the operator's coding agent actually reads: skills, entry instruction documents, the
path-scoped rules and their rendered copies, and lifecycle hooks. Today that setup is spread over
`.claude/`, `.ai/rules/`, the render report, the gate registry and harness settings, and the only
way to see what is present is to open each file. One coherent, inert inspection view over the
existing installation, detection, manifest and rendering data lets the operator answer "what does
my agent have in this repository" without inferring anything the files do not say. Requested by
the operator on 2026-09-14 as the second of two interface increments; the first is
[WI-104](../archive/WI-104-contextual-prompt-handoffs.md).

## Decision

Accepted 2026-09-14 by the operator's explicit implementation request ("Proceed with both
increments"). Planning follows on this item's own branch after WI-104 lands; acceptance authorizes
inspection only, never skill installation, editing, global machine inventory or agent execution.

## Plan

> The [local interface contract](../../design/local-interface.md) §Agent setup owns the behaviour;
> this item records the increment.

### Requirements

1. A fifth navigation view, **Agent setup**, with four tabs: Skills, Instructions, Rules and Hooks.
   Every tab states that presence in the repository does not mean the operator's running agent
   loaded the material.
2. Skills: name, description, source path, configured versus other standard directory, declared
   extension fields with the bundled module that opts into them, ownership and file state, links,
   supporting files and neighbours literally named in the description. Evidence offers the skill
   prompt from WI-104 with operator-supplied or explicitly selected work context.
3. Instructions: each canonical entry document present or absent, its line count, its managed
   blocks, ownership, and whether `CLAUDE.md` carries the `@AGENTS.md` include line the
   `instructions` module emits. No precedence between documents is inferred.
4. Rules: each `.ai/rules/*.md` source with declared description, paths and enforcement; per
   recorded harness the rendered destination, whether it exists and matches a fresh render, or the
   recorded degradation. Files without a supported frontmatter block are listed as unsupported.
   Enforcement is shown as declared, never verified.
5. Hooks: declared hook gates with trigger, matcher, engine, table, module and derived command,
   per-harness emission state from the shared hook renderer, and every entry in the Claude settings
   file with event, matcher, command, ownership and any repository files the command names. A
   malformed settings file is an explicit error with its source retained.
6. All four inventories reuse the existing installation record, detection evidence, module
   manifests, registry and rendering code; no second hash, parser or inference is introduced.
   Sources reached this way join the allowed source set; nothing else becomes readable.

Requirements 1–6 are **gated at delivery** by the inspection and server tests below. Layout and
wording quality are **review-only**.

### Impacts

- Inspection contract: the `agent` section grows `instructions`, `rules` and `hooks` beside the
  WI-104 `skills` inventory; the snapshot schema version is unchanged because the addition is
  purely additive.
- Browser client: a new view, palette entries, prompt wiring for skills, styles within the existing
  tokens. No new HTTP operation, engine, planner, launcher or repository schema.
- Rendering code exports its rule and hook helpers for read-only reuse; their behaviour does not
  change.

### Approach

Read rules with the same reader `rungs render` uses and compute each harness destination with
the same renderer, comparing rendered content to the file on disk after newline normalisation.
Read hooks from the registry and the shared hook render entries, then list the settings file's own
entries and classify each by whether its command is a declared gate's launcher command. Read the
entry documents directly, counting managed block markers. Present everything as declarations and
observations with the shared badge vocabulary; never a score, never a verdict.

### Acceptance criteria / tests

1. A fixture with a configured skills directory, a folded description, malformed frontmatter and a
   managed-but-missing skill renders the Skills inventory with the right ownership vocabulary.
2. A rule with paths renders its Claude and AGENTS.md destinations, reports a missing target,
   a matching target and a stale target distinctly, and a rule file without frontmatter is listed
   as unsupported rather than dropped.
3. A registry hook plus a local settings entry render as `managed` and `local`; an invalid
   settings file yields an error state with its path; a command naming a repository script makes
   that script an allowed source and an unrelated `.claude/` file stays refused.
4. Entry documents report present/absent, line counts, managed blocks and the bridge include line
   without inferring precedence.
5. The view works at desktop and narrow widths in both themes with keyboard navigation and Back;
   skill evidence produces the WI-104 skill prompt; existing tests and all gates pass.

### Out of scope

Skill installation, editing or removal; editing rules, hooks or settings from the browser; a
global machine inventory of skills or agents; agent execution or dispatch; inferred procedure
relationships, instruction precedence or enforcement verification; WI-101's register and routing
schemas; exception registers and provenance schemas. Nothing else is deferred.

## Execution

Branched 2026-09-14 from local main ab76c6b (WI-104 landed and archived).

- The three new inventories live beside the WI-104 skill inventory in `src/ui/agent.ts` and reuse
  `readRules`/`renderRule` from the renderer, `hookRenderEntries`/`hookCommandFor`/`HOOK_EVENTS`
  from the hook pipeline and `HOOK_EVALUATORS` from the hook engine. No renderer behaviour changed.
- Rule renderings compare the on-disk target with a fresh render after newline normalisation, which
  is stricter than the `render-freshness` gate's presence check. That gate is unchanged; the view
  shows `current`/`stale` as its own comparison.
- Deviation: the settings inventory also reads `.claude/settings.local.json`, because a personal
  override file is part of what the harness loads; it is labelled by path and usually absent.
- Deviation: entry-document ownership follows the install record's emitted-file evidence, which in
  this repository lists no entry for `AGENTS.md` although it carries managed blocks. The view shows
  the block names as evidence beside the `local` badge rather than inventing a `managed` label.
- Rendering limitation shown as found: the `agents-md` destination of `skill-authoring.md` is
  `.claude/skills/SKILL.md/AGENTS.md`, derived by the renderer from the glob's common prefix. It is
  displayed as it is and reported current; correcting the renderer is not this item's scope.
- The WI-104 archive move repointed this item's links; the plan, contract section and evidence
  document were written before the code, in that order.

## Review

Reviewed 2026-09-14 on the branch before merge.

1. The WI-104 skill-inventory test covers the configured directory, folded and literal
   descriptions, malformed frontmatter and every ownership label; the Skills tab renders it, with
   Enter on a focused row opening the skill and Escape returning focus to the row.
2. The setup-inventory test renders a Claude target as `current`, an AGENTS.md target as `stale`, a
   missing target as `absent`, an unscoped rule as `degraded` under AGENTS.md, and lists a file
   without frontmatter as `unsupported` with no destinations.
3. The same test renders a declared hook as `managed` and a local script hook as `local` with its
   script among the sources, reports a non-array event and a non-object settings file as explicit
   states, and turns a settings file that is not JSON into an `error` state whose reason also
   appears in the declared hook's emission row. The WI-104 server test still refuses an unrelated
   `.claude/` file.
4. Entry documents report present/absent, line counts, managed blocks, a missing end marker and the
   `@AGENTS.md` bridge; no precedence is stated anywhere in the view.
5. Rendered in Paper and Blueprint at 1280×800 (attached pane) and 375×812 (modal, no horizontal
   page overflow); the skill prompt offered a work-context selector and named the selected item;
   the palette lists skills. Focused UI suites: 34 passed. Full `npm test`: 192 tests, 189 passed,
   3 existing platform skips, 0 failed. `node src/cli.ts check`: 32 passed. Details are in the
   [evidence document](../../design/local-interface-prompts-and-agent-setup-2026-09-14.md).
