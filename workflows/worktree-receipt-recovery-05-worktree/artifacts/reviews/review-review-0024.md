---
description: Independent exact-source review with source-root recovery blocker
title: Review moved and removed source recovery
type: Concept
---

# Review moved and removed source recovery

## Verdict

FAILURE for bef8d0deaf3a8d6a1d7fee27209e964001a708b4, tree b914d239d05bbded9bae44384b59dabc6363f47c. SPEC-3 is Medium and blocking. STD-3 is Low and non-blocking. STD-1 and SPEC-2 are resolved on this source. Passing existing checks does not cancel the newly reproduced requirement gap.

Timestamp: 2026-12-26T22:30:06.869Z. This review grants no integration, tracker, owner-transfer, or cleanup authority.

## Scope and source identity

Ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md. Backend: local-markdown. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md. Source branch: feature/worktree-receipt-recovery-05-worktree. Base branch: master. review_base_commit: 2dbc4e867f8cfa0ad2436344fc1d76c315d69d74.

Frozen source: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree. Designated context and publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Both resolve to the real common Git directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. Alignment, ticket, initiative and workflow stores are repository-backed. Initial and final canonical inspection reported valid history, one candidate, this exact clean commit/tree, and no source mutation.

Authorized worker: review-start-0023, attempt 10, operation 3edbd132-e9f7-4b1e-a3ee-80ae306645b5, run 9dddde80-1fbd-4c7f-bb71-4abef86c0253. Result identity from dispatch worker: review-result-9dddde80-1fbd-4c7f-bb71-4abef86c0253. The inspector sees this active start as an interrupted-review retry; it does not supersede this worker's verified release authorization.

Full comparison: git diff 2dbc4e867f8cfa0ad2436344fc1d76c315d69d74...bef8d0deaf3a8d6a1d7fee27209e964001a708b4. Reviewed the entire implementation and fixes, not only the latest commit. Commits: bef8d0de destination identity; b76c4896 physical paths; 98f0da95 source proof; f69df15a source recovery; 9c221182 ticket claim; 84b9643d quoted tracker schemas.

Changed scope includes the worktree skill's start playbook, receipt guidance, inspection.ts, path-repair.ts, recovery.ts, repair.ts, source-recovery.test.ts, source-recovery.ts and workflow.ts. It also includes adopted record-upgrade.ts and records.test.ts, developer and Matt Pocock plugin manifests, marketplace versions, and the source ticket schema/claim metadata. Canonical specification comes only from the designated context checkout.

Affected contracts: source recovery plan/apply; append-only path corrections; worktree receipt inspection/recovery; Worktrunk checkout identity; quoted tracker-schema conversion; plugin marketplace version consistency. Existing receipt-v4 and context-explorer changes in the base are not introduced schema changes in this diff.

Canonical CONTEXT-MAP.md, CONTEXT.md, domain configuration, tracker configuration, ticket, initiative and ADR index were read through mq with okf. Only indexed ADR concerns Pi Ink; no relevant ADR applies.

## Standards

Standards: SUCCESS with one Low, non-blocking judgement call. No documented-standard breach found in the exact full diff 2dbc4e867f8cfa0ad2436344fc1d76c315d69d74...bef8d0deaf3a8d6a1d7fee27209e964001a708b4. Canonical ticket and initiative, supplied AGENTS.md, context files, tracker rules, receipt/start guidance and module contracts informed this review. The indexed Pi Ink ADR does not apply.

Paths below use mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

STD-1 is resolved by static inspection, including the latest combined destination-interpretation defect. scripts/source-recovery.ts:51–60 derives effectiveDestination from the normalized physical path, rejects disagreement with raw physical traversal, and compares both historical paths before mutation. Lines 71, 88–90 use that same destination for occupancy, Worktrunk configuration and returned-source verification. This satisfies references/receipts.md:569: a new unoccupied destination must differ from historical source paths. The regression definitions cover each historical field, stale registrations, combined aliases, unchanged state and distinct-destination success. Runtime acceptance remains the parent's responsibility.

The historical-path fix also removes the reported inaccessible/reused-path dependency: scripts/path-repair.ts:78–81 resolves original paths only without recovery. Retained recovery still checks effective checkout identity at :93–96; live approval retains absence checks at :42. This follows the module's retained-proof contract without weakening live preconditions.

STD-3 remains warranted independently: possible Duplicated Code, Low and non-blocking. scripts/source-recovery.ts:28–30 and :78–80, plus scripts/path-repair.ts:46–50, repeat inventory decoding and schema rejection. Repeated hunk: `Array.isArray(inventory) ? inventory : inventory.schema === 2 ? inventory.items : undefined`. Extract a shared decoder, while retaining fresh observations and caller-specific identity checks. This is a smell-baseline judgement call, not a documented-rule breach.

