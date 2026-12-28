---
id: ADR-0012
title: "The ledger records run context, and delivery facts are derived from git and never stored"
status: proposed
date: 2026-12-28
---

# ADR-0012 — The ledger records run context, and delivery facts are derived from git and never stored

- **Status:** proposed, awaiting the owner
- **Date:** 2026-12-28
- **Phase:** post-7, from [WI-110](../backlog/items/WI-110-evidence-driven-evolution.md)
- Extends [ADR-0005](ADR-0005-self-instrumentation.md) Tier A. Every Tier C refusal stands.

## Context

ADR-0005 limits the ledger to what the runner observes, and says "that is the whole schema". Its
first revisit trigger allows an extension when a question the schema cannot answer is asked twice by
different people, one field at a time. **That trigger has not been met**: one owner asked. This
record therefore needs a decision on its merits, and cannot claim the trigger.

Three questions could not be answered from 16,088 rows on 2026-12-27
([assessment §4](../design/evidence-evolution-2026-12-27.md)): which revision a result was about,
whether a slow run had been asked for every tier, and whether a failure came from CI, a person's
checkout or `land`. All three answers are facts the runner has in hand and discards, which is
ADR-0005's own argument for recording durations.

The same assignment asked for work duration and rework. ADR-0005 refuses rework rate because it
needs a judgement about what counts. Git nevertheless holds facts that need none: when an item's
status changed, and which later commit of type `fix` cites an item already done. Only 13 of 101 item
histories here ever recorded `in_progress`, so any figure must say how much of the work it covers.

## Decision

1. **Tier A gains one row per run**, holding an allow-list of facts about the run: revision, whether
   the tree differed from it, requested tier, gate count, tool version, platform and surface. The
   exact list is EVO-101 and what it may never contain is EVO-102 in
   [`evidence-layer.md`](../design/evidence-layer.md).
2. **Everything about delivery is derived from git at the moment it is asked for, and is never
   written down.** The revision is the join key. Work items, sessions and dates are not copied into
   the ledger.
3. **A derived figure is printed with its coverage and named for what it counts.** "Two of 40 done
   items were later cited by a fix" is permitted. "Rework rate 5%" is not.
4. **Tier C is unchanged.** Rework rate, session outcomes, instruction attribution, transmission,
   aggregation of users' data and any composite score remain refused.

## Consequences

**Good**

- A result can be tied to a tree, so runs before and after a control changed can be compared.
- No personal or session data enters a new store. Deleting the ledger loses run history only.

**Costs and risks**

- A citation by a fix is easy to misread as rework. The naming rule reduces that and does not
  prevent it.
- The schema must stay readable by older versions.
- This is the second widening of a deliberately narrow record. The next request will cite it as
  precedent.

## Alternatives considered

**Record nothing more.** The honest reading of the unmet trigger. It keeps the ledger unable to tie a
result to a tree, so a control change could never be evaluated.

**Record run context only, and refuse derived delivery facts.** The strongest alternative, and enough
for Phase 1. It loses the only locally available signal about what happens after work is called done.
The owner can accept point 1 and reject points 2 and 3 without affecting Phase 1.

**Record work item, session and agent ids in each row.** Rejected. It copies facts git already holds,
goes stale when an item is renumbered, and brings session identity into a file that has none.

**Adopt an OpenTelemetry schema.** Rejected for now. The generative AI conventions were still at
Development status in September 2026, and it would describe the harness, not the gates.

## Revisit triggers

1. A derived count is quoted as a rework rate, in any surface or review → remove point 3's figures.
2. Nobody opens the report across two releases → stop extending it, and apply ADR-0005's second
   trigger.
3. A field outside the allow-list is requested by a second person → decide that field alone.

## Admission check

Against [the rule](README.md): (1) constrains what every later report may store ✅ · (2) three real
alternatives, one of them close ✅ · (3) data written to consumers' disks cannot be recalled ✅ ·
(4) it changes ADR-0005's schema, which no specification may do ✅ · (5) it fixes what is stored and
what is derived, not how ✅.
