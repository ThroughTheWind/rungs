# Session state

The live handoff. **Rewritten as work moves, not appended to.** Everything here is present tense;
history belongs in [`.ai/archive/`](archive/README.md).

Keep it short. This document is read at the start of every session, and a long one is skimmed.

## Current objective

No implementation is active. [WI-110](../docs/backlog/items/WI-110-evidence-driven-evolution.md)
and its children were **proposed** on 2026-12-28 from an [assessment](../docs/design/evidence-evolution-2026-12-27.md),
a [specification](../docs/design/evidence-layer.md) and a proposed
[ADR-0012](../docs/decisions/ADR-0012-run-context-and-derived-delivery-facts.md). The owner has accepted
none of them, and implementation waits for that. [WI-109](../docs/backlog/archive/WI-109-adjacent-practices.md)
closed on 2026-09-16 with a [second research document](../docs/research/adjacent-practices-2026-09-16.md):
nine adjacent practices (instruction-file standards, Ruler, Beads and Backlog.md, Spec Kit,
guardrail hooks, agent memory, parallel worktrees, agentic-PR studies, AI reviewers) and five
specific quality behaviours, each with a fit verdict; six candidates recorded, none opened. [WI-108](../docs/backlog/archive/WI-108-small-team-ai-pain-points.md)
closed on 2026-09-16 with a [research document](../docs/research/small-team-ai-pain-points-2026-09-16.md):
eight documented small-team pain points mapped to the module set with reduces / partly / no
verdicts; it argues for no new module and names the unmeasured question (do small teams keep the
rituals) that only WI-064's adoption can answer. The spike [WI-101](../docs/backlog/archive/WI-101-operator-workflow-extensions.md)
closed on 2026-09-15 with a [decision record](../docs/design/workflow-extensions-2026-09-15.md):
two disposable harnesses under `spikes/WI-101/`, two proposals opened and awaiting decision —
[WI-106](../docs/backlog/items/WI-106-declared-work-relationships.md) (declared relationships and
explicit session references, the F-056 contract) and
[WI-107](../docs/backlog/items/WI-107-validation-routing.md) (validation routing) — and four
candidates rejected or deferred with reasons. The local workbench offers contextual prompt
handoffs (WI-104) and an Agent setup view (WI-105) under the
[interface contract](../docs/design/local-interface.md). The release/adoption work in
[WI-064](../docs/backlog/items/WI-064-arena-lab-dogfood-bootstrap.md) remains independent: v0.5.0
is published, while the maintained Arena Lab pin still needs its own authorized item.

## In progress

The checkout is on `main`. `items/` holds WI-063, WI-064, WI-106, WI-107 and WI-110 to WI-122. F-056, F-064 and F-065 to F-070
are the open findings; the interface treats session prose as authored source, and WI-106 proposes the
explicit-reference contract that would let a gate close F-056. The local interface is unreleased; `changelog.d/WI-100.md`,
`WI-103.md`, `WI-104.md` and `WI-105.md` await the next separately authorized release. Nothing has
been pushed: local main is ahead of origin/main by the WI-102 to WI-105 commits, F-064 and WI-101.

## Resume from

Inspect this checkout with `npm run rungs -- ui .` (the desktop launch entry `rungs-ui` starts it on
port 4317 without opening a browser; the token is in its log). Review Work → evidence → Copy prompt,
Agent setup → Skills/Instructions/Rules/Hooks → source → Back, in both themes and at a narrow
width. Re-fetch and compare local/remote product changes before any new execution.
Current-work status comes from item files, not this handoff's prose.

## Up next

0. Wait for the owner's decision on WI-110, ADR-0012 and Phase 1 (WI-111 to WI-114).
1. Decide WI-106 and WI-107 from the WI-101 decision record, reading the WI-108 and WI-109
   research beside it (P4, P5 and P7 are the pain points they touch; Beads validates the demand
   for dependencies and diverges on "ready"). The six WI-109 candidates are cited, not opened. A proposal does not authorize
   implementation; keep F-056 open until WI-106 ships a checker and a consumer session is observed.
   Delete `spikes/WI-101/` once both are decided; the record and fixtures are the evidence.
2. With authorization: a dedicated Arena Lab item that runs `node .ai/rungs.mjs upgrade --to 0.5.0`
   on a branch of the maintained checkout, commits the result and records what `upgrade` changed —
   the first real adoption of a released version, as WI-064 criterion 3 requires.