The adopted record-upgrade.ts/records.test.ts hunks preserve parsed contract validation and unrelated authored bytes while accepting single-line quoted identifiers. Developer and Matt Pocock plugin versions match their marketplace entries. The claim/schema hunk agrees with canonical claimed ticket state and the ticket owner's current contract. Base-only context-explorer changes are not source findings.

Limits: read-only review; no tests or phase commands ran. LSP references failed to initialize because TypeScript is unavailable in the workspace. Parent owns runtime verification and aggregation.

## Spec

## Partial requirement

**SPEC-3 — Medium, blocking: recovery rejects supported source-root workflow history.** Ticket line 23 requires: "Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase."

Static trace: a supported retained receipt can have `repository=base`, `worktree=old`, `workspace_path=old`, and `workflow.root=old`. `linkedWorkflowRoot` accepts this arrangement before relocation. Recovery changes the effective worktree to `new`, but leaves `workflow.root=old`. In `repair.ts:88-90`, the root now differs from both `fields.repository` and `fields.worktree`, so planning reports a blocker. The recovered checkout cannot complete approved repair or pass inspection. The tests only use `workflow.root=base`. Extend the approved supplement to preserve proven workflow-root continuity without rewriting historical bytes.

## Resolved risks

The destination code compares lexical and physical interpretations before Worktrunk mutation. It uses one physical destination for occupancy, creation, and returned identity. The prior retained historical-path failure is resolved: inspection no longer accesses abandoned paths for recovery supplements. The recovered checkout still receives identity validation.

Worktrunk discovery rejects ambiguity without a cwd fallback. Recreation requires inactive ownership assertions, retained committed source, and evidence that no uncommitted source was lost. The repair procedure retains exact plan approval and checksum-bound historical bytes.

## Scope and validation

No additional scope-creep finding. The quoted tracker-schema upgrade supports the ticket claim. Plugin versions match their marketplace entries. Receipt-v4 and context-explorer behavior already present at the base are not new schema changes in this diff.

Read-only review of the full supplied diff and canonical specification. No tests or phase commands ran. LSP initialization failed because the TypeScript installation was unavailable.

## Independent verification and finding details

### SPEC-3 — Supported source-root workflow history cannot complete recovery

NO ADR : Recovery leaves a supported retained workflow root tied to the abandoned source checkout.

- **Severity:** Medium. Classification: blocking. This prevents the ticket's approved repair and subsequent source inspection.
- **Locations:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts:88-90; mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts:126; mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-validation.ts:26-34.
- **Requirement:** Ticket acceptance requires: “Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase.” The initiative requires retained compatibility and immutable original bytes.
- **Observed setup:** A receipt records repository=base, worktree=old, workspace_path=old and workflow.root=old. linkedWorkflowRoot returns true while the original checkout exists and shares the base's real Git identity. This is a supported retained arrangement, not an invented invalid envelope.
- **Observed moved case:** Worktrunk relocates the source. recoverSource locates the exact branch/commit/tree and returns relocated proof. planRepair changes the effective worktree/workspace to the new checkout but leaves workflow.root at old. Planning returns “Target workflow root differs from the resolved store.”
- **Observed removed case:** Worktrunk removes the original checkout and retains its branch. recoverSource recreates the exact committed source at a distinct destination. planRepair returns the same blocker.
- **Preservation:** Each fixture leaves only start-1.json in events. Original receipt bytes remain unchanged. Fixtures use isolated temporary repositories and remove only their own resources.
- **Required change:** Extend approved append-only recovery evidence to preserve proven workflow-root continuity for this supported layout. Keep approval binding, repository identity, source identity and original bytes intact. Do not bypass the root check or silently replace an unrelated checkout.
- **Required verification:** Exercise both relocation and recreation where the retained workflow root names the source. Require an unblocked exact plan, approved append, valid retained inspection and unchanged original bytes. Retain mismatch and replacement-checkout rejection.
- **Evidence:** artifacts/snapshots/review-0023-root-repro.ts and review-0023-root-repro.json. The command exited zero because both defect assertions were confirmed. This is not a successful recovery acceptance check.

### STD-3 — Inventory decoding is repeated

NO ADR : Possible Duplicated Code. Low, non-blocking judgement call. Locations: source-recovery.ts:28-30 and :78-80; path-repair.ts:46-50. All are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/. Three callers decode array/schema-2 inventory and reject unsupported schema. The Standards report provides the exact hunk and optional extraction. Fresh inventory reads and each caller's proof checks must stay separate. No documented rule requires this extraction, so it does not block completion.

### Resolved findings

STD-1: One effective physical destination now binds preflight, occupancy, Worktrunk configuration and final source verification. Mismatched lexical/physical symlink-parent traversal rejects before remove/switch. Both historical fields and both alias directions pass the requested no-side-effect regressions. Distinct physical destinations remain supported.

