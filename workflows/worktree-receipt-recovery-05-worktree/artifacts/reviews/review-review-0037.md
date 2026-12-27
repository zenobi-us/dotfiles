# Independent review: worktree-receipt-recovery-05-worktree

## Verdict

FAILURE. The exact candidate passes the source requirements. Base compatibility fails on BASE-1 and BASE-2. Integration remains blocked.

The source-only verdict is SUCCESS for commit 724f26fd90f3527337ea3085be5c934ea8850403 and tree 653a37eceb5f1c11328f8952ed39f33513dc8f6c. This verdict does not approve the separate base-only recovery gate. STD-3 remains optional Low and non-blocking.

## Frozen scope and authority

- **Ticket:** `tracker/tickets/worktree-receipt-recovery-05-worktree.md`, backend `local-markdown`.
- **Source:** `/tmp/finish-0032-resolution-candidate`, branch `resolution/worktree-receipt-recovery-05-worktree-0032`, base branch `master`.
- **Candidate commit:** `724f26fd90f3527337ea3085be5c934ea8850403`.
- **Candidate tree:** `653a37eceb5f1c11328f8952ed39f33513dc8f6c`.
- **Review base:** `f9dd4c8cee3c0a3dec3d33f8df0cbcea8aa19a33`.
- **Publication checkout:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`.
- **Common Git directory:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git`.
- **Authorized phase:** `review-start-0036`, attempt 14, operation `251f3bc8-34aa-47b7-881f-9da982a9b17a`.
- **Exact approval:** `source-candidate-approval-0035`. The phase start retains its `source_transition` marker.

The original source is 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf, tree aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28. It is the sole candidate parent and remains an ancestor. The candidate retains the full pinned base 41ca359f3fd4374e60a2d0cda4c5cbe89eb0a1d3, tree 7140800e032a4875d4c77733d4f1d128e6beb376, as content and provenance. The pinned base is not a Git parent. No old review verdict carries forward.

The consumed evidence includes `finish-complete-0034`, `finish-result-feb46e8b-5f76-4af1-b58b-96d52a502fcf`, and `artifacts/snapshots/finish-0032-resolution.json`. Their prepare failure preserves explicit false publication and removal flags. Their original bytes remain unchanged.

## Diff and provenance

The required comparison is `git diff f9dd4c8cee3c0a3dec3d33f8df0cbcea8aa19a33...724f26fd90f3527337ea3085be5c934ea8850403`. It contains carried accepted-base changes. The complete 95,481,600-byte diff remains in `artifacts/snapshots/review-0036-required.diff.gz`. Its uncompressed SHA-256 is `06c57a5b434a37ef4e7d8e726639882992d21ba65b092501e1689404ff13d482`.

The commit list comes from `git log --oneline f9dd4c8cee3c0a3dec3d33f8df0cbcea8aa19a33..724f26fd90f3527337ea3085be5c934ea8850403`. It remains in `artifacts/snapshots/review-0036-commits.txt`.

The resolution comparison is `git diff 41ca359f3fd4374e60a2d0cda4c5cbe89eb0a1d3 724f26fd90f3527337ea3085be5c934ea8850403`. Exactly eight product paths differ:

- **Start procedure:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/start.md`.
- **Receipt procedure:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`.
- **Inspection:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts`.
- **Path proof:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`.
- **Recovery decision:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts`.
- **Repair CLI:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts`.
- **Acceptance tests:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`.
- **Recovery CLI:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts`.

The changed scope is `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree`. The affected contracts are source recovery plan/apply, append-only path corrections, worktree receipt inspection/recovery, Worktrunk checkout identity, and approved pre-integration candidate review recovery.

## Seven conflict resolutions

| Conflict | Assessment |
|---|---|
| Marketplace metadata | Blob 0821d13dd0d197c6da2e6401b68862fb11a2a936 equals the pinned base. |
| Developer plugin metadata | Blob 9c0a33ebfa4fa4d422fde65c683d6f3748dc1f6e equals the pinned base, including inventory. |
| Matt Pocock plugin metadata | Blob 88eb3da4714937563b9715397d19ebe5862b5e19 equals the pinned base. |
| start.md | Retains prepare-start authorization and clean launch. Recovery uses approved repair and fresh inspection. |
| receipts.md | Adds source recovery without removing bounded v4, delegated phase, source-transition, or squash rules. |
| path-repair.ts | Retains source proof, authorization, uniqueness, ancestry, lock rechecks, and immutable history. Adds snapshot invalidation and root continuity. |
| repair.ts | Retains squash CLI routing, bounded v4 publication, artifact checks, and the publication lock. |

