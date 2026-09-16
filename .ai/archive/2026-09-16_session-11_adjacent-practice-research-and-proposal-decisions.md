# Adjacent-practice research and proposal decisions

## Delivered

WI-109, requested and accepted 2026-09-16 and widened by the operator mid-item: a research document
on nine adjacent practices (AGENTS.md and Agent Skills, Ruler, Beads and Backlog.md, Spec Kit and
Kiro, guardrail hooks, agent memory, parallel worktrees, agentic-PR studies, AI reviewers) with
primary evidence and a fit table, plus Part B on five specific behaviours that directly affect
repository quality (tone toward agents, history-narrating comments, check bypassing and weakened
tests, negative instructions, debt left behind), each with a mechanical-hold verdict and a home.
Six candidates are recorded for citation; none is opened.

## Not delivered

No module, gate, profile, catalogue change, tool trial, benchmark, or acceptance of WI-106/WI-107.
Unsourced figures (rework reduction, reviewer accuracy) were excluded by name.

## Decisions taken

- The operator's widening was recorded as Part B of the same item rather than a new item, because
  it sits inside the item's question and changes no other scope.
- Tone toward agents is not a repository fact; the transferable finding is context rot, and the
  remedy rungs offers is the written rule and the fresh session, not a gate.
- History-narrating comments get an explain-only census first (ADR-0011, WI-042's 46.6%), never a
  gate without a measured false-positive rate.
- Check bypassing is the strongest mechanical fit: hooks on command strings, gates on suppression
  counts, with both-direction self-tests.

## What turned out to be wrong

The WI-108 opinion that `concurrency` is the wrong first purchase for a solo developer is
qualified: 40.2% of repositories with agent PRs show co-active agent pairs, so the isolation half
is wanted early; the land protocol is the cost. Recorded as a rung-split candidate.
