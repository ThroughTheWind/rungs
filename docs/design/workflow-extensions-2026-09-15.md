# Operator workflow extensions — decision record, 2026-09-15

Evidence and dispositions for [WI-101](../backlog/archive/WI-101-operator-workflow-extensions.md),
accepted 2026-09-15. Six candidate extensions were assessed; two were prototyped as disposable
harnesses under [`spikes/WI-101/`](../../spikes/WI-101/) with fixtures in
[`test/wi-101-pilots.test.js`](../../test/wi-101-pilots.test.js). Every number below names its
date and the command that produced it. Where I judge, I say so in the first person.

## Baseline

Local main 02eb1ce on 2026-09-15 (branch `spike/WI-101-operator-workflow-extensions`); origin/main
6c9277a, not pushed. `node src/cli.ts check`: 32 gates pass. The findings register holds 64 rows
(`grep -c '^| F-0' docs/backlog/FINDINGS.md`), one of them open: F-056. The work corpus holds 105
records (`node spikes/WI-101/scenarios.mjs relationships .` → `undeclared: 105`): 101 `done`,
one `accepted`, two `proposed`, one `rejected` (`grep -h '^status:' docs/backlog/{archive,items}/*.md`
before this spike moved WI-101 to `in_progress`).

## Dispositions

| # | Candidate | Disposition | Home | Owner / trigger | Mechanical vs judgment |
| --- | --- | --- | --- | --- | --- |
| 1 | Declared work relationships and explicit session references | **go** — [WI-106](../backlog/items/WI-106-declared-work-relationships.md) proposed | `backlog` (optional `depends_on`) and `session` (optional `active-items:` line) | Item author at planning; session author at close. Trigger: a prerequisite changes status, or a session closes | Shape, resolution, cycles, self/duplicate edges and declared-versus-recorded contradictions are mechanical; whether work may proceed is judgment and stays out |
| 2 | Validation routing | **go** — [WI-107](../backlog/items/WI-107-validation-routing.md) proposed | `gates` (optional `[[route]]` declaration) with `instructions` rendering the matrix | Gate author when a gate or surface is added. Trigger: registry change, or an uncovered path in a change | Matching, target classification, cumulative-tier handoff, unrouted gates and missing ids are mechanical; sufficiency of validation is judgment and is never claimed |
| 3 | Artifact/evidence provenance | **reject** a new register; existing home holds it | Dated evidence documents under `docs/design/` plus derivation gates | Trigger to revisit: a generated artifact with no owning gate or document (record as a finding) | Hash correspondence is mechanical and already gated where it matters; "why this claim" is prose |
| 4 | Exception review | **defer** — derived index only, when there is something to index | An explain-only census of the four reasoned markers, if ever | Trigger: the first live exemption in a record, or a stale exemption found by hand | Presence and reason text are mechanical; whether the exemption still holds is judgment |
| 5 | Assumptions, risks and questions | **reject** a separate register | `.ai/session.md` §Working assumptions and §Open questions; item Impacts; ADR alternatives | Trigger: none; the session close rewrites both sections | The lifecycle is "rewritten at close"; a register would add a second copy with no resolver |
| 6 | Split implementation/design-gap registers | **reject** for now, with a trigger | `FINDINGS.md` with its `How to fix` column | Trigger: a measured misrouting between an implementation maintainer and a standard maintainer | One operator maintains both here; a split is ceremony until a second maintainer exists |

## Pilot A — declared work relationships

### Contract as tested

[`relationships.mjs`](../../spikes/WI-101/relationships.mjs) explains one tentative field,
`depends_on`, over the record shape the local inspector already produces, and one tentative
declared line in the session document, `active-items: WI-1, WI-2`. Status meaning is declared
(`completing: done`, `terminal: rejected`, `active: planned | in_progress | review`, `inactive:
proposed | accepted | deferred`); any other status is `unsupported`, never guessed from its name.

