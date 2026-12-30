---
id: ADR-0013
title: "Delivery facts are derived from git when asked for, and never stored"
status: proposed
date: 2026-12-28
---

# ADR-0013 — Delivery facts are derived from git when asked for, and never stored

- **Status:** proposed, awaiting the owner. It blocks only
  [WI-118](../backlog/items/WI-118-delivery-facts-from-git.md).
- **Date:** 2026-12-28
- Relates to [ADR-0005](ADR-0005-self-instrumentation.md) Tier C, which it does not change, and
  [ADR-0012](ADR-0012-ledger-records-run-context.md).

## Context

The owner asked for work duration and rework. ADR-0005 refuses a rework rate because it needs a
judgement about what counts. Git nevertheless holds facts that need none: when an item's status
changed, and which later commit of type `fix` cites an item already done. Only 13 of 101 item
histories here ever recorded `in_progress`, so any figure must say how much of the work it covers.

## Decision

1. **Everything about delivery is derived from git at the moment it is asked for, and is never
   written down.**
2. **A derived figure is printed with its coverage and named for what it counts.** "Two of 40 done
   items were later cited by a fix" is permitted. "Rework rate 5%" is not.

## Consequences

**Good**

- A locally available signal about what happens after work is called done, with no new store.

**Costs and risks**

- A citation by a fix is easy to misread as rework. The naming rule reduces that and does not
  prevent it.

## Alternatives considered

**Refuse derived delivery facts.** The strongest alternative: ADR-0005's caution applied in full. It
loses the only local signal about work after it is called done.

**Store transitions as they happen.** Rejected. Git already holds them, and a second copy goes stale.

## Revisit triggers

1. A derived count is quoted as a rework rate, in any surface or review → remove the figures.

## Admission check

Against [the rule](README.md): (1) constrains every later delivery report ✅ · (2) refusing was a real
alternative ✅ · (3) a published metric is hard to withdraw ✅ · (4) no specification owns the
boundary with Tier C ✅ · (5) it fixes what may be claimed, not how it is computed ✅.