Git confirms that workflow.ts and the complete tracker scripts subtree equal the pinned base. Blob db022e03a824dd7d978976265be3ad93d6a89029 identifies workflow.ts in both trees. The review does not repeat unrelated accepted-base reviews or infer lost code from the candidate parent list.

## Producer and consumer invariants

Worktrunk supplies discovery and recreation. Recovery verifies physical repository identity, the source branch, recorded commit/tree, ancestry, and candidate uniqueness. It never selects execution cwd as a source fallback. Recreation requires an existing exact branch, absent historical paths, an unoccupied new physical destination, inactive ownership, and no lost uncommitted work.

Recovery produces a repair request, not a phase result or approval. Repair approval binds the exact plan hash, event inventory, source observations, and retained artifacts. Apply repeats those checks under the shared publication lock. Historical receipt bytes remain unchanged.

Inspection consumes the checksum-bound plan and retained proof. It rejects replacement checkouts, changed roots, and source identity mismatches. Approved history ignores later unrelated reuse of abandoned paths. Root normalization changes only the effective repository-store root that originally named the source workspace.

The auto-merged inspection change marks multiple candidates unknown. The recovery change blocks missing source before implementation or fix takeover. The unchanged workflow consumer validates supplements, source-transition ancestry, and current artifact bytes. The repaired CLI retains the base squash path.

## Standards

Source: SUCCESS by static review; no documented-standard breach found in the eight-path resolution. HEAD/tree and original-source ancestry match. Plugin metadata, workflow.ts and the complete tracker scripts subtree equal the pinned base. The sole Git parent does not imply lost base contents.

Paths below use W=mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree.

Source heuristic: STD-3, Low, blocking:false, NO ADR, W/scripts/source-recovery.ts:29. Possible Duplicated Code remains at :29, :82 and path-repair.ts:121. Quoted hunk: `Array.isArray(inventory) ? inventory : inventory.schema === 2 ? inventory.items : undefined`. Optional change: extract inventory decoding while preserving separate observations and proof checks. This is not a hard violation. Validation: `BUN_OPTIONS=--install=fallback bun test $W/scripts/source-recovery.test.ts $W/scripts/repair.test.ts`.

Base compatibility: FAILURE, separate from the source verdict.

BASE-1, High, blocking:true, NO ADR, canonical W/scripts/recovery.ts:166. approvedPreintegrationResolution does not require delegated finish identity. It checks v4 and a nonempty worker_shutdown_ref, but accepts unmarked historical v4 records. phase-evidence.ts validates shutdown structure only when the result is delegated. Thus historyValid does not establish a closed delegated attempt for this exception. This breaches references/dispatch.md, Parent validation and closure: unconfirmed shutdown blocks the next launch. Require a matching authorized start, delegated result/run/operation and independently validated shutdown before enabling this exception. Reject nondelegated or incomplete chains. Validation: add those rejection cases, then run `BUN_OPTIONS=--install=fallback bun test $W/scripts/recovery.test.ts $W/scripts/phase-dispatch.test.ts`.

BASE-2, High, blocking:true, NO ADR, canonical W/scripts/recovery.ts:52. The exclusion list omits integration_uncertain. An otherwise accepted approval can therefore select review/begin despite explicit inspection uncertainty. references/receipts.md, Delegated phases, requires preserving uncertain integration evidence and inspecting actual effects before retry. Require reconciliation until independent evidence resolves uncertainty; represent that resolution explicitly. Add an integration_uncertain rejection case. Validation: `BUN_OPTIONS=--install=fallback bun test $W/scripts/recovery.test.ts`.

Validation performed: static producer/consumer tracing, LSP references and read-only Git identity/equality checks. No tests ran; parent owns scoped execution. No source, tracker or workflow record changed.

## Spec

## Source requirements
PASS. No source findings. Reviewed the eight-path resolution against pinned base 41ca359f, the complete source-recovery implementation, repair/inspection consumers, and named edge-case tests. Canonical ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md. Repository, branch, commit, tree, sole original-source parent, and original-source ancestry match the handoff. Plugin manifests, workflow.ts, and the tracker scripts subtree match pinned base. The old review was not reused.

## Base compatibility
BLOCKED independently of the source verdict.

