# Playbook: finish

Integrate reviewed work onto the current base, publish it and close its ticket. Recover an interrupted finish without repeating verified operations.

Read [Phase dispatch](../dispatch.md) first. The dispatcher preserves approval and integration policy, prepares the start and exact removal authorization, and launches a fresh finish worker from the surviving context checkout. Keep source identity separate from execution cwd. The authorized worker performs only remaining finish operations and checkpoints, then publishes one typed result. The parent validates actual effects, closes the worker, confirms shutdown, and acknowledges. Direct integration does not require submit.

## Inspect and recover first

Read `references/receipts.md` and `references/concurrency.md`. Resolve the canonical ticket, absolute installed `WORKTREE_SKILL_ROOT`, tracker backend and workflow store. Follow `ALIGNMENT-ROOT.md`. From the repository or surviving base checkout run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" <canonical-ticket-ref> --json
```

Use the shared recovery decision. Observe active owners and reservations. Obtain scoped takeover approval where required. Inspection does not authorize mutation or terminate processes. If remote verification is unavailable because its observed commit is absent locally, fetch the named remote branch explicitly and inspect again. Do not repeat integration to recover missing objects.

## Preconditions

- Read the immutable review, implementation/fix and finish receipts. Projections locate records but do not establish state.
- For new integration, require an independent `SUCCESS` review covering the exact clean source commit/tree, with a validated parent completion and source-bound artifact.
- Use the ticket, commit, Worktrunk and applicable review skills. Resolve shared-context paths independently for workflow and evidence.
- Apply the concurrency contract across all initiatives. Confirm direct prerequisites and assess base changes against affected contracts. Independent base advancement does not invalidate the source review.
- Confirm prior phase-owned resource shutdown through muxer-subagents. The finish worker runs in the surviving context checkout; it does not have to stop itself before authorized source cleanup. Its dispatcher verifies final worker shutdown after result delivery. Preserve unknown, unrelated, and other initiatives' processes.
- Preserve unrelated source and tracker changes. A dirty shared base that cannot be safely integrated requires isolation or operator direction, not a discard or stash.

## Reconcile before acting

1. Inspect actual local Git, remote branch, tracker, worktree and muxer state. A failed receipt does not prove that its operation had no effect.
2. Verify prior integration using its recorded method, frozen inputs, expected tree and actual parents. V1 retains its single-parent squash contract. V2 uses the selected integration method.
3. If current evidence verifies a terminal `FINISHED` receipt, return that result without further mutation.
4. If integration already exists, preserve its mapping and resume at validation, publication, tracker completion or cleanup. Never create another merge merely because the source workspace was removed or the remote tip advanced.
5. Prepare a v4 attempt linked to prior receipts. The dispatcher uses `dispatch.ts launch` once. The worker verifies its assigned authorization and records only independently verified remaining operations. Use `scripts/write-result.ts --parent-event` for checkpoints; only the final result consumes delivery. Preserve every prior event.

## Execute only the remaining operations

1. **Prepare.** Synchronise the accepted base without discarding unrelated changes or rewriting published history. Run the repository-wide coordination check. Follow `references/concurrency.md` to prepare a candidate from the exact reviewed source and current base. Store the plan, checks, assessment and commit message as versioned workflow snapshots. Append `prepared` with the review reference, method, base, source, expected tree and remote.
2. **Validate, integrate and publish.** For direct policy, run `scripts/integration.ts apply` with the plan, source workspace, checks, message and explicit remote/ref. For pull-request policy, use the hosted path below and stop this sequence while its PR remains pending. The helper reserves integration per shared Git directory and target branch, creates an isolated candidate, validates it, rechecks inputs and advances the base through Worktrunk. It leaves the reviewed source unchanged. Use repository-selected merge or squash policy, not a universal single-parent requirement. Keep the candidate and source workspaces until publication and ticket completion are verified.
3. **Record actual boundaries.** Append `merged` with the actual commit, parents, tree, candidate identity and validation results. Verify remote reachability and append `pushed`. If the helper failed after integration or push, inspect actual state and recover the missing checkpoints; do not infer that no mutation occurred. Validation failures preserve the candidate and its evidence.
4. **Handle advancement.** A changed source requires review of the changed source. An advanced base requires a new candidate, compatibility assessment and integration checks, not automatic full source re-review. A rejected non-force push requires publication reconciliation. Preserve prior attempts and independently verify each boundary. Product-code conflict resolution requires a reviewed resolved source candidate as specified in the concurrency contract.
5. **Complete the ticket.** Verify source review, candidate-bound checks and remote publication. Use the ticket skill for only the missing completion/publication operations. If already completed, verify its evidence. Append `ticket_completed` after backend publication succeeds. Remote advancement during a tracker push is a tracker-publication problem, not permission to repeat product integration.
6. **Clean up.** Recheck publication and tracker completion. Use muxer-subagents to verify phase-owned resources have stopped. Close only recorded source/candidate workspaces, not another initiative's workspace or a reused workspace. Use `cleanup-merged` for each recorded branch with `--min-age=0s`; verified integration and completed publication authorize those named branches only. Keep dirty, busy or refused resources. Record cleanup pending separately from accepted implementation. Append `worktree_removed` only after all required source and candidate resources are verified absent.
7. **Finalize.** Publish exactly one worker phase-result with `FINISHED`, all terminal fields, and complete integration evidence through `write-result.ts` without `--parent-event`. Regenerate projections. On failure publish `FINISH_FAILED` or `blocked`, the last verified checkpoint, failed operation, actual observations, and preserved resource identities. Unknown outcomes use null. Failed cleanup does not reopen reviewed and published acceptance. The dispatcher completes the shared independent validation and resource closure procedure before parent completion and acknowledgement.

## Bound integration evidence before receipt publication

`integration.ts apply` returns execution evidence, not a receipt. Its `validation_results` entries can contain unbounded `output` strings. Never copy those entries directly into a v4 receipt.

Before each checkpoint write, store every check's complete `output` in a new immutable log under the resolved workflow artifacts or separately resolved evidence run. Record each file's stable ref, SHA-256, byte count and media type in `outputs`. Replace the inline `output` with that `ref`; preserve `argv`, `cwd`, `exit_code`, `source_commit` and `source_tree`. Keep the original helper response outside the receipt if needed for recovery. Do not discard failed-check output or truncate it to pass validation.

The writer rejects raw `output`, stdout/stderr, oversized fields and mismatched artifacts before event or transport writes. If extraction or publication fails, preserve the candidate and actual integration/publication state. Reconcile the verified boundary; do not rerun a merge or push merely to obtain smaller output.

## Recovery boundaries

| Verified state | Remaining operation |
| --- | --- |
| Reviewed source unchanged; no integration | Prepare against the current accepted base |
| Candidate validation failed; no integration | Preserve evidence and resolve the failed check |
| PR open or awaiting checks/approval | Preserve source/candidate resources; rerun pull-request with the same plan |
| PR merged; actual-commit validation incomplete | Reuse the merged PR, verify its mapping and rerun checks on the hosted commit |
| Integration exists locally | Validate recorded integration and reconcile publication |
| Integration published; tracker incomplete | Complete and publish tracker state |
| Publication and tracker verified | Recover only remaining resource cleanup |
| Resources removed; terminal record absent | Verify durable evidence and append the terminal receipt |
| Remote tip object unavailable locally | Explicitly fetch the named branch and inspect again |
| Mutation outcome cannot be established | Obtain targeted recovery instructions; preserve records |

A source branch or workspace is required for new integration, not for verification of a prior integration. A matching ticket label or commit message alone is not integration evidence. Later commits on the remote base do not invalidate ancestry evidence.

## Output

Report the canonical ticket, source review, integration commit and method, finish receipt, checks, publication state, tracker state, cleanup state and exact remaining action. Separate accepted implementation from cleanup pending. Do not report `FINISHED` before every required terminal observation is true.

## Generated receipt identity

Use `references/receipts.md` to prepare `worktree-phase-context/v2` before each parent or child write. Pass `--phase-context <phase-context.json>` to `scripts/write-result.ts`. Supply only outcomes and evidence through `--input`; do not copy the receipt envelope.

Bind the context to the canonical ticket, resolved workflow ID, existing parent receipt, verified source worktree and current session. For child results, include the assigned run ID and operation ID in the session. Keep the source path separate from execution cwd and the publication checkout. Parent completion preserves the child result identity. Review, submit and finish preserve the frozen reviewed commit and tree; implementation and fix observe the new committed source. Retain the source identity after finish removes the worktree. Reject changed identity before publication or delivery.

## Pull-request finish and recovery

Before mutation, resolve the active alignment with the installed shared-context CLI from the surviving repository checkout. Read its tracker definition with mq and OKF. `integration-method` selects merge or squash; `integration-via` selects direct or pull-request. Missing fields retain merge/direct. Explicit method conflicts fail. See the concurrency contract for the installed CLI override and standalone-repository boundary.

For pull-request policy, invoke:

```sh
"$WORKTREE_SKILL_ROOT/scripts/integration.ts" pull-request --input <plan.json> --source-workspace <absolute-source-path> --checks <checks.json> --message <message-file> --remote origin --source-branch <reviewed-source-branch>
```

Use GitHub only. GitLab and other hosts fail with an unsupported-host error; never use direct apply or publish as a workaround. The helper publishes only the reviewed source, retains its candidate through Worktrunk and requests the configured hosted integration. It does not push or advance the target directly, force push, bypass approvals, delete remote branches or wait indefinitely.

Before automatic hosted merge, apply the protected test-merge check gate in `references/concurrency.md`. Missing required protection leaves the PR pending with a precise prerequisite. Do not configure or weaken protection as an implicit finish operation. Verify the source workspace again after candidate checks and actual-commit checks. A changed source, branch, repository or publication destination stops completion and preserves resources.

If the result is pending, record the PR URL, number, exact head, base and candidate/source identities. Keep the source and candidate workspaces. Pending has no merged commit and is not target-publication evidence. Do not append merged, pushed, ticket_completed or FINISHED. Resume with the same command and plan after checks or approvals change.

If the host merged, reuse that PR. Fetch and verify its actual merge commit, frozen base, expected tree, selected parents and remote reachability. Run all checks and normal pre-merge hooks on the actual hosted commit, even when only metadata differs from the synthetic candidate. A check failure after merge requires actual-commit validation recovery, not another merge. Preserve the published boundary and all resources.

Copy the verified normal integration mapping plus `integration_via: pull-request` and `pull_request_url`, `pull_request_number`, `pull_request_head`, `pull_request_base`, `pull_request_state: merged`, and `pull_request_merge_commit`. The PR head equals reviewed source; its merge commit equals `merged_commit`. Validation entries must name the actual commit and tree. Extract logs before writing receipts as described above. Local base ancestry is not required for a hosted integration; verified remote reachability remains required.

Before tracker publication and cleanup, synchronize the local accepted base from the verified host-merged result. Fetch the named target branch and prove the actual merge commit remains reachable. In the clean surviving base checkout, require a fast-forward from its current HEAD to the verified remote target and run `git merge --ff-only <verified-remote-tip>`. This accepts an already hosted integration; it does not authorize a direct product merge or target push. Preserve dirty files and unrelated local commits. Never reset, stash or force them. If a clean fast-forward is unavailable, retain resources and report tracker publication and cleanup blocked, not FINISHED. Inspection may still verify a hosted integration while the local base lags. Worktrunk cleanup checks the local default branch, so do not prune against a stale local target.

Only after actual-commit checks, publication, safe local synchronization and tracker completion succeed may local source/candidate cleanup proceed. Keep existing local-only cleanup scope. A pending PR, unexpected head/base/tree/parents, missing remote objects or failed checks preserves resources and reports the exact remaining operation.
