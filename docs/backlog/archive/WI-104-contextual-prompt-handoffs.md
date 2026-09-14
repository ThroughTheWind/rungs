---
id: WI-104
title: Copy contextual agent prompts from local interface evidence
type: feature
status: done
branch: feature/WI-104-contextual-prompt-handoffs
created: 2026-09-14
updated: 2026-09-14
related: [WI-100, WI-103, WI-105, WI-101, ADR-0011]
epic:
children: []
---

## Proposal (rationale)

The local inspector shows repository evidence but stops there: an operator who has found a failing
gate, an open finding or a proposed item still retypes the context into their coding agent by hand.
A "Copy prompt" action on each evidence view turns the captured evidence into a deterministic,
editable handoff for whatever agent the operator already runs, without making the browser an agent
or a workflow authority. The operator requested this on 2026-09-14 as the first of two interface
increments; the second is [WI-105](../items/WI-105-agent-setup-inspection.md).

## Decision

Accepted 2026-09-14 by the operator's explicit implementation request ("Proceed with both
increments"). Files remain authoritative, procedures remain in skills, and the browser remains a
local inspector: copying a prompt executes nothing and mutates no repository record.

## Plan

> The [local interface contract](../../design/local-interface.md) §Contextual prompts owns the
> behaviour; this item records the increment.

### Requirements

1. A consistent "Copy prompt" action on work items, gate results, findings and installation
   differences, and a prompt kind for skills that [WI-105](../items/WI-105-agent-setup-inspection.md)
   wires into its view. Work-item tasks follow recorded state: proposed → assess, accepted → plan,
   planned/in_progress → continue implementation, review/done → review completed work. Any other
   status offers no default; the operator selects the task explicitly.
2. Prompts are generated locally from deterministic templates in the browser client. No model call,
   network request or server mutation is involved. The complete prompt is shown in an editable text
   area before copying; copy reports success or failure and offers a manual fallback.
3. Every prompt carries the requested task, repository identity (name, root, Git branch/head/dirty
   state), capture time, source generation and tool/pin versions, canonical source paths, and an
   instruction to re-read current sources and the repository's own instruction documents.
4. Captured evidence is a labelled section separate from instructions. Errors, partial reads,
   truncation, stale or inconsistent snapshots and unknown values are preserved in words, never
   dropped. Substantial excerpts (item bodies, finding messages, command output) are explicit
   opt-in inclusions; the prompt never includes the snapshot wholesale, credentials or the
   launch address/token.
5. Repository skills are referenced by their discovered path and declared metadata. The prompt
   never invents a slash command or claims the receiving agent loads the skill. Proposed work is
   stated as not authorized for implementation.

Requirements 1–5 are **gated at delivery** by the prompt-module and inspection tests below.
Wording quality and operator usefulness are **review-only**.

### Impacts

- Browser client: a new prompt module, a prompt evidence surface with options, clipboard handling
  with fallback, and one static asset in the server allowlist. Styles extend the existing tokens.
- Inspection contract: a minimal `agent.skills` inventory (configured directory, path, declared
  frontmatter, read state, ownership) so prompts can cite discovered procedures. WI-105 extends
  the same section with instructions, rules and hooks.
- No engine, planner, launcher, ledger, HTTP action or repository schema changes. WI-101's
  proposed relationship/routing schemas are not implemented.

### Approach

Pure template functions take the record, the snapshot's identity and the operator's options and
return text; the client renders them into an editable text area with explicit inclusion toggles.
Skills are read with a frontmatter reader that accepts block scalars for `description` only,
leaving the work-item grammar unchanged. Ownership reuses the existing detection evidence
(`detection.ours`) rather than a second hash. Clipboard writes use the asynchronous API when
available and fall back to selecting the text for manual copy, reporting which happened.

### Acceptance criteria / tests

1. For each recognised status the work prompt names the matching task; an unrecognised status
   yields no default and the builder refuses until a task is selected.
2. Gate, finding and module prompts contain the record's canonical paths, declared metadata and
   recorded status/disposition; a stale, inconsistent or truncated capture is stated in the text.
