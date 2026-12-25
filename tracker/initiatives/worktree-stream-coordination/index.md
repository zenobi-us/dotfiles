---
id: worktree-stream-coordination
schemaVersion: tracker-initiative/v2
title: Coordinate independent worktree streams
type: Concept
---

## Problem Statement

The operator coordinates work from the main checkout. Separate agents implement tickets in separate branches and worktrees. Unrelated dirty files in the main checkout can still stop an independent stream.

The current skills isolate reviewed source, but control publication still shares a mutable base checkout. Tracker updates, receipt artifacts, projections, commits, and integration compete over that checkout. The commit instructions also conflict with scoped tracker writes.

Physical file locks do not establish one ticket owner across checkouts and initiatives. Broad snapshot and migration comparisons can invalidate operations after unrelated changes. Verified publication and cleanup must remain independently recoverable.

## Solution

Separate coordinator execution, canonical control publication, reviewed source, and integration workspaces. Use operation-specific cleanliness gates and scoped commits. Reserve tickets atomically. Serialize control publication and target acceptance without serializing independent implementation or review.

Resolve canonical control explicitly. Keep the user checkout unchanged during target integration. Bind receipt and tracker publication to exact operation evidence. Refresh only relevant observations and migrate only affected record sets.

## User Stories

1. As an operator, I can coordinate independent tickets while unrelated staged and unstaged changes remain in my main checkout.
2. As an agent, I can implement one ticket without ownership of another ticket or its initiative.
3. As a coordinator, I receive an explicit conflict instead of a duplicate claim or phase launch.
4. As a reviewer, I retain an exact-source verdict while an independent stream advances the integration target.
5. As an operator, I can recover interrupted publication and cleanup without another merge or lost user changes.
6. As a maintainer, I can identify the exact control revision, source identity, owner, and publication boundary for an operation.

## Success criteria

- Preserve unrelated working-file bytes, staged index entries, and the user checkout HEAD during independent control operations and integration.
- Permit concurrent tickets in one initiative and across different initiatives. Reserve concrete tickets, target refs, and exclusive resources rather than initiative membership.
- Reject duplicate owners and superseded authorization before additional effects.
- Keep exact clean reviewed source separate from control publication and integration candidates.
- Preserve valid unchanged-source reviews when only the accepted base advances.
- Validate the actual integration candidate and actual hosted merge result before successful completion.
- Record local durability, commit, remote publication, tracker completion, cleanup, and worker shutdown as distinct observations.
- Recover verified effects without repeated claims, phase work, push, pull-request creation, or merge.
- Keep historical receipt and migration bytes unchanged. Require explicit approval for takeover, storage migration, and historical repair.
- Deliver focused multi-stream acceptance scenarios and consistent user and agent documentation.

## Implementation Decisions

### Roles and canonical control

The coordinator runs in the user's chosen session. Its current checkout does not select canonical control state implicitly.

The canonical control checkout holds repository-backed tracker and workflow records. Its publication ref is explicit. Reviewed source and integration candidates use separate workspaces. Shared and mixed routes retain their independently resolved stores.

Resolution validates physical paths and the real Git common directory where repository identity requires it. The existing main-context behavior remains a documented default without an explicit designation. Missing or conflicting designations fail explicitly.

No read-only operation creates or migrates a store. Adoption of existing workflows requires the current owning identity and history rules. No configuration change rewrites retained receipt roots.

### Cleanliness and commits

Cleanliness is an operation precondition, not a repository-wide state. Read-only inspection, independent dispatch, and safe scoped metadata writes can proceed beside unrelated dirty files.

Review, submit, and new integration require exact clean source. Authorized implementation and partial-fix recovery preserve dirty partial source. An unsafe target update reports the exact checkout, paths, owner, and remaining operation.

Commits contain only owned changes. They preserve unrelated index entries and file bytes. There is no global unstaging, shared stash, implicit rebase, force update, or silent user-checkout synchronization.

### Ownership and publication

Ticket authority binds repository identity, canonical ticket reference, owner session, expected record revision, event tip, and reservation generation. A stale or superseded owner cannot authorize further effects.

Ticket authority, goal accounting, store publication, target acceptance, and exclusive-resource reservations remain separate. A local lock does not establish cross-machine exclusion. Persistent owner and publication records must state their supported guarantees.

A control publisher serializes commits and publication by physical Git store and publication ref. Independent source phases remain concurrent. Cross-store results name each observed publication boundary and any partial outcome.

Publication evidence identifies the operation, selected record or artifact set, commit, target ref, and observed inclusion. Later unrelated local or remote commits do not erase established operation publication.

### Receipts, artifacts, and views

The current worktree receipt contract remains authoritative for phase execution. The tracker result remains an operation result, not a phase receipt. Goal journals retain their separate reservation and accounting meaning.

Keep exact source, worker, parent, artifact hash, and publication evidence. Artifacts remain immutable. Evidence routes remain independent of workflow routes. Temporary handoffs, transport signals, and projections do not establish execution success.

Generated views identify their authoritative event tip. Reject stale view replacement. A view-refresh failure preserves accepted events and does not repeat phase work.

Any changed persistent meaning requires the owning versioned contract and compatible historical readers. New behavior does not normalize or rewrite retained event bytes.

### Observations and migrations

Action preparation binds its relevant records, dependency facts, membership, routes, policy, ownership, and event tip. Broader inventory remains observational. Stale linked copies never replace canonical records.