3. Review the four pending interface fragments when a version cut is requested; do not infer
   publishing or pushing permission from implementation acceptance.
4. Inspect whether the parked `integ/feature/WI-091-index-placeholder-rows` branch is still wanted
   before cleanup. Recheck the workflow dependency notices recorded in the September 6 handoff
   when CI is next touched.

## Active constraints — do not reopen

- Hooks dispatch through the pinned launcher and never block on their own failure; the one-second
  `npm exec` cost per matching tool call is ADR-0010's recorded revisit trigger, not a defect to fix
  by bypassing the launcher.
- The imperative census is explain-only and asserts nothing about enforcement (ADR-0011); do not
  promote it to a gate or add an "unenforced" verdict.
- `eject` retains exactly `check` and `hook`; the retained list is `EJECTED_RETAINED` and every
  sentence about it derives from that list (WI-092).
- The install record is extended, never re-derived (F-017, F-061): `add` appends unrecorded modules
  and `upgrade` edits lines in place; neither re-hashes a file it did not write.
- An install journals before its first write and a retry of the same modules resumes it (WI-098);
  do not add rollback of shared-file merges — that was decided out of scope, not forgotten.
- `check [path] [tier]` is the grammar on both launcher surfaces; a lone positional that is not a
  directory is the tier (WI-094).
- Every test file imports assert from `test/assert.js`, and the test script keeps its heap cap; the
  `tests-guard-large-equality` gate refuses otherwise (WI-095, after three host crashes).
- Defects a verification item finds become new items; the verifier's scope stays verification
  (WI-090 → WI-091, WI-092).
- A gate that examines nothing is retired, not kept for its intent (WI-097); a CLI `design pull` is a
  separate proposal if a consumer ever needs one.
- A synthetic or disposable consumer run is never described as adoption (WI-064 decision).
- The local interface is a foreground view over repository files with explicitly planned check
  execution; no automatic apply, browser authoring or consumer service. Its accepted contract owns
  these boundaries, and it adds no retained `ui` command to eject (WI-100).
- The design prompt and critique propose presentation improvements; neither changes the interface
  contract or authorizes new workflow schemas. Treat prototype data as synthetic (WI-102).
- The operator-supplied workbench design is accepted and implemented under WI-103. The interface
  contract owns its Paper/Blueprint tokens and interaction boundaries. Keep assets local and preserve
  the producing detector's execution surface when presenting observations.
- Prompts are pure client templates over the record and displayed identity; the prompt module has
  no access to the token, snapshot, ledger or export, a cleared task never falls back to the
  recorded status, and copying executes nothing and mutates nothing (WI-104).
- Agent setup shows presence in the repository, never what a running agent loaded; ownership is
  what the record and detection say, rendering limitations are shown as found, and no procedure
  relationship, instruction precedence or enforcement is inferred from prose (WI-105).
- Work relationships and session references are declared or nothing: no edge from `related`,
  epic, branch or prose, no readiness score, custom statuses unsupported until declared; a matched
  validation route never claims sufficiency and the handoff is a cumulative tier or the default
  operation (WI-101). The harnesses under `spikes/` are disposable and ship nowhere.

## Working assumptions

- The interface may reduce source-navigation work. The recorded agent walkthroughs are not
  independent operator studies or measured task speedups; demand and ongoing upkeep remain
  unverified, and no successful clipboard write was observed in the desktop app's browser pane.
- Arena Lab's maintained checkout has not been re-inspected in this execution session. Its branch,
  worktree changes and pin must be checked again before any adoption work.

## Open questions

- None blocking local inspection. Operator feedback on the prompts and the Agent setup view, the
  WI-106/WI-107 decisions, F-064, a version cut and the Arena Lab adoption decision remain open.

## Archive

Latest closeout: [adjacent-practice research](archive/2026-09-16_session-11_adjacent-practice-research-and-proposal-decisions.md).

<!-- rungs:begin session-archive -->
<!-- Generated by `rungs render` from .ai/archive/. The link above is relative and assumes
     the archive sits beside this file, which is the default. A relative link between two
     parameterised paths cannot be computed without logic, and ADR-0003 has none — so moving
     one without the other is a divergence `rungs check` will report as a broken link. -->
<!-- rungs:end session-archive -->
