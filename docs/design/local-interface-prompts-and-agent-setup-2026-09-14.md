# Contextual prompts and Agent setup — 2026-09-14

Evidence for [WI-104](../backlog/archive/WI-104-contextual-prompt-handoffs.md) and
[WI-105](../backlog/archive/WI-105-agent-setup-inspection.md), the two increments added to the local
interface after the workbench design landed, under the [local interface contract](local-interface.md)
§Contextual prompts and §Agent setup.

## Source and scope

Fetched before starting: local main 03e2de1 carried WI-100 and WI-103; origin/main was 6c9277a, six
documentation and design commits behind, with a clean tree. WI-104 landed on local main at 9f127c5
and was archived at ab76c6b; WI-105 branched from there. Neither increment is an npm release.

**Contextual prompts.** Work items, gate results, findings and installation differences carry a
Copy prompt action; skills carry one from the Agent setup view. The text is built in the browser by
`src/ui/assets/prompts.js`, a pure module with no access to the token, the raw snapshot, the ledger
or the export, from the record, the displayed snapshot identity and the operator's options. The
work task follows the recorded status and refuses to guess for any other status. Excerpts are
opt-in and bounded; the launch address and token are never included. Copying writes the clipboard
and nothing else; a refusal is reported with its reason and the text is selected for manual copy.

**Agent setup.** A fifth view over `agent.skills`, `agent.instructions`, `agent.rules` and
`agent.hooks`, each an inventory with a read state, a scope sentence and issues. Rules use the same
reader and renderer as `rungs render`; hook emission uses the same renderer that writes the render
report; ownership comes from the existing detection evidence. Every tab states that presence in the
repository is not evidence that a running agent loaded anything.

## Verification

- `test/ui-prompts.test.js` (five tests) covers every recognised status, an unrecognised status, a
  cleared or unknown task, identity and freshness sentences, opt-in excerpts and their truncation
  markers, the fence length, the absent-skill filter, a token passed by a careless caller, gate run
  context and generation differences, finding section/disposition, module differences and the
  skill prompt with and without work context.
- `test/ui-inspection.test.js` gained two tests: the skill inventory (configured `.agents/skills`
  against a Claude harness, folded and literal descriptions, duplicate-key and nested frontmatter,
  a file without frontmatter, `kept`, `local`, `managed`-but-missing and `unknown` ownership) and
  the setup inventories (managed blocks and a missing end marker, the `@AGENTS.md` bridge, rule
  destinations current/stale/absent/degraded, an unsupported rule file, an unknown recorded
  harness, declared hooks with and without a harness event, managed and local settings entries,
  a non-array event, a settings file that is not an object, and settings that are not JSON).
- `test/ui-server.test.js` gained one test: `/prompts.js` is served with the security headers and
  refuses a query string; a skill's own and supporting files are sources; an unrelated `.claude/`
  file is refused.
- Focused UI suites after WI-105: 34 passed, 0 failed. Full `npm test` after WI-104: 191 tests,
  188 passed, 3 existing platform skips, 0 failed, 259 s. Full `npm test` after WI-105: 192 tests,
  189 passed, 3 existing platform skips, 0 failed, 261 s. `node src/cli.ts check`: 32 passed after
  each landing.
- Rendered checks used this repository through `rungs ui` in the desktop app's browser pane, driven
  by script where the pane could not draw. Work → WI-104 → Copy prompt → Back → Close returned focus
  to the originating row; Findings → F-056 → prompt; Gates → Declarations →
  `instructions-shell-backticks` → prompt (declaration only, trigger and matcher present);
  Installation → `session` → prompt (kept files listed, no upgrade assumed). Agent setup: Enter on a
  focused skill row opened it; its prompt offered a work-context selector and stated that no
  context was supplied until one was chosen; Escape returned focus to the row; Hooks showed the
  declared `instructions-shell-backticks` gate as not emitted for both recorded harnesses and the
  local `.claude/settings.json` entry with its script as a source; the script opened as source and
  Back returned to the entry; Rules showed both sources current under Claude and under the
  AGENTS.md degradation, including the `.claude/skills/SKILL.md/AGENTS.md` destination the renderer
  derives from the glob's common prefix — shown as it is, not corrected.
- Paper and Blueprint were both exercised; 1280×800 used the attached pane and 375×812 the modal.
  A first narrow pass found the procedure selector widening the pane; the options row now clips
  its selects, and the pane's scroll width equals its client width at 375px.
- The clipboard API was refused by the browser pane ("Write permission denied"); the fallback
  selected the text and reported "Not copied" with the reason, which is the specified behaviour.
  A successful copy was not observed in this environment.

## Cost and limits

The package measured 855.5 kB compressed after WI-104 and 870.9 kB after WI-105 (`npm pack
--dry-run`, 2026-09-14), against 818 KiB recorded for WI-103. `docs-version-claims` reconciles the
source inventory at 16,723 lines (2026-09-14); the README and roadmap were retyped from ~15,300 to
~16,700 because the claim gate's tolerance is 10% and the next increment would cross it.

These are agent walkthroughs on one repository, not operator studies, and they do not show that a
prompt copied here produces a better session in any agent. The prompt module discovers procedures
by path only; it cannot know which harness the operator runs or whether that harness loads the
skills directory, and it says so in every prompt. The Agent setup view reads Claude settings files
because the renderer knows only that harness's hook mechanism; Copilot and Cursor destinations are
computed for rules but no hook or settings surface exists for them. Ownership is what the install
record and detection evidence say: a shared entry document that carries managed blocks still reads
as `local` when the record lists no emitted file for it, and the managed block names beside it are
the evidence of rungs's involvement. No skill installation, editing, global inventory, agent
execution, exception register, provenance schema or inferred work dependency was added.