3. Excerpts appear only when their inclusion option is set; the launch token, snapshot JSON and
   raw ledger are never present in any prompt.
4. Skill discovery honours the configured directory and harness default, parses folded descriptions,
   reports malformed frontmatter as unsupported with source retained, and labels rungs-managed,
   locally discovered and unknown ownership.
5. The clipboard path reports success or failure and never executes or mutates anything; the
   static asset is served with the existing security headers and the source containment tests
   still pass.
6. Existing tests and all repository gates pass unchanged; the documentation claim gate is
   reconciled if the source line count moved past its tolerance.

### Out of scope

Agent execution, model calls, prompt history or persistence, editing repository files from the
browser, inferred work dependencies, exception registers, provenance schemas, the Agent setup
view itself (WI-105), and any WI-101 register or routing schema. Nothing else is deferred.

## Execution

Branched 2026-09-14 from local main 03e2de1 after `git fetch --all --prune`; origin/main was
6c9277a, six documentation/design commits behind, with a clean tree.

- The prompt module is `src/ui/assets/prompts.js`, a pure ES module the client imports and the
  tests import directly. The browser build keeps it an external sibling so one served copy exists;
  the server allowlist gained `/prompts.js`.
- The skill inventory lives in `src/ui/agent.ts` and reads `SKILL.md` frontmatter through the
  shared reader with a new `blockScalars` option (folded and literal scalars). The work-item
  grammar and its contract are unchanged; the existing multiline-scalar test still passes.
- Deviation: the recorded `skills.dir` parameter and the harness rule the installer emits skills
  by can disagree, so the inventory reports both (`configuredDirectory`, `emissionDirectory`) and
  an issue when they differ, rather than choosing silently.
- Deviation: the gate prompt initially named `modules/<table>` as a repository source; tables live
  in the executing CLI's module set, so the prompt now states that and lists no invented path.
- Browser review found three defects before landing: clearing the task selector fell back to the
  recorded default (`null` versus `undefined` in the builder, now tested), the clipboard refusal
  message doubled its period, and the procedure selector overflowed the narrow evidence pane.
- The WI-105 proposal record was created on this branch because the contract and this item link
  to it; `gates-links-resolve` refuses a forward link to a file that does not exist.

## Review

Reviewed 2026-09-14 on the branch before merge.

1. `test/ui-prompts.test.js` drives every recognised status to its task and refuses an
   unrecognised status, a cleared choice and an unknown task name.
2. Gate, finding and module prompts are asserted for declaration fields, run context, generation
   difference, register section, disposition and reason, recorded/bundle versions, and the
   stale/inconsistent/unobserved/truncated sentences.
3. Body, findings, output, complete row and detection JSON appear only when their option is set;
   a token passed in the context never appears; the module source references no storage, network,
   location or document API.
4. The inspection test covers a configured `.agents/skills` directory with a Claude harness, a
   folded and a literal description, duplicate-key and nested-value frontmatter, a file without
   frontmatter, `kept`, `local`, `managed`-but-missing and `unknown` ownership.
5. The server test serves `/prompts.js` with the security headers, refuses a query string, allows
   a skill's own and supporting files as sources and refuses an unrelated `.claude/` file. In the
   real interface the clipboard API was refused by the browser pane; the fallback selected the
   text and reported "Not copied" with the reason, exactly as specified.
6. Full `npm test`: 191 tests, 188 passed, 3 existing platform skips, 0 failed (259 s).
   `node src/cli.ts check`: 32 passed. `docs-version-claims` agrees at 16,156 source lines against
   the README's ~15,300 (within its 10% tolerance; not retyped).

Rendered checks used this repository through `rungs ui`: Work → WI-104 → Copy prompt → Back →
Close returned focus to the originating row; Findings → F-056 prompt; Gates → Declarations →
`instructions-shell-backticks` prompt (declaration only, trigger and matcher present); Installation
→ `session` prompt (kept files listed, no upgrade assumed); Paper and Blueprint; 1280×800 attached
pane and 375×812 modal with no horizontal overflow. These are agent walkthroughs, not operator
studies; wording usefulness remains review-only.
