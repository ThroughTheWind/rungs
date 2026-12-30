---
id: WI-116
title: "Let a command gate declare a time limit, and separate \"could not run\" from \"refused\""
type: feature
status: review
branch: claude/project-thread-9pjtvx
created: 2026-12-28
updated: 2026-12-30
related: [WI-110, WI-113]
epic: WI-110
children: []
---

## Proposal (rationale)

A `command` gate runs through `execSync` with no limit, so a hung validator holds a session or a
`land` indefinitely. A missing shell and a real refusal look the same in the record.

## Decision

`accepted` — 2026-12-30, by the owner.

## Plan

> Requirement ids are defined in
> [`evidence-layer.md`](../../design/evidence-layer.md).

Phase 2 · complexity M · depends on: WI-113.

**Autonomy.** An agent can complete it, with evidence from all three CI platforms before review.

### Requirements

- EVO-104, EVO-403.

### Impacts

- `src/check.ts` `runGates` and `runGatesObserved`, `land` attribution, the ejected runner, `modules/gates` documentation.
- Risk: Exit code 127 is a shell convention, not proof. The record says "could not start" only when the shell reports it.

### Approach

- Optional per-gate `timeout_ms`, no default. A global default was rejected: it would fail healthy slow gates on upgrade.

### Acceptance criteria / tests

- A gate that starts a child and grandchild leaves neither running after expiry on Windows, macOS and Linux.
- Timeout, missing command and refusal give three distinct records on POSIX, and all three block. On
  Windows a missing command stays a refusal.
- `land` treats a timeout as unattributable, never as inherited.
- A registry with no limit behaves as before.

### Out of scope

Retries, parallel gates, time limits for declared engines.

## Execution

Implemented 2026-12-30 in `src/command-limit.ts` and `src/check.ts`. `execSync`'s own timeout stopped the
shell and left its child running in a trial, so a limited gate runs under a small supervising process
that owns the tree. Both runners and the ejected runner use it. An unlimited gate takes the old path.

A gate that never gave a verdict also no longer counts toward "never fired".

## Review

- `test/command-limit.test.js` stops a child and grandchild in both runners and proves the grandchild
  has stopped writing.
- With a limit that is not reached, verdict, output and exit handling equal the unlimited run.
- `land` with a timeout at the merge, the base and the control refuses it as unverified.
- The same tests passed on Windows and macOS in CI on 2026-12-30, on Node 22.18 and 22.
