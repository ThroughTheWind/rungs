# Small-team pain-point research and module fit

## Delivered

WI-108, requested and accepted 2026-09-16: web research on what developers working alone or in
small teams report going wrong with AI-assisted development, consolidated into eight pain points
and mapped against the module set with reduces / partly / no verdicts and the cost of each, in
`docs/research/small-team-ai-pain-points-2026-09-16.md`. Sources are the 2025 Stack Overflow,
JetBrains and DORA surveys, METR's trial and its 2026 update, Faros AI telemetry, GitHub Octoverse,
GitClear's 2025 and 2026 measurements, Qodo's survey, two 2026 arXiv papers, one practitioner post
and Anthropic's Claude Code guidance, each dated and each vendor named as a vendor.

## Not delivered

No module, profile, catalogue change, gate, item acceptance, interview or survey of our own. The
"vibe coding rescue" statistics from 2026 marketing posts were excluded for lack of a method.

## Decisions taken

- Maintainability decay (duplication, refactoring collapse) is outside repository infrastructure;
  the document says "no" for it rather than stretching `audit`.
- No new module is argued for; the gaps are a code-quality analyser and the unmeasured question of
  whether small teams keep the rituals, which WI-064's adoption is the only way to answer.

## What turned out to be wrong

The first draft cited the failure modes as synthesis §3; they are §4, and the profiles citation
pointed at the product brief rather than the module catalogue. Both corrected before landing.
