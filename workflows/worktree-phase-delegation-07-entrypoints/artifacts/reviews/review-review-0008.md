# Independent review: worktree-phase-delegation-07-entrypoints

This review assesses the frozen entrypoint changes for the dispatcher and maintainers. Date: 2026-12-16T05:39:38.105Z.

For implementation history, use the [source-bound implementation draft](../snapshots/pr-draft-start-result-af754123-77c8-4e16-8953-af37022c6db2-validated.md).

- [Overview](#overview)
- [Scope](#scope)
- [Standards](#standards)
- [Spec](#spec)
- [Validation](#validation)
- [Next step](#next-step)

## Overview

Verdict: FAILURE. Both axes identify a blocking native explorer acceptance gap. The review is complete and usable. The source remains unchanged.

The scoped tests passed. The live nested reviewers used the explicit selected review model. Neither result proves native explorer acceptance.

## Scope

Ticket: tracker/tickets/worktree-phase-delegation-07-entrypoints.md. Backend: local-markdown.
Initiative: tracker/initiatives/worktree-phase-delegation/index.md.
Source branch: worktree-phase-delegation-07-entrypoints. Base branch: master.
Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints.
Reviewed commit: 15278697b6be673c6b3e292e1ca6fcf87162f904.
Reviewed tree: 1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0.
Review base commit: 8feaa44d46fa88d591a4c91d4817af7173ebdb28.
Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.

Reviewed paths:

- mise/conf.d/devtools-agent/bundles/agent-core/extensions
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/implement

Affected contracts:

- explorer confirmation and phase actions
- goal reservation and phase policy
- verified nested reviewer model selection

The exact comparison uses the two frozen commits, not the moving master branch. It contains one source commit: 15278697, feat: worktree-phase-delegation-07-entrypoints.

The supplied coordination assessment reports no hard blockers or reservations for this ticket. Prior phase-worker shutdown is confirmed. The canonical base ticket is claimed.

The source ticket predates that claim. Historical goal records and an unrelated missing checkout do not establish a competing live owner. This review preserves them.

No applicable architecture decision record (ADR) governs this change. The Pi Ink cleanup ADR concerns another operation.

## Standards

Reviewed commit 15278697b6be673c6b3e292e1ca6fcf87162f904 against 8feaa44d46fa88d591a4c91d4817af7173ebdb28, limited to the supplied paths. Ticket: tracker/tickets/worktree-phase-delegation-07-entrypoints.md.

No source-code findings. I found no evidence-backed correctness or maintainability violation of the documented standards in this diff. No Fowler heuristic warrants a separate finding. The changes reuse the worktree policy owner, live runtime probes, verified selection owner, and existing result transport. No applicable ADR governs this area.

### Blocking verification gap

P1 — Live explorer acceptance remains unproved. Location: mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts:549-564 and actions.ts:13-22. These changes connect confirmation to coordinator prompt delivery. The supplied observations establish that OMP rejects the existing pi-tui import before UI creation. Node-hosted Pi fails because Bun is undefined; Bun-hosted Pi timed out. Consequently, no observed native explorer session exercises this changed surface.

Impact: the focused fixtures cannot establish that users can reach confirmation and dispatch through either supported host. This prevents full live explorer acceptance. It does not establish a regression introduced by this diff. The governing verification rule requires observation of the actual UI surface; the ticket also requires exercising every explorer phase action and its actual worker model.

Required correction: provide a successful native explorer acceptance run through confirmation and verified worker launch, covering the required phase actions and policy-change rejection. Preserve the initiating model and record the actual worker selection. If existing host incompatibilities require unrelated changes, obtain explicit approval for that scope or an explicit change to the acceptance boundary. Do not describe fixture success as live UI success.

The unavailable TypeScript installation prevents a typecheck claim. It does not itself prove a source defect or create another finding.

Read-only review. I ran no tests, launches, or broad checks. Parent-owned scoped test results remain separate. No source, tracker, or workflow files changed.

Standards result: 0 source-code findings; 1 blocking acceptance-evidence gap; 0 heuristic suggestions.

Finding metadata: STD-1. Severity: high (reviewer P1). ADR: NO ADR. File: mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts. Line: 549.

NO ADR: The actual user interface must prove the explorer acceptance path. Fixture success does not satisfy that requirement.

Validation command: /shared-context in a supported interactive host. The acceptance run must exercise start, review, fix, submit, and finish. It must show fresh confirmation after a policy change. It must retain the initiating model and each actual worker model.

## Spec

Reviewed commit: 15278697b6be673c6b3e292e1ca6fcf87162f904; base: 8feaa44d46fa88d591a4c91d4817af7173ebdb28. Authority: canonical tracker/tickets/worktree-phase-delegation-07-entrypoints.md and tracker/initiatives/worktree-phase-delegation/index.md in the surviving Dotfiles checkout. Scope: supplied diff. Read-only review; no tests run.

### Blocking finding

**S1 — P1: Explorer acceptance remains blocked.** Location: mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts:549–564; fixture: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/entrypoint-checks.fixture.ts:78–90. Requirement: “Explorer start/review/fix/submit/finish actions reach the policy-controlled fresh worker path.” Verification requires exercising each action and asserting the actual worker model.

The changed UI invokes prepareSessionRequest and launchExplorerSession. However, the source-bound implementation draft records that OMP rejects the existing pi-tui import before UI creation. Node-hosted Pi fails on Bun access; Bun-hosted Pi timed out. No live explorer confirmation succeeded. The fixture supplies a fake ExtensionAPI, captures sendUserMessage, and manually transfers confirmation into LaunchOptions. This proves component behavior, not the explorer-to-worker interaction. The separate native selected-launch check does not close that gap. Users of the observed hosts cannot reach the required entrypoint.

Required correction: provide a working supported host integration and retain live evidence for all five actions, confirmation invalidation, and resulting worker selection. Fix the loader/runtime prerequisite if necessary. These existing host failures block acceptance; they are not a demonstrated regression introduced by this diff. A broad UI migration is not independently required.

### Other traced requirements

Preparation selects Worktrunk’s unique main checkout and verifies its real Git common directory. Confirmation binds routes, policy bytes, caller activation, revision, and effective selection. Launch validates before writing a start. Phase actions retain the coordinator.

Goal instructions preserve caller-owned reservations, failed-attempt accounting, approval, and the common dispatcher. Results preserve goal identities. Fixtures check identity transport, not live scheduling.

prepare-review.ts checks the released activation and rejects depth two. Both axes require explicit verified selection; instructions preserve the five-child cap. Implementation-local review cannot authorize integration. This fresh review supplies nested independent evidence; its parent owns the single source-bound artifact and phase verdict.

No evidenced scope creep or additional incorrect implementation. No heuristic suggestions. Spec summary: one blocking acceptance gap; no phase verdict issued.

Finding metadata: S1. Severity: high (reviewer P1). ADR: NO ADR. File: mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts. Line: 549.

NO ADR: The ticket requires a usable explorer-to-worker path. The recorded host failures prevent the required interaction.

Validation command: /shared-context in a supported interactive host. Exercise all five phase actions, policy-change rejection, and the actual selected worker model. Preserve independent phase review and goal accounting.

## Validation

Current source-bound command:

    bun --install=fallback test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-preparation.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts

Working directory: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints. Source commit: 15278697b6be673c6b3e292e1ca6fcf87162f904. Source tree: 1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0.

Result: exit 0. The run passed 73 tests across six files, with zero failures and 288 assertions. Duration: 17.28 seconds.
Log: [consumer checks](../evidence/review-0008/consumer-checks.log).

The fixtures cover all five explorer actions, stale policy/routes/model confirmation, canonical-main selection, goal identity transport, nested selection, and depth refusal. They do not prove live explorer interaction.

Both independent axes used fresh OMP 19.4.9 sessions through Tern. The maximum depth was two. This review reserved two direct-child slots.

The selected and released model was openai-codex/gpt-6.1-sol for both axes. The reviewer sessions differ from this phase worker and each other.

Standards run: 0ea8d381-67e0-4441-80ad-8321ace31f6f. Session: 01a27d57-dce7-76b7-9dcf-bb62d38e19ed.
Spec run: 2a39a943-a22b-4a3b-b97b-b585424e5a2b. Session: 01a27d57-dcf7-7029-bb86-88256eaadbd5.

Both typed prose deliveries passed schema, identity, and checksum checks. This review acknowledged both deliveries and closed only their owned panes. Both resource observations report confirmed shutdown.

Evidence: [Standards selection and release](../evidence/review-0008/standards-launch.json), [Spec selection and release](../evidence/review-0008/spec-launch.json), [Standards shutdown](../evidence/review-0008/standards-shutdown.json), and [Spec shutdown](../evidence/review-0008/spec-shutdown.json).

The prior implementation records failed native explorer observations. OMP rejects the existing pi-tui import before interface creation. Node-hosted Pi fails because Bun is undefined. Bun-hosted Pi timed out.

This review did not repeat those known failures. The [retained verification limits](../evidence/af754123-77c8-4e16-8953-af37022c6db2/verification-limits.json) bind them to the frozen source. These failures block explorer acceptance. They do not establish a new regression in this diff.

The prior TypeScript language-server failure prevents a typecheck claim. It does not establish another source defect. This review did not repeat that known failure.

The current validation_results entry records only the command this review ran. It does not assign invented exit codes to prior interactive observations.

## Next step

The dispatcher must validate this result and close this phase worker. The dispatcher then owns the policy-controlled fix or explicit acceptance-boundary decision. This review authorizes neither integration nor source cleanup.

Standards: 0 source-code findings and 1 blocking acceptance-evidence gap, worst high. Spec: 1 blocking acceptance gap, worst high.
