---
id: ADR-0012
title: "The ledger records the context of each run"
status: accepted
date: 2026-12-28
---

# ADR-0012 — The ledger records the context of each run

- **Status:** accepted by the owner, 2026-12-28, with the first milestone of
  [WI-110](../backlog/items/WI-110-evidence-driven-evolution.md)
- **Date:** 2026-12-28
- Extends [ADR-0005](ADR-0005-self-instrumentation.md) Tier A. Every Tier C refusal stands.
  Facts about delivery are a separate, undecided question:
  [ADR-0013](ADR-0013-delivery-facts-derived-from-git.md).

## Context

ADR-0005 limits the ledger to what the runner observes, and says "that is the whole schema". Its
first revisit trigger allows an extension when a question the schema cannot answer is asked twice by
different people, one field at a time. **That trigger had not been met**: one owner asked. This
record is a deliberate exception, decided on its merits, and does not claim the trigger.

Three questions could not be answered from 16,088 rows on 2026-12-27
([assessment §4](../design/evidence-evolution-2026-12-27.md)): which revision a result was about,
whether a slow run had been asked for every tier, and whether it came from CI, the command line or
the local interface. All three answers are facts the runner has in hand and discards, which is
ADR-0005's own argument for recording durations.

## Decision

1. **Tier A gains one row per run**, holding an allow-list of facts about the run: revision, whether
   the tree differed from it, requested tier, gate count, tool version, platform and surface. The
   exact list is EVO-101, and what it may never contain is EVO-102, in
   [`evidence-layer.md`](../design/evidence-layer.md). A test compares the exact keys.
2. **The revision is the join key.** Work items, sessions, branches and people are not copied into the
   ledger.
3. **Tier C is unchanged.** Rework rate, session outcomes, instruction attribution, transmission,
   aggregation of users' data and any composite score remain refused.

## Consequences

**Good**

- A result can be tied to a tree, so runs before and after a control changed can be compared.
- No personal or session data enters the ledger. Deleting it loses run history only.

**Costs and risks**

- The schema must stay readable by older versions. Version 0.5.0 sums `ms` by `tier`, so the row
  carries a `tier` value that names no tier, and the requested tier has its own field.
- This is a second widening of a deliberately narrow record. The next request will cite it as
  precedent.

## Alternatives considered

**Record nothing more.** The honest reading of the unmet trigger. It keeps the ledger unable to tie a
result to a tree, so a control change could never be evaluated.

**Repeat the context on every gate row.** Rejected. It multiplies the size by the number of gates and
lets rows of one run disagree.

**Record work item, session and agent ids.** Rejected. It copies facts git already holds, goes stale
when an item is renumbered, and brings session identity into a file that has none.

**Adopt an OpenTelemetry schema.** Rejected for now. The generative AI conventions were still at
Development status in September 2026, and they describe the harness, not the gates.

## Revisit triggers

1. Nobody opens the report across two releases → stop extending it, and apply ADR-0005's second
   trigger.
2. A field outside the allow-list is requested by a second person → decide that field alone.

## Admission check

Against [the rule](README.md): (1) constrains what every later report may store ✅ · (2) four real
alternatives ✅ · (3) data written to consumers' disks cannot be recalled ✅ · (4) it changes
ADR-0005's schema, which no specification may do ✅ · (5) it fixes what is stored, not how ✅.