Edge states: `satisfied`, `unsatisfied`, `terminal`, `unsupported`, `unresolved`, `ambiguous`,
`invalid` (self edge, duplicate edge, cycle). A record without the field is *undeclared*, not
ready. `related`, `epic`, `branch` and prose declare nothing. The output carries a fixed sentence
that a satisfied edge does not mean the work may proceed. Session references: only an
`active-items:` line is a reference; each declared id is `consistent`, `inconsistent` (declared
active, recorded not started), `contradiction` (declared active, recorded completing or terminal),
`unsupported`, `unresolved` or `ambiguous`. Prose mentions are listed and never compared.

### Fixtures (all pass, `node --test test/wi-101-pilots.test.js`, 2026-09-15)

Absent metadata; missing ids; duplicate and self edges; a three-record cycle in which a
`done` target still reads `invalid`; a duplicate id resolving as `ambiguous` with both paths; an
archived target resolving by path; a custom status as `unsupported` until its class is declared;
`related`/`epic`/`branch` ignored; the real inspector record shape through `inspectSnapshot`.

### F-056 reproduced through an explicit reference

The historical session at 69b6059 names WI-016 in prose while its archived record is `done`.
Run 2026-09-15:

- `git show 69b6059:.ai/session.md | node spikes/WI-101/scenarios.mjs session . -` →
  `declared: false`, `contradictions: []`, `mentioned: [WI-009, WI-010, WI-011, WI-015, WI-016]`.
  The harness cannot catch F-056 **as it was written**, because nothing was declared; it lists
  the mentions and says so.
- The same text with `active-items: WI-016, WI-017` appended → `contradictions: [WI-016, WI-017]`,
  each with the archived path and the reason "declared active while recorded 'done' (completing)".

That boundary is the design: a session that never declares gets no check and no false alarm.
F-056 stays open; a shipped checker and observed consumer behaviour are WI-106's job.

### Operator scenarios (my counts, this repository, 2026-09-15)

| Scenario | Before | After | What the harness could not do |
| --- | --- | --- | --- |
| A1 — "does the current handoff name finished work?" | Open `.ai/session.md`; it mentions 15 ids; each needs a lookup in `items/` or `archive/` to read its status: 16 file opens or commands | One command: `declared: false`, 15 mentions listed, nothing compared | Answer the question. The current handoff has no `active-items:` line; adoption costs one line per session close, after which the same command answers it |
| A2 — F-056 at 69b6059 | `git show`, find the archived item by id, read its status: 3 commands | One command with the declared line: 2 contradictions with paths | Catch the original, undeclared form (see above) |

Maintenance loop as walked: declare at planning or close → the harness reports `unresolved` when
an id is mistyped, `terminal` when a prerequisite is rejected, `contradiction` when a closed
session line outlives the record → the author edits the record. Failure observed while walking it:
none in the harness; the cost is that 105 existing records declare nothing, so a rollout starts
from an empty explanation and earns value only as authors add ids.

## Pilot B — validation routing

### Contract as tested

[`routing.mjs`](../../spikes/WI-101/routing.mjs) reads one declaration of `[[route]] paths = […]
gates = […]` tables and the real registry through the CLI's own `loadRegistry`. It classifies each
named id as `runner`, `hook`, `explain` or `missing`, routes changed paths (supplied, or a read-only
`git diff --name-status -M` plus untracked files) to gates, reports overlapping routes, uncovered
paths and runner gates no route names, and derives one handoff through the CLI's own cumulative
tier rule (`tierSelects`, ADR-0008): the smallest declared tier that selects every matched runner
gate, with the additional gates that tier includes listed beside the matched ones. No matched
gate means the default operation, not the first tier. Renames route on both names; deletions and
untracked files are routed and labelled. The same declaration renders the instruction-matrix
rows the shipped `AGENTS.md` template leaves to be filled by hand.

### Fixtures (all pass, 2026-09-15)

Matched, unmatched, overlapping, renamed, deleted and untracked paths; a missing id, a hook and
an explain-only detector as not runnable with reasons; a declared gate with no command field; a
tier the runner does not declare; matrix and explanation derived from one declaration, and one
edit changing both; malformed declarations refused; Git changes read without writing.

### Operator scenarios (my counts, this repository, 2026-09-15)