BASE-1 — High; blocking:true; NO ADR. Canonical mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts:179-190. The resolution gate does not require delegated finish evidence. It checks closure only when a phase-start exists, and accepts any nonempty worker_shutdown_ref. A nondelegated v4 finish result/completion chain can therefore qualify without a matching delegated start or confirmed shutdown. historyValid does not close this gap: phase-evidence.ts validates shutdown semantics only for delegated results; ordinary artifact validation checks bytes, not shutdown state. The new approvedResolution test fixture itself omits delegation and launch identity.

Acceptance: “Preserve existing changes. Do not overwrite a checkout or terminate an owner as an implied recovery action.” The separate base-review requirement also explicitly requires a closed delegated v4 start/result/completion and confirmed shutdown.

Required change: require each eligible finish result to bind a matching authorized delegated v4 start and completion. Require validated shutdown evidence for that exact run. Reject missing starts and nondelegated chains instead of treating their reference strings as shutdown proof. Keep existing ancestry and exact-candidate writer guards.

Validation: add negative cases for missing start, nondelegated result, and unconfirmed shutdown. Run BUN_OPTIONS=--install=fallback bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts --test-name-pattern 'resolution|shutdown|nondelegated'.

## Verification boundary
Read-only review. Git identity, ancestry, and pinned-base equality checks passed. No tests ran in this axis; the parent owns scoped execution. No source or tracker changes were made.

## Independent blocking classification

| Stable ID | Severity | Classification | Scope |
|---|---|---|---|
| STD-3 | Low | Non-blocking, optional heuristic | Exact candidate source |
| BASE-1 | High | Blocking | Canonical base-only recovery gate |
| BASE-2 | High | Blocking | Canonical base-only recovery gate |

Standards reports three findings, with High as its worst severity. Spec reports one finding, with High as its worst severity. BASE-1 appears independently in both reports. The combined metadata contains each stable ID once. No severity alone determines the blocking classification. No relevant ADR applies. The only indexed ADR concerns Pi Ink and does not govern this change.

## Independent base compatibility proof

The separately reviewed legacy diagnostic fix is commit 56d6e16495b36342511bb81cd44b1e85cc04e24f. This review separately examines its successor f9dd4c8cee3c0a3dec3d33f8df0cbcea8aa19a33. The retained comparison is `git diff 56d6e16495b36342511bb81cd44b1e85cc04e24f f9dd4c8cee3c0a3dec3d33f8df0cbcea8aa19a33`.

The read-only reproducer is `artifacts/snapshots/review-0036-base-gate-repro.ts`. It replays the retained inspection snapshot and changes only in-memory receipt fields. It never writes workflow state or launches a phase. It uses the canonical receipt contracts, receipt validators, parent diagnostics, and phase-evidence validator.

| Case | Validator result | Recovery decision |
|---|---|---|
| Unmarked v4 finish with nonexistent shutdown reference | Zero errors | review/begin |
| Missing delegated start with nonexistent shutdown reference | Zero errors | review/begin |
| Explicit integration_uncertain observation | Supplied valid existing history | review/begin |

These results confirm BASE-1 and BASE-2. They prove an unsafe recovery recommendation, not an executed phase or successful integration. Existing exact-candidate and ancestry writer guards remain intact. Those guards do not replace independently confirmed shutdown or resolve explicit integration uncertainty.

The gate correctly rejects missing result/completion, unknown publication, published or integrated flags, checkpoints, later failure steps, malformed approval, legacy schemas, changed base, active workers, and pending PRs in the existing tests. Passing those tests does not cover the reproduced gaps.

## Validation

All test commands use `BUN_OPTIONS=--install=fallback`. The source command runs in the exact candidate. The base commands run in the surviving publication checkout.

| Command | Result |
|---|---|
| bun test source-recovery.test.ts repair.test.ts inspect.test.ts recovery.test.ts inspection-blockers.test.ts phase-dispatch.test.ts receipt-diagnostics.test.ts, all under mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts | 152 pass, 0 fail, 1,584 assertions |
| bun test recovery.test.ts session-actions.test.ts inspection-blockers.test.ts phase-dispatch.test.ts, under the canonical mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts | 77 pass, 0 fail, 275 assertions |
| bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts --test-name-pattern 'parent operator approvals\|active receipts\|branch-only and ambiguous\|checksum-bound history supplements\|historical v1 finish\|blocked CLI workflows' | 6 pass, 0 fail, 106 assertions |
| bun run workflows/worktree-receipt-recovery-05-worktree/artifacts/snapshots/review-0036-base-gate-repro.ts | Exit 0, three counterexamples reproduced |
| Installed skill-contracts router validate --skill installed worktree skill | Exit 0, all declarations resolve |
| Git source identity, cleanliness, ancestry, and pinned-base equality checks | Exact candidate remains clean and unchanged |

