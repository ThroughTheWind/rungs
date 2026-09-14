---
id: WI-102
title: Prepare the local app design prompt and improvement review
type: docs
status: done
branch: docs/WI-102-local-interface-design-brief
created: 2026-09-14
updated: 2026-09-14
related: [WI-100, WI-101]
epic:
children: []
---

## Proposal (rationale)

The operator requests a prompt for Claude to design the implemented local app, together with
identified improvements. The handoff needs to preserve the inspector's actual operations and
authority while giving a designer enough context without requiring access to this checkout.

## Decision

Accepted 2026-09-14 through the operator's request to create the prompt and identify improvements.
Acceptance covers the written brief and review, not generation in an external service, product
implementation, workflow schemas or release. The current interface contract remains authoritative.

## Plan

### Requirements

- Verify the current remote baseline and inspect the rendered app and relevant source.
- Deliver a copy-ready, self-contained design prompt with audience, tasks, realistic labelled
  fixtures, screen/state requirements, design direction, interaction targets and deliverables.
- Identify improvements with evidence, operator value, priority, implementation boundary and
  validation targets. Separate observations from hypotheses and existing behaviour from proposals.

### Impacts

Documentation and backlog only. The existing interface contract, archived WI-100, product code,
consumer behaviour, dependencies and WI-101 acceptance remain unchanged.

### Approach

Read the current contract and client, review the four rendered views and nested evidence navigation,
then write a prioritised critique and a portable design prompt. Link both from the design index.
Track this finite documentation task independently of any later redesign implementation.

### Acceptance criteria / tests

1. The review names the fetched SHA, observation date and inspected surfaces; claims have source
   references or are explicitly design judgments. It does not claim a new full accessibility audit.
2. The prompt works without localhost/repository access, uses explicitly synthetic data, includes
   connected task flows and exceptional states, and preserves the current execution/authority limits.
3. Priorities include concrete operator outcomes and distinguish changes using existing data from
   proposals requiring new contracts. No unsupported workflow feature becomes an implementation promise.
4. Both documents are indexed; relevant repository and documentation link checks pass. No product
   code changes or external design submission occur.

### Out of scope

Generating or uploading a design in Claude, building a prototype or changing the app, new schema
or module pilots, formal user research, comprehensive accessibility certification, release and
adoption. WI-101 remains proposed; later redesign implementation needs its own finite item.

## Execution

On 2026-09-14, `git fetch origin --no-tags` and `git rev-parse HEAD origin/main` both returned
`6c9277a41d7091976919c248ba02a73b71069f9e`. The checkout was clean before this documentation branch.
Started the source inspector with `--no-open --read-only` and inspected it through the local browser.
Inspection uses the host's filesystem/environment and loopback interface without sandbox isolation;
no repository-owned check was started through the browser. Explicit diagnostics use existing read
engines. The documentation gate command retains the host's declared command authority.

## Review

Completed and merged to local main on 2026-09-14 with this status change. The deliverable is the
written design brief and review; design generation and app implementation remain separate actions.

1. The [dated review](../../design/local-app-design-review-2026-09-14.md) pins the fetched baseline,
   observed browser surfaces and source anchors. It labels priorities as design judgment and
   distinguishes the earlier responsive evidence from this narrower review.
2. The [Claude design prompt](../../design/local-app-claude-design-prompt.md) supplies the product
   context, constraints, synthetic TASK/OBS/DEC fixture, connected task flows, exceptional states,
   responsive/accessibility targets, components and handoff deliverables without requiring repo access.
   CLI example handoffs were checked against `commandHandoff` and the preview operation arguments.
3. The priority table gives observation, remedy, operator value, contract boundary and validation
   target. It separates current-data presentation from proposed persistence and WI-101's new schemas.
   No new implementation commitment or measured speedup is implied.
4. Both documents are indexed. On 2026-09-14, `node src/cli.ts check` passed all 32 gates;
   `npm run build --prefix site` built 186 routes; `npm run check --prefix site` reported 2,840
   internal links, zero broken links, and zero errors/warnings/hints across 51 source files.
   Final changes after that run add only the demonstrated handoff examples and lifecycle records.
   No product files, dependencies or generated consumer behaviour changed; no external design was submitted.
