# Workflow extensions spike and proposal decisions

## Delivered

WI-101 was accepted by the operator on 2026-09-15 after the inspector's own prompt for it
("Continue implementation" on a `proposed` item) was answered with a status check and F-064 instead
of implementation. The spike then ran to close: two disposable harnesses under `spikes/WI-101/`
(declared work relationships with explicit session references; validation routing from one
declaration), seven positive/negative fixtures in `test/wi-101-pilots.test.js`, two operator
scenarios per pilot walked on this repository with counted steps, the register admission test for
the four remaining candidates, and the dated decision record
`docs/design/workflow-extensions-2026-09-15.md`. Proposals WI-106 and WI-107 were opened as
`proposed`; F-056 stays open.

## Not delivered

No module, consumer schema, gate, CLI command, default change, runtime dependency, release or
push. Neither proposal is accepted. No operator measurement beyond the author's own step counts.

## Decisions taken

- The session reference is a declared `active-items:` line, not frontmatter and never prose; the
  undeclared historical F-056 text is listed, not judged.
- A handoff with no matched runner gate is the default operation, never the first tier (harness
  defect found and fixed during the scenarios).
- Runner gates no route names are reported, because a declaration's gap is otherwise invisible.
- Provenance, assumptions and split registers are rejected with their existing homes named;
  exception review is deferred until a live exemption exists (zero measured).

## What turned out to be wrong

The first `handoffFor` treated an empty match as covered by any tier. The board sed for WI-105
earlier replaced every placeholder row; the same edit for WI-101 was scoped to the first row. The
prompt module's operator-chosen task is not flagged against the recorded status (F-064).