Relevant uncertainty blocks the affected action. Unrelated damaged workflows or changed comments do not stop every stream. Scope overlap requires an interface and resource assessment, not an automatic file-based exclusion.

Migration plans retain affected content and collection predicates for children and inbound references. A new backlink or child must invalidate a relevant plan. Unrelated content and HEAD advancement must not invalidate an unchanged operation.

Preserve explicit migration approval, guarded rollback, complete membership, dependency validation, and publication in every affected store. Existing historical plans keep their original verification semantics.

### Target acceptance and recovery

Prepare direct integration from the exact reviewed source and accepted target ref. Use an isolated candidate and a per-target queue. Validate its commit, tree, parents, hook results, and source identity before safe non-force publication.

Target advancement requires another candidate and compatibility assessment. It does not invalidate an unchanged-source review. Product-code conflict resolution requires an independently reviewed resolved source candidate.

Hosted integration retains host protection and checks on the actual merged commit. A pending PR remains pending. No local-main synchronization is required to prove remote acceptance.

The user checkout can remain behind the accepted target. Synchronization is a separate explicit operation when safe. Cleanup still uses the owning Worktrunk integration boundary and exact authorization. Dirty, busy, reused, unrelated, or uncertain resources remain intact.

Keep accepted integration, tracker publication, source/candidate cleanup, and final worker shutdown independently recoverable. Never repeat a verified domain effect to repair delivery or a missing receipt.

## Testing Decisions

Each implementation slice supplies focused owner and consumer checks plus its essential instructions. The acceptance ticket proves concurrent streams through real command boundaries in disposable repositories.

Cover same-initiative and cross-initiative tickets, duplicate claims, stale owner generations, concurrent review comments, dirty main, mixed stores, relevant and unrelated observation changes, and narrowly scoped migrations.

Cover advancing remote targets, merge and squash, pending and merged PRs, actual-commit validation, publication interruption, retained failed candidates, source removal, and cleanup refusal.

For protected user state, compare exact HEAD, index entries, and file bytes before and after each scenario. Compare historical event bytes too. Use deterministic process barriers rather than timing guesses. Do not claim live hosted validation from an isolated host fixture.

## Delivery and dependencies

The tickets form independently verifiable slices. The scoped-commit, cleanliness, control-resolution, observation, and migration slices can start independently. Later slices depend only on the capabilities that they consume.

Each new ticket starts as unclaimed and ready-for-agent. Sequence numbers show reading order, not implicit dependencies. The direct blocking edges are authoritative.

The final documentation ticket checks cross-skill consistency. Essential instructions remain part of each earlier slice. The publication of this initiative does not authorize implementation.

## Out of Scope

- Implement the tickets during this tracker operation.
- Change repository storage routes, create control worktrees, or migrate existing workflows during ticket publication.
- Rewrite historical tracker records, receipts, review artifacts, goal accounting, or migration events.
- Reopen or reparent existing receipt-recovery and phase-delegation work.
- Weaken exact-source review, model verification, host protection, explicit takeover, hook approvals, or dirty/busy cleanup guards.
- Add a repository-wide initiative lock or imply distributed ownership from local locks.
- Force-push, automatically stash/reset user changes, or introduce another authoritative tracker mirror.
- Create a new documentation website.

## Related initiatives

- [Configure worktree phase delegation](../worktree-phase-delegation/index.md). Preserve its fresh-session and authorization boundaries.
- [Record reliable worktree receipts and recover blocked workflows](../worktree-receipt-recovery/index.md). Preserve its append-only history and targeted recovery boundaries.

These records provide context, not new blocking edges. Existing unfinished work remains outside this initiative's authorized scope.

## Approval

The user approved this initiative and the 12-ticket breakdown through the publication form in this conversation. The approval includes the listed direct blockers and the final documentation ticket. It does not authorize implementation, historical repair, or storage migration.

## Tickets

- [Preserve unrelated changes during scoped commits](../../tickets/worktree-stream-coordination-01-scoped-commits.md)
- [Apply operation-specific cleanliness gates](../../tickets/worktree-stream-coordination-02-cleanliness-gates.md)
- [Resolve an explicit canonical control checkout](../../tickets/worktree-stream-coordination-03-control-checkout.md)
- [Claim tickets and authorize dispatch atomically](../../tickets/worktree-stream-coordination-04-atomic-ownership.md)
- [Serialize control-store publication](../../tickets/worktree-stream-coordination-05-control-publication.md)
- [Use the control publisher throughout phase lifecycles](../../tickets/worktree-stream-coordination-06-phase-lifecycle.md)
- [Refresh only action-relevant observations](../../tickets/worktree-stream-coordination-07-scoped-observations.md)
- [Scope tracker migrations to affected records](../../tickets/worktree-stream-coordination-08-scoped-migrations.md)
- [Integrate direct workflows without updating dirty main](../../tickets/worktree-stream-coordination-09-direct-integration.md)
- [Recover hosted integration and cleanup without local-main synchronization](../../tickets/worktree-stream-coordination-10-hosted-recovery.md)
- [Exercise concurrent streams and interrupted publication end to end](../../tickets/worktree-stream-coordination-11-concurrency-acceptance.md)
- [Document the complete coordination workflow](../../tickets/worktree-stream-coordination-12-documentation.md)

## Comments
