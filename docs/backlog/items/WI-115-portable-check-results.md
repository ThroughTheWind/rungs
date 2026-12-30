---
id: WI-115
title: Read gate ledgers kept from other checkouts
type: feature
status: review
branch: claude/project-thread-9pjtvx
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, F-068, WI-113, WI-114]
epic: WI-110
children: []
---

## Proposal (rationale)

The ledger dies with a cloud container or temporary worktree ([assessment §4.5](../../design/evidence-evolution-2026-12-27.md)). A file the owner chooses to
keep closes that gap with no service and no network access by Rungs.

## Decision

`accepted` — 2026-12-30, by the owner, in a smaller form: read ledgers, with no JSON document and no JSON
report.

## Plan

> Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 2 · complexity S · depends on: WI-113, WI-114.

**Autonomy.** An agent can complete it alone. Enabling it in any repository's CI is the owner's decision.

### Requirements

- EVO-206. EVO-106 and EVO-207 were left out by the decision above.

### Impacts

- `doctor`, and the `ci` module's workflow (commented example).
- Risk: a public repository's artifact exposes gate names and timings. The example says what it holds.

### Approach

- A fresh checkout's ledger holds exactly one run, so the ledger file is the format. Committing the ledger was rejected: it conflicts on every branch and puts machine history in the repository.

### Acceptance criteria / tests

- Round trip: a result written in one checkout and read in another adds exactly one run.
- Reading the same file twice adds it once; a conflicting copy is named and excluded.
- A damaged, oversized or newer-schema file is refused by name and nothing is executed.

### Out of scope

Uploading, fetching from a CI provider, signing results.

## Execution

Implemented 2026-12-30 in `src/evidence.ts`. `--from` takes a file or a folder and may repeat. A run is
one append, so its lines are its identity. Rows older than run ids cannot be recognised twice, so they
are left out and counted. The `ci` workflow carries a commented step that keeps the ledger.

## Review

- `test/evidence.test.js`: another checkout's two runs add two runs; the same file again, under another
  name and with Windows line endings, adds none; the local ledger is unchanged.
- A conflicting run is named and neither copy counts.
- Truncated, foreign, newer, empty and oversized files, and a missing path, exit 1 and are named.
- **Not verified:** the commented workflow step has not run in a real CI job. Its inputs were read in
  the [action's documentation](https://github.com/actions/upload-artifact/blob/v4/README.md).
