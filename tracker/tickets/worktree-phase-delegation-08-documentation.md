---
blocked_by: 
  - worktree-phase-delegation-07-entrypoints
id: worktree-phase-delegation-08-documentation
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 8
title: Document and verify phase delegation configuration
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Complete user documentation for project maintainers, worktree users, and agent-adapter maintainers. Reconcile the existing README, documentation website, guides, skill references, and examples against the delivered five-phase behavior. This ticket checks completeness; it does not defer essential instructions from implementation tickets.

## Acceptance criteria

- Explain policy location and shared-context resolution for repository, shared, and mixed stores. Describe absence, invalid policy, initialization, and migration behavior.
- Document defaults, all five phases, model precedence, explicit inherit, additive instructions, portable aliases, and native model tables. Include a usable example.
- Explain fresh sessions, dispatcher/worker roles, explorer and goal entrypoints, nested reviewers, approval gates, and direct finish without mandatory submit.
- Document active-session model semantics, verified agent/version capabilities, unsupported cases, startup mismatch, selection changes, and enforcement limits. Do not claim proof of invisible provider routing.
- Explain immutable launch evidence, requested versus observed model, interrupted submit/finish recovery, removed-source delivery, and cleanup-pending outcomes.
- Reuse canonical documentation ownership and existing module/capability/guide hierarchy. Link shared references instead of duplicating schemas or creating a new website.
- Verify every documented command and configuration example against the delivered implementation. Verify internal links and reachable navigation.
- Where website content changes, verify actual rendering, relevant navigation, and narrow layout through the existing website workflow.
- Report remaining unsupported cases explicitly. Documentation matches delivered behavior, not proposed APIs that did not land.

## Proposed file changes

- README.md: update the relevant agent/worktree capability entry and links.
- Existing canonical worktree and shared-context guides and examples under their owning skills.
- Existing affected documentation pages under docs/website/, using its source-ownership and build conventions.
- Related module/capability navigation and links where the delivered feature belongs.

Read DESIGN.md and UI_FOUNDATION.md before website changes. Use the website-documentation skill for source ownership and rendered checks. Resolve exact page paths from the existing hierarchy rather than inventing a second documentation tree.

## Verification

Run each documented command and parse each configuration example with the delivered owner. Verify local links and source ownership. Build the affected site once and inspect the changed surfaces where website content changes. Record actual results and explicit coverage limits.

## Comments


- 2026-12-17T21:45:28.361Z — Review **FAILURE** for commit `1cfa1a9af621b3fb9958afddb0e7f5c43f9c9859`, tree `31ef5d97f0540d14908df277c41300d5d5833a2a`. [Review artifact](../../workflows/worktree-phase-delegation-08-documentation/artifacts/reviews/review-review-result-1393cdb4-6af3-409b-a6ac-fd88df892dbb.md).


- 2026-12-17T22:29:51.130Z — Review **FAILURE** for commit `435407540699cf8f9b3d924793c875b4e3733244`, tree `dcbdbc496b678443c7308171e06047513d088384`. [Review artifact](../../workflows/worktree-phase-delegation-08-documentation/artifacts/reviews/review-review-result-54fbb41c-afa8-492d-ba53-d7513aee06ee.md).


- 2026-12-17T23:37:56.449Z — Review **FAILURE** for commit `2843723f71d0eb39b4b24c164e2e385c92717e4d`, tree `07c732d67a59678f07a9b88af66baaa6ec6a85a8`. [Review artifact](../../workflows/worktree-phase-delegation-08-documentation/artifacts/reviews/review-review-result-16233e2e-500a-43eb-86b3-c172822237c5.md).



- 2026-12-18T03:52:33.683Z — Review **FAILURE** for commit `24991480ac21b1805df31a50c1475b2340c16176`, tree `3e5a5010cb9f55c8f908256e554deee5134daeb9`. [Review artifact](../../workflows/worktree-phase-delegation-08-documentation/artifacts/reviews/review-review-result-656e7afc-5bdd-4f46-9c57-6e3bcc56bd98.md).



- 2026-12-20T05:18:57.207Z — Review **SUCCESS** for commit `8aa6f8784e53ab236a156c10e02a7c0420556a70`, tree `2fe7aa43f8278c7b0d2f9665d5f978d2cf529fca`. [Review artifact](../../workflows/worktree-phase-delegation-08-documentation/artifacts/reviews/review-review-result-824afd80-8c14-4ccf-8016-fdd52ad54391.md).