The declaration [`fixtures/ai-cli-routes.toml`](../../spikes/WI-101/fixtures/ai-cli-routes.toml)
names 9 surfaces and 36 gate references for this repository's 34 registered gates, written in
about twenty minutes; one reference is a deliberately wrong id.

| Scenario | Before | After | What the harness could not do |
| --- | --- | --- | --- |
| B1 — "which gates guard the changes on this branch?" (`--git main`, 8 changes) | `git status`, then `.ai/gates.toml` (452 lines, 34 gates) and each gate's table for its scan globs; in practice operators run all 32 runner gates instead (about 10 s here) | One command: 3 paths matched, 5 uncovered (the new `spikes/` tree), handoff `check fast` naming 8 matched gates and disclosing 24 additional gates the tier runs | Run anything narrower: every gate here is tiered `fast`, so the cumulative handoff is the whole registry. The value on this repository is the explanation and the uncovered list, not a shorter run |
| B2 — three supplied paths (an item, a skill, `README.md`) | Same reading as B1 | One command: 2 matched (backlog and skills gates), `README.md` uncovered, `gates-self-tests-pass` reported missing | — |
| Matrix | The template row `*(fill in per surface)*`, never filled in this repository | `node spikes/WI-101/scenarios.mjs matrix …` renders 9 rows plus the `anything` row, marking the hook and the census as "not run by check" | — |

Maintenance loop as walked: a gate is added → it appears in `unroutedGates` until a route names it;
a gate is retired → its id reads `missing` in the matrix and the explanation until removed; a new
directory appears → its paths are `uncovered`. Failure observed while walking it: the harness
handed off `check fast` for a change that matched nothing, because an empty set is covered by any
tier. Fixed in the harness before this record; the fixture now asserts the default operation.

## Admission test for the four new-register candidates

Each needs two real repository records that no existing home holds adequately, plus a distinct
question, resolver, costs, trigger, closure and mechanical checks.

- **Artifact/evidence provenance.** Real records: the WI-103 evidence document records the design
  CSS SHA-256; `site/src/generated/claims.json` is derived and gated by `site-claims-current`;
  `site-transcripts-real` verifies every displayed console line against captured output;
  `docs-version-claims` holds three prose numbers to the tree. Each already has an owner (the
  gate or the dated document), a trigger (the gate runs) and a closure (the gate goes red). A
  register would copy references the gates already resolve. **Rejected** with that reason.
- **Exception review.** Real records: none. `grep -rn` for `branch-merged-ok:`, `owner-ok:`,
  `changelog-ok:` and `no-neighbours-ok:` across `docs`, `.ai`, `changelog.d` and the module tables
  found 18 occurrences on 2026-09-15, all prose describing the mechanism (three archived items, the
  work-items rule, the tables' own `exempt_marker` lines); zero live exemptions. The admission test
  cannot be passed with fixture examples. **Deferred**; if exemptions appear, an explain-only census
  of markers with their reason text is the derived view, and owner/revisit metadata waits for a
  demonstrated stale exemption.
- **Assumptions, risks and questions.** Real records: `.ai/session.md` §Working assumptions (two
  entries) and §Open questions (one), rewritten at every close; WI-101's own Impacts; every ADR's
  alternatives. The lifecycle exists and its resolver is the session close. A register would add a
  second copy with no resolver of its own. **Rejected**.
- **Split registers.** Real records: F-064 (an implementation defect) and F-056 (a contract gap)
  sit in the same table with the same columns and were routed by their `How to fix` text without
  confusion. No misrouting has been measured, and one operator maintains implementation and
  standard alike. **Rejected for now**, trigger recorded in the table.

## What this spike did not do

It shipped nothing: no module, no consumer schema, no gate, no CLI command, no default change, no
runtime dependency. `package.json` `files` excludes `spikes/`. The harnesses are disposable and may
be deleted once WI-106 and WI-107 are decided; this record and the fixtures are the evidence. The
scenario counts are my own on one repository and say nothing about operator speed elsewhere; the
declaration for this repository was written by the same person who wrote the gates, which is the
easy case. WI-106 and WI-107 are proposals; neither is accepted by this record.
