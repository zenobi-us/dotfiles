---
description: Independent frozen-source review; no blocking finding remains
title: Review moved and removed source recovery
type: Concept
---

# Review moved and removed source recovery

This review lets the phase dispatcher assess the complete frozen ticket implementation. Reader: worktree phase dispatcher. Date: 2026-12-27T01:27:43.862Z.

## Overview

SUCCESS for 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf, tree aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28. No blocking finding remains. STD-3 is Low and non-blocking. Both independent axes passed. SPEC-3 is resolved on this source by static inspection and scoped execution.

This is source review, not integration approval. The base has later conflicting changes. Preserve those changes and verify the actual integration candidate separately. Parent validation, tracker recording and worker shutdown remain required.

[Scope and identity](#scope-and-identity) · [Standards](#standards) · [Spec](#spec) · [Validation](#validation) · [Contracts and integration hazards](#contracts-and-integration-hazards) · [Model and resource evidence](#model-and-resource-evidence)

## Scope and identity

Ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md. Backend: local-markdown. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md. Source branch: feature/worktree-receipt-recovery-05-worktree. Base branch: master.

Frozen source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree. Publication and context checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Both resolve to /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git as their real Git common directory. Alignment, tickets, initiatives, workflows and sources are repository-backed in the publication checkout. Evidence routes through the workflow repository.

Frozen source commit: 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf. Frozen source tree: aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28. review_base_commit: 21cf0fe9467acebbc64f63e6e7c39e90bdfcb68e. Comparison: git diff 21cf0fe9467acebbc64f63e6e7c39e90bdfcb68e...36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf. Its merge base is 82d0e0c9c33241dadc2af189a28d7e9a89994a54. Later base-only changes are compatibility inputs, not new source findings.

Reviewed commits: 36b2f0e4, bef8d0de, b76c4896, 98f0da95, f69df15a, 9c221182 and 84b9643d. Scope covers the worktree skill, record-upgrade.ts, records.test.ts, developer/Matt Pocock plugin manifests and marketplace entries. Source ticket schema/claim metadata was also reviewed. The canonical specification remains in the publication checkout.

Consumed fix-result-4f07b3ef-c2a8-44a8-bbbb-7f709f3a6945.yaml, fix-complete-0028.yaml, pr-draft-fix-0026.md, previous review-review-0024.md and review-coordination-0029.json. The latest fix selected SPEC-3 only. Its declaration was not used as proof. Canonical context, domain/tracker guidance, ticket, initiative and ADR index informed this review. The indexed Pi Ink architecture decision does not apply.

## Standards

Standards: SUCCESS with one Low, non-blocking judgement call. No documented-standard breach found in the full supplied three-dot diff. HEAD and tree match the frozen identity. Canonical ticket, initiative, context, domain/tracker rules, supplied AGENTS.md, receipt guidance and start playbook informed this review. No relevant ADR applies.

Paths below use mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

STD-3 remains: possible Duplicated Code, Low, non-blocking, NO ADR. scripts/source-recovery.ts:28–30 and :80–82, plus scripts/path-repair.ts:46–50, repeat inventory decoding and schema rejection. Quoted hunk: `Array.isArray(inventory) ? inventory : inventory.schema === 2 ? inventory.items : undefined`. Consider one decoder. Preserve independent inventory observations and each consumer's proof checks. This smell is a judgement call, not a documented-rule violation.

The latest fix follows references/receipts.md's recovery-root rule. scripts/path-repair.ts:119–127 permits normalization only for a recorded source-workspace root, matching workflow reference and repository store. It checks the resolved store against retained parent common-directory proof. repair.ts binds the original checksum, workflow route and proof into exact approval; workflow.ts consumes the same proof without rewriting historical bytes. Ordinary corrections retain their previous root behavior. This statically addresses the previous root-continuation standards concern; runtime acceptance belongs to the parent.

Producer/consumer risks remain explicit: source-recovery.ts returns repair input, not phase success. apply rechecks source, inventory and absence under its publication lock. Retained inspection avoids abandoned paths but validates surviving effective checkout identity. Ownership and uncommitted-work values are documented operator assertions, not automatic liveness checks. Worktrunk mutation disables hooks, retains the branch and rejects occupied or ambiguous destinations. No additional resource-standard breach found.

The quoted-schema upgrade preserves parsed contract validation and authored bytes. Plugin and marketplace versions agree. The ticket claim uses the ticket owner's current upgrade contract.

Base compatibility was inspected read-only. The named base contains later dispatch, publication and recovery changes absent from this frozen branch. Those differences are not introduced three-dot hunks. Preserve them and verify the actual integration candidate; this report grants no merge authority.

No tests ran. LSP references failed because TypeScript was unavailable. Static source tracing followed. Parent owns scoped runtime verification.

### STD-3 validation and classification

Stable ID: STD-3. Severity: Low. Blocking: false. ADR: NO ADR. Primary location: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts:29. The axis report supplies additional locations, description and optional change. No extraction is required for completion.

Validation command for any later extraction:

```sh
BUN_OPTIONS=--install=fallback bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-blockers.test.ts
```

## Spec

Spec: SUCCESS. No missing requirement, wrong behavior, or scope-creep finding identified in the fixed full diff 21cf0fe9467acebbc64f63e6e7c39e90bdfcb68e...36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf. Canonical specification: tracker/tickets/worktree-receipt-recovery-05-worktree.md and tracker/initiatives/worktree-receipt-recovery/index.md in the designated publication checkout. NO ADR applies; the indexed Pi Ink decision is unrelated.

SPEC-3 is resolved by static inspection. The ticket requires: "Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase." scripts/path-repair.ts:116-128 now normalizes only a retained repository workflow root that names the original source workspace. It requires the matching workflow reference and the recorded parent common-directory identity. Unrelated roots remain invalid. The approved plan binds the original checksum and resolved root. The consumer reuses this proof in workflow.ts:397-400 without rewriting original receipts. New relocation and recreation cases check effective-root continuity, retained inspection, unchanged bytes, replacement-checkout rejection, and stale approval.

The full recovery path retains Worktrunk discovery, repository and branch checks, recorded commit/tree checks, ancestry, ambiguity rejection, physical destination identity, absent historical paths, and exact recreation snapshots. Relocation preserves tracked and untracked changes. Missing committed source and lost or unknown uncommitted source remain blocked. Subsequent inspection selects the next phase rather than treating recovery as implementation or review success.

Producer, consumer, and resource risks remain explicit: ownership and uncommitted-source assertions require external evidence; recovery does not establish liveness automatically. Worktrunk hooks stay disabled. A checkout created before later validation fails must be preserved. Approved retained proof tolerates unrelated reuse of abandoned paths but rejects a replacement at the effective source. Existing base receipt-v4 publication and approval checks remain intact. Quoted tracker identifiers and matching plugin versions introduce no additional scope finding.

Read-only review. No tests or phase commands ran; the parent owns scoped runtime verification. No source, tracker, or workflow receipt changed.

SPEC-3 resolution is independently supported by moved and recreated source-root fixtures. They complete exact approved append, validate retained inspection and preserve original bytes. Unrelated roots, wrong approval, changed root bytes, changed source HEAD and replacement checkouts remain rejected. Earlier destination and retained-path fixes also pass.

## Validation

All commands used BUN_OPTIONS=--install=fallback and the frozen source. No source edit occurred.

1. **Requested integration checks:** bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-blockers.test.ts. Exit 0. 104 pass, 0 fail, 1,070 assertions, 60.72 seconds. Full immutable log: artifacts/snapshots/review-0029-tests.log.
2. **Changed tracker behavior and caller:** bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.test.ts --test-name-pattern actual claim|actual update upgrades. Exit 0. 10 pass, 0 fail, 25 assertions, 29 unrelated cases filtered, 15.92 seconds. Full immutable log: artifacts/snapshots/review-0029-records-tests.log. Expected rejection fixtures emit mq diagnostics; no test failed.
3. **Canonical source inspection:** installed inspect.ts with tracker/tickets/worktree-receipt-recovery-05-worktree.md --json, before and after review. Both report historyValid=true, available source, dirty=false, one candidate, exact frozen commit/tree and no error diagnostics. Snapshot: artifacts/snapshots/review-0029-validation.json.
4. **Axis acceptance:** both typed transports passed schema, axis, source identity, finding-completeness and payload-hash checks. Fresh probes matched each released activation at revision 1. Both acknowledgements succeeded. Separate resource observations confirm stopped owned processes.

Executed acceptance edges include moved dirty tracked/untracked source, removed committed recreation, ambiguity without cwd fallback, absent objects/branches and lost/unknown uncommitted work. Ownership permission, occupied/reoccupied destinations, stale registrations, historical aliases and lexical/physical traversal also ran. Unreadable ancestors, source-root continuity, ancestor identities, changed snapshots, abandoned-path reuse and replacement rejection passed. Rejections preserve historical bytes and unrelated data.

No repository-wide suite or integration candidate ran. LSP references failed because the server could not find TypeScript. No static-check success is claimed. No UI surface changed.

## Contracts and integration hazards

Recovery produces verified repair input, not phase success. Approval appends immutable proof. Inspection consumes that proof before selecting the next action.

| Producer | Consumer | Required invariant |
|---|---|---|
| source-recovery.ts inventory and destination checks | repair.ts plan/apply | One physical checkout; matching repository/branch and retained source; no ambiguity |
| repair.ts plan and path-repair.ts proof | workflow.ts retained inspection | Exact checksum-bound approval; unchanged historical bytes, identities, links and outcomes |
| inspection.ts availability | recovery.ts phase decision | Missing or ambiguous source blocks a new implementation/fix phase |
| record-upgrade.ts conversion | records.ts claim/update | Parsed supported contract; preserved comments, CRLF and authored bytes |
| Plugin version declarations | Marketplace consumers | Matching developer and Matt Pocock versions |

The source-root fix at path-repair.ts:119-127 normalizes only the effective repository workflow root tied to the original source workspace. It checks the current store against retained parent repository identity. Ordinary corrections retain previous behavior. Historical workflow-root bytes remain unchanged.

Ownership and uncommitted-work fields are operator assertions. The caller must retain separate liveness and ownership evidence. Recovery neither kills owners nor certifies liveness. Worktrunk mutation disables hooks and preserves the retained branch. Preserve a created checkout if later validation fails; no implied cleanup is authorized.

The base contains later delegated-phase, publication, squash-recovery, optional-finding and receipt-v4 safeguards. Its path-repair.ts defines recovery proof through a different type/helper. Integration must preserve those checks and this source's snapshot, ancestry, destination and root-continuity behavior. Inspection/recovery conflicts must retain both unavailable-source gating and base worker/finish observation. Tracker conversion must preserve base initiative detection and membership fixes. Plugin/marketplace work overlaps manifest coverage.

Run the supplied integration checks and changed tracker cases on the actual combined candidate. Do not overwrite base product code or treat this verdict as candidate approval. No source rewrite, rebase, merge, commit, push or projection update occurred.

## Model and resource evidence

Authorized phase: review-start-0029, attempt 13. Worker run: 4b73ce6b-fca4-4bf8-adcc-c58de775e171. Operation: 60c5c93b-43fb-436b-a761-90b1d4b0970c. dispatch.ts worker verified the exact released live OMP 19.7.0 activation before work. Its launch_policy_ref and worker_model_ref remain unchanged.

Standards run: 2380f18f-7b53-488c-9795-091b2e83ebba. Spec run: 5df52c1a-f4e0-41c3-8809-2ca383621272. Two slots were reserved at depth 1. Both fresh reviewers ran concurrently at depth 2 with inherited openai-codex/gpt-6.1-sol. Fresh acceptance probes verified distinct released activations at revision 1. No model substitution or inline axis occurred.

Each code-review-axis/v1 transport had a distinct target. This worker validated and acknowledged them, observed owned resources, closed only their blocks and confirmed shutdown. artifacts/snapshots/review-0029-axis-handoffs.json retains model, transport, acknowledgement and shutdown evidence without copying reports. The unrelated source session remains untouched.

Standards total: one Low, non-blocking finding, STD-3. Spec total: zero findings. Verdict: SUCCESS. Parent owns independent result validation, tracker verdict, this worker's closure, confirmed shutdown, acceptance and generated views.

