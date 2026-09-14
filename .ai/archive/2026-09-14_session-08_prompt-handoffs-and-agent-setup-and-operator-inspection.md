# Prompt handoffs and agent setup inspection

## Delivered

WI-104 added Copy prompt to work items, gate results, findings and installation differences: a
deterministic, editable handoff generated in the browser from captured evidence, with opt-in
excerpts, clipboard feedback and a manual fallback, plus an `agent.skills` inventory so prompts cite
repository procedures by path. Merged to local main at 9f127c5 and archived at ab76c6b.

WI-105 added the Agent setup view: skills, entry instruction documents, path-scoped rules with their
rendered destinations, and lifecycle hooks from the registry and the Claude settings files, each with
ownership, read state and inert source navigation; skill evidence offers the skill prompt. Both
increments are specified in the interface contract's Contextual prompts and Agent setup sections and
verified in the dated evidence document.

## Not delivered

No release, publication, push, skill installation or editing, global machine inventory, agent
execution, exception register, provenance schema or inferred work dependency. WI-101 remains a
proposal; its schemas were not implemented. A successful clipboard write was not observed in the
desktop app's browser pane, which refused the API; the fallback path was.

## Decisions taken

- Prompts are pure client templates over the record and displayed identity; the module has no
  access to the token, snapshot, ledger or export, and a cleared task choice never falls back to
  the recorded status.
- Skill discovery reports both the recorded `skills.dir` and the harness emission directory when
  they differ, instead of choosing one.
- Rule destinations are computed by the shared renderer and compared to disk; rendering limitations
  (the `.claude/skills/SKILL.md/AGENTS.md` destination) are shown as found, not corrected.
- Ownership stays what the install record and detection evidence say; managed block names are
  shown as evidence beside a `local` entry document rather than an inferred label.

## What turned out to be wrong

Clearing the prompt task selector silently used the recorded default (`null` versus `undefined`
in the builder); the gate prompt named a repository path for a bundled table; the procedure
selector widened the narrow pane. All three were corrected before WI-104 landed. The README and
roadmap source-size claims were retyped from ~15,300 to ~16,700 lines while still inside the claim
gate's tolerance, because the next increment would have crossed it.
