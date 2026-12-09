# Recover a squash integration after checkout removal

Use this operation when an operator integrated historical source through squash and removed the original source and publication checkouts.
A new worktree alone does not repair this history.
Do not recreate an old checkout to make its recorded identity appear available.

## Contract boundaries

The worktree skill owns these records:

| Record | Identifier | Validator | Compatibility |
| --- | --- | --- | --- |
| Request | `worktree-squash-recovery-request/v1` | `scripts/squash-repair.ts` | Explicit v1 only |
| Plan | `worktree-squash-recovery-plan/v1` | `scripts/squash-recovery.ts` and `scripts/squash-repair.ts` | Immutable after approval |
| Approval input | `worktree-squash-recovery-approval/v1` | `scripts/squash-repair.ts` | Explicit v1 only |
| Recovery event | `worktree-receipt/v4` with `squash_recovery` | Receipt validators and `scripts/squash-recovery.ts` | Append only |
| Continuation start | `worktree-receipt/v4` with `squash_continuation` | Receipt writer and source-transition validator | Fresh implementation attempt |

The JSON definitions under `references/contracts/` define these records.
There is no conversion of historical receipts.
Diff files are opaque Git output. They do not have a separate record identifier.

## Prepare the recovery

1. Resolve the ticket and workflow through their owning skills.
2. Inspect the current workflow from the surviving publication checkout.
3. Preserve every historical event and available source object.
4. Resolve the old owner and active coordinator reservations through the muxer and concurrency procedures.
5. Create a fresh worktree from the intended target branch through Worktrunk.
6. Keep the continuation worktree clean until the recovery and first start finish.

Resolve `WORKTREE_SKILL_ROOT` to this installed skill directory.
Run the absolute entry point from the surviving publication checkout, not from the new source worktree.

Create a request with the exact canonical ticket reference and historical event references:

```json
{
  "schemaVersion": "worktree-squash-recovery-request/v1",
  "ticket_ref": "tracker/tickets/T-1.md",
  "targets": [
    "workflows/T-1/events/start-0001.yaml",
    "workflows/T-1/events/implementation-0002.yaml",
    "workflows/T-1/events/start-complete-0003.yaml"
  ],
  "source_commit": "<full historical source commit>",
  "integration_commit": "<full squash commit>",
  "target_branch": "main",
  "continuation_worktree": "/absolute/new-source-worktree",
  "liveness": {
    "ownership": "inactive",
    "observed_at": "<current ISO timestamp>",
    "operator": "<operator identity>",
    "evidence": "<observed session and coordinator shutdown evidence>"
  }
}
```

If Git reports multiple merge bases, supply the exact approved `merge_base` in the request.
Do not select a base to hide integration differences.

Replace every example value with observed data.
The `liveness` object is an operator attestation, not automated proof of inactivity.
Active owners and outstanding reservations block apply despite this attestation.
Apply requires a recent observation. Historical inspection retains the accepted observation without an expiry.

Unfinished prerequisites do not block a metadata-only repair. They still block the new implementation start.
Unrelated damaged workflows do not block this repair unless their evidence is necessary to resolve shared ownership or reservations.

## Plan and approve

```sh
"$WORKTREE_SKILL_ROOT/scripts/repair.ts" squash plan request.json > plan.json
```

Planning reads state only. It does not create workflow records, claim a ticket, or grant phase authority.
The plan binds the event inventory, original receipt checksums, Git objects, integration evidence, and continuation source.
The integration commit must be reachable from the intended target branch.
A commit message alone does not prove the integration.

The planner computes an expected integration tree from the historical source and the squash parent.
It compares that tree with the actual integration tree.
If differences or merge conflicts exist, inspect their complete evidence before approval.
Approval covers the exact differences. It does not assert that the two trees are equal.

If the plan has blockers, stop before apply.
If the plan has no blockers, obtain explicit operator approval of its exact `plan_sha256`.
Keep ownership and production authorization separate from approval of historical evidence.

Create an approval input with these fields:

- `schemaVersion`: `worktree-squash-recovery-approval/v1`.
- `plan_sha256`: the exact approved fingerprint.
- `difference_sha256`: the exact `plan.integration.difference.sha256`, including the checksum of an empty difference.
- `authorization`: the operator's explicit approval, including acceptance of recorded integration differences.
- `receipt`: a complete new v4 `operator-approval` envelope with `status: approved` and `attempt: 0`.

Bind the receipt to the canonical ticket, resolved workflow, and approved continuation source.
Set its parent to the unique history tip.
Use the real current parent session identity and a timestamp later than every retained event.
Use the receipt rules for artifact references, checksums, byte counts, and media types.

```sh
"$WORKTREE_SKILL_ROOT/scripts/repair.ts" squash apply plan.json approval.json
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" tracker/tickets/T-1.md --json
```

Apply holds the workflow publication lock and rechecks the exact plan before its exclusive append.
It preserves the approved plan and integration evidence as immutable artifacts.
If state changes after planning, create a new plan and obtain new approval.
Do not bypass a publication lock or repeat a successful append.

## Continue the implementation

A valid recovery marks only the covered historical checkout identities as retired.
It does not change their source commits, trees, paths, statuses, verdicts, or parent links.
A later checkout at a retired path does not inherit that identity.

The next phase is a fresh implementation start, not review or finish.
Use a fresh agent session and the approved continuation worktree.
Set outcome `squash_continuation` to the recovery receipt ID.
Bind the v2 phase context to the exact approved branch, commit, and tree.
The writer rejects a missing marker, a changed source, dirty source, or a reused approval.

Carry unfinished acceptance criteria and blockers into the new attempt.
Do not reuse a historical review verdict or its resolved findings as authority for the new source.
Run the required checks and obtain an independent review after implementation.
Recovery does not authorize production operations, application cutovers, claim transfer, or a new goal dispatch.