The integration check remains the complete seven-file argv from the authorized phase start. The result retains that argv without abbreviation. Full emitted logs and checksum metadata accompany the result.

## Named acceptance coverage

All cases below ran in source-recovery.test.ts as part of the 152 passing tests.

| Acceptance or edge | Executed case |
|---|---|
| Moved dirty source | Worktrunk locates a moved dirty source and approved repair preserves its changes and history |
| Removed recreation | Worktrunk recreates removed committed source and inspection consumes append-only recreation proof |
| Ambiguous candidates | multiple real Worktrunk candidates block selection without cwd fallback or repair append |
| Absent, lost, or unknown uncommitted evidence | lost, unknown and absent retained source never recover from a commit alone |
| Historical aliases and traversal | historical destinations, physical aliases, lexical/physical traversal, one effective destination, dangling/unreadable ancestors |
| Ancestor source objects | recreated snapshot repairs ancestor start A and implementation B without changing their identities |
| Changed approval or source | changed workflow-root/source-head/approval, plus recreated head/tracked/untracked changes |
| Moved/recreated source-root continuity | approved relocated/recreated source-root history normalizes only the effective root and rejects replacement checkout |
| Unrelated root and replacement rejection | historical recovered-source/unrelated-linked-checkout roots, reoccupied historical paths, and replacement checkout cases |
| Real CLI and stale registration | actual recovery CLI and physically removed checkout with stale Worktrunk registration |

Repair and inspection tests also cover retained immutable proof after cleanup, exact source transitions, and publication safeguards. No repository-wide suite ran.

## Coordination and verification limits

The supplied review-coordination-0036.json reports no hard blockers and no proposed reservations. It also reports incomplete inventory, stale linked copies, unknown ownership, and unrelated goal-event diagnostics. These observations do not establish global exclusivity. The explicit phase handoff identifies the live coordinator and preserves unrelated sessions, dirty UI files, the original source, and the sparse partial checkout. This worker does not mutate those resources.

The inspector reports valid history and the exact clean candidate. Its ownership remains unknown, so its retry recommendation still requires scoped approval. The assigned dispatch worker authorization supplies this phase authority. It does not authorize another phase or bypass a workflow gate.

A prior records.test.ts:281 failure concerns legacy ticket stamping and canonical-path identity. That code equals the pinned base. This review preserves the failure as an unrelated limit and does not fix or rerun it. LSP references were partial. No broad typecheck success is claimed.

One exploratory base-inspection filter matched zero tests. It established no acceptance result. The corrected six-case filter passed. The final retained reproducer passed after its missing-start fixture retained the normal cross-phase attempt counter. No product source changed.

## Reviewer identity and lifecycle

Both axes used fresh verified depth-2 OMP 19.7.0 sessions. Their released and live acceptance probes match openai-codex/gpt-6.1-sol at revision 1. Each axis has its own typed target and immutable acknowledgement.

| Axis | Run | Session | Pane | Final shutdown |
|---|---|---|---|---|
| Standards | 681e202d-56a8-4fd4-a81b-36108d562d86 | 01a2b643-d017-701e-ba6f-c175f96a1751 | 18674517803010 | Confirmed |
| Spec | e64bf952-bd58-4b5b-8485-a2b6c9569873 | 01a2b643-d010-756a-a690-732ab2ce0c00 | 18678812770306 | Confirmed |

The worker observed resources before pane closure. Eight run-tagged language-server nodes survived normal closure and a bounded exit wait. The operator and coordinator explicitly approved TERM for those exact PIDs. Fresh boot, start-time, and run-tag checks preceded pidfd-bound signals. Both final resource reports show every registered identity stopped. No unrelated process changed.

The complete model, transport, acknowledgement, resource, and cleanup metadata remains in artifacts/snapshots/review-0036-axis-handoffs.json. This worker does not acknowledge or close its own assigned phase run.

## Publication boundary

This worker writes one immutable review body and one typed phase result. It does not update tracker comments or projections. It does not commit, merge, push, remove source, acknowledge its own result, or close its own pane. The coordinator owns independent result validation, worker closure, and all later decisions. No finish dispatch is authorized while BASE-1 or BASE-2 remains blocking.

Timestamp: 2026-12-27T10:05:21.765Z.