SPEC-2: Retained recovery inspection no longer resolves abandoned original paths. Approved ordinary reuse, inaccessible-symlink reuse and non-directory-parent reuse pass with unchanged historical bytes. Live planning and apply still enforce original absence. Effective-source replacement remains rejected.

Earlier ancestor A/start and B/implementation repair coverage passes without replacing historical commit/tree identities. Dirty relocated tracked and untracked files remain intact. Lost, unknown and absent retained source remain rejected rather than claiming commit-only full recovery.

## Validation

Environment: BUN_OPTIONS=--install=fallback. All commands used the exact frozen source. No source edit occurred.

1. **Focused acceptance command:** bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-blockers.test.ts. Exit 0. 97 pass, 0 fail, 1,022 assertions, 65.81 seconds. Immutable log: artifacts/snapshots/review-0023-tests.log.
2. **Adopted tracker command:** bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.test.ts. Exit 0. 39 pass, 0 fail, 190 assertions, 91.42 seconds. Immutable log: artifacts/snapshots/review-0023-records-tests.log. Expected negative fixtures emit mq diagnostics; the test file has no failing test. Covers plain/quoted schema identifiers, CRLF/comment preservation, unknown versions, duplicate/mixed identifiers, aliases, tags and multiline rejection.
3. **New finding reproduction:** BUN_OPTIONS=--install=fallback bun /tmp/review-0023-root-repro.ts. Exit 0, 1.90 seconds including shutdown-evidence checks. Both moved and removed supported source-root layouts reach the same repair blocker. Script bytes are retained under artifacts/snapshots/review-0023-root-repro.ts; output and stderr are immutable neighboring files.
4. **Identity checks:** Initial and final canonical inspector observations report historyValid=true, available source, dirty=false, one candidate, commit bef8d0deaf3a8d6a1d7fee27209e964001a708b4, tree b914d239d05bbded9bae44384b59dabc6363f47c. This preserves the frozen review boundary.

Focused edge coverage includes moved dirty source, removed committed recreation, ambiguity without cwd fallback, stale registrations, absent objects/branches, lost/unknown uncommitted work, occupied destinations, historical lexical/physical aliases, nested missing paths, symlink/parent traversal, inaccessible/dangling ancestors, unchanged rejection state, distinct successful destination, ancestor source identities, changed recreation snapshot, approved historical reuse, replacement effective checkout and approval invalidation.

No whole repository suite or integration candidate ran. LSP references could not initialize because a usable TypeScript installation was unavailable. No typecheck success is claimed. The supplied focused integration command plus adopted tracker tests remain required on the actual combined integration candidate.

## Coordination and compatibility

Consumed canonical review-coordination-0023.json records stopped prior fixer resources, no proposed reservation or source-worktree block, and the exact clean source. Linked legacy receipt/ticket differences remain observations; canonical checksum-bound recovery validates. Unrelated damaged goal history and absent roguelite checkout do not share the frozen source.

Manifest coverage overlaps other contract work. This review reads only frozen source and publishes only this workflow. Base-only context-explorer changes remain untouched. Integration must preserve base publication/dispatch safeguards, immutable history, exact approval, inactive ownership, source ambiguity rejection, physical Worktrunk identity and snapshot checks. Product-code conflict resolution requires its own reviewed source. Base movement does not change this frozen verdict.

## Model, transport and resource evidence

Both axes ran in fresh parallel depth-two OMP 19.7.0 sessions. Exact live released caller identity prepared the inherited selection. Both reviewers released openai-codex/gpt-6.1-sol at revision 1. Fresh acceptance probes verified their own activations against their releases and expected model. Initial direct verification of retained release timestamps reported stale evidence; fresh live probes corrected the verification path without relaunch or model substitution.

Standards run: 98083099-d82f-4c76-bd61-4c0852d4c431. Spec run: 6757d983-b7e0-4fab-bede-927bfc949d15. Separate code-review-axis/v1 transports validated source identity, schema, axis and payload hash. Reports remain separate above. Both results were acknowledged after validation. Only their owned blocks closed; both resource observations confirm shutdown. artifacts/snapshots/review-0023-axis-handoffs.json retains releases, acceptance probes, transport references/hashes and resource observations without report duplication.

## Handoff

This is the single durable review body. Full finding details and both axis reports belong here, not in the bounded receipt or tracker. Consumed fix-complete-0022.yaml, fix-result-71ed80ce-4f68-4916-8df6-00455c54a490.yaml, pr-draft-fix-0020.md and prior review-review-0018.md remain unchanged. Worker model and launch policy retain their dispatcher-provided checksum-bound references.

Standards total: one Low non-blocking finding, STD-3. Spec total: one Medium blocking finding, SPEC-3. Overall verdict: FAILURE. Parent must validate this result, record the verdict, close this worker, confirm shutdown and accept the phase before selecting a separately authorized fix. This worker performs no tracker mutation, acknowledgement of its own result, phase launch, projection update, integration or self-closure.

