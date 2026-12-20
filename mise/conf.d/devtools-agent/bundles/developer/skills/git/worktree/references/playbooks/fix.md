# Playbook: fix

Fix selected review findings in an existing Worktrunk worktree with a fresh agent session. FAILURE selects blocking findings by default. SUCCESS keeps finish as the default; fix is optional only when current usable findings include non-blocking items.

Read [Phase dispatch](../dispatch.md) first. The dispatcher selects current findings and prepares the start. The authorized worker fixes those findings, runs checks, commits source, writes artifacts, and publishes one typed result. It skips dispatcher launch, acknowledgement, and closure.

The fixer MUST use a new pane or tab. It MUST NOT reuse the implementation or reviewer session.

## Inspect and recover first

Resolve the canonical ticket and absolute installed `WORKTREE_SKILL_ROOT`. From the repository or surviving base worktree run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" <canonical-ticket-ref> --json
```

Follow the shared decision and execution gates in `references/receipts.md` before the normal process below. This command recovers its own interrupted attempt. Inspection is read-only; the playbook performs any authorized reconciliation or retry. If a different action is recommended, dispatch that playbook rather than bypassing its gates. Observe active owners, check reservations and ownership, obtain required scoped takeover approval, and never auto-kill a session. Append recovery provenance; preserve prior receipts and partial source.

## Preconditions

- Read `references/receipts.md`.
- Resolve the canonical ticket `ref` and backend with the ticket skill.
- Use Worktrunk, the applicable engineering skill, and the `muxerContract` and
  `agentContract` resolved by the `muxer-subagents` skill.
- Run the shared-context CLI from the source repository. Record its route table
  and alignment root.
- Follow `ALIGNMENT-ROOT.md`. Resolve the workflow root with
  `shared-context resolve workflow --id <ticket-id>`.
- For a new fix, require current persisted SUCCESS or FAILURE findings and their usable source-bound review artifact. Keep the original verdict and severity. If source changed since that verdict, use fresh review instead. For authorized partial-fix takeover, require the prior authorized selection, consumed findings, and partial source; preserve dirty changes and existing approval.
- Verify that the source worktree and branch still exist.
- Confirm that the current source branch matches the `source_branch` recorded in the consumed review receipt. Reject the fix on mismatch.

## Process

1. Reconcile an existing valid fix result missing parent completion without rerunning. For authorized takeover with missing/unusable result, preserve partial source (including dirty changes), pass its provenance and remaining findings to a fresh fixer in the existing worktree, and append a new attempt. If findings/source cannot be traced, follow the shared decision back to review rather than apply stale findings. Read the latest immutable review artifact under `artifacts/reviews/` and its
   receipt. Read the implementation receipt, latest draft under
   `artifacts/snapshots/`, ticket, context, ADRs, and agent instructions.
2. Confirm that the current source branch matches the branch recorded in the consumed review receipt. Stop on mismatch.
3. Select blocking findings by default on FAILURE. Add non-blocking findings only with explicit user authorization for selected IDs from this exact review and source. A clear request for previously enumerated findings counts; do not ask again. On SUCCESS, require a nonempty authorized selection. Preserve finding IDs, severity, ADR references, files, lines, and validation commands.
4. Record the current source commit and tree. Prepare a new fix phase-start context with the latest lifecycle event as its parent, including a later completion or approval. Consume the exact review separately in inputs; do not parent backward to hide later events. The shared dispatch command writes the start once.
5. Write a temporary fix handoff containing the source worktree, source and
   base branches, current source commit, workflow store and reference, selected
   engineering skill, exact consumed review and artifact references, authorized selection, unselected findings, and expected validation.
6. Use `dispatch.ts launch` with the prepared start, fix handoff, exact live caller identity, and verified worker version. It binds policy and opens a fresh verified fixer. Retain its delivery context and assigned result target. Do not send text to the prior session.
7. Require the fixer to write its phase-result through `scripts/write-result.ts`, following `references/receipts.md`. This writes the authoritative YAML event and delivers the same object without a second reporting call. Do not launch it a second time.
8. Wait through the muxer contract. Read the assigned result through result-delivery, then validate the authoritative receipt, source and artifacts. Acknowledge only after domain checks. No completion marker is required.
9. If the fixer is blocked, fails validation, or has no usable durable result, append an accurate failed/blocked fix phase-complete receipt and preserve the worktree and partial source. A process signal or transport reference is not proof. Do not start review until a valid clean implementation/fix target is established.
10. If the fixer succeeds, verify the immutable fix phase-result receipt, the
    new source commit, the new draft snapshot under `artifacts/snapshots/`, and
    the regenerated manifest and projections.
11. Close the fixer pane and verify phase-owned resource shutdown through muxer-subagents. Preserve unknown and unrelated processes. Keep the worktree available.
12. Use `dispatch.ts accept` to validate again, retain confirmed shutdown evidence, publish the fix-result-bound completion, and acknowledge. Unresolved resources remain cleanup pending and block another launch.
13. Regenerate the manifest and workflow projections. Inspect the recorded outcome afresh and report its next action and reason. A valid clean fix result requires fresh review because source changed; a failed, blocked, or missing result requires the inspected recovery/observation action instead.

## Authorized selection and result

Use extensible metadata on `worktree-receipt/v4`; no new receipt version or history conversion is required. Supply `fix_selection` in the launch outcome:

```json
{
  "review_ref": "workflows/T-1/events/review-result.yaml",
  "source_commit": "<reviewed commit>",
  "source_tree": "<reviewed tree>",
  "source_branch": "feature/T-1",
  "selected_finding_ids": ["N-1"],
  "authorization": "Fix previously enumerated N-1."
}
```

Dispatch validates persisted findings, current source, and authorization before policy capture or launch. It rejects duplicate or unknown IDs, empty selections, missing evidence, stale source, and mismatched review references. Handoff text alone grants no scope. FAILURE always adds its blocking IDs; only the selected non-blocking IDs join them. Existing legacy blocking-only FAILURE handoffs remain readable without migration.

The persisted selection also records `review_verdict`, `optional_finding_ids`, `unselected_finding_ids`, and `consumed_refs`. These fields bind the original review and its exact artifact references. Keep the complete selection in the start, worker handoff, result, and parent completion. List checksum-bound artifacts and the review receipt in `inputs`; record `consumed_review_receipts` separately.

The result partitions `selected_finding_ids` into `resolved_finding_ids` and `unresolved_finding_ids`. Each selected ID occurs in exactly one list. Keep unselected IDs separate; unselected does not mean unresolved or resolved. A completed fix has no unresolved selected IDs. Blocked and failed results preserve partial source and their unresolved IDs. If a result is missing, trace the selection through its fix ancestors. A takeover reuses that exact prior selection and approval without another findings confirmation; separate ownership approval still applies. Every successful fix returns to fresh review, even when the source review was SUCCESS.

Priority severity does not decide whether a finding blocks integration. Use persisted `blocking_finding_ids` and `non_blocking_finding_ids` that classify every finding exactly once, explicit historical blocking flags, or role labels such as blocking and non-blocking. A SUCCESS verdict establishes that otherwise unclassified findings are non-blocking, including medium or P2 advisories. Preserve original severity. For FAILURE, unknown classifications cannot authorize optional work. Legacy blocking-only handoffs remain compatible; do not rewrite immutable reviews to add classification metadata.

## Finish recovery has priority

A prior finish attempt is not permission to mutate source. Missing or null integration mapping and self-reported `pushed: false` do not prove pre-integration. The current owning inspector cannot prove both pre-integration and no active publication for an uncertain failed finish. Keep finish reconciliation first. Preserve integrated, published, pending-PR, cleanup-pending, and uncertain boundaries; optional selection cannot bypass them. A later review does not hide a prior unresolved finish. Use the existing independent finish recovery procedure before selecting source changes.

## Fix receipt requirements

The fix receipt MUST record:

- consumed review receipt references and exact artifact inputs;
- authorized selected and unselected finding IDs, original verdict, and source-bound approval;
- resolved and unresolved finding IDs;
- changed files;
- validation results;
- the new source commit and tree;
- the draft snapshot and projection paths;
- agent and pane or session identifier;
- the caller's run and operation identities when dispatched through typed delivery.

## Output

Report the source branch, worktree path, fixer agent, workspace path, pane or session identifier, fix receipt, draft snapshot, projection paths, handoff path, validation result, delivery acknowledgement, pane close result, and the next action and reason from fresh shared inspection. Report `review <ticket-id>` only for a valid clean fix result, not for failed, blocked, or missing results.

## Generated receipt identity

Use `references/receipts.md` to prepare `worktree-phase-context/v2` before each parent or child write. Pass `--phase-context <phase-context.json>` to `scripts/write-result.ts`. Supply only outcomes and evidence through `--input`; do not copy the receipt envelope.

Bind the context to the canonical ticket, resolved workflow ID, existing parent receipt, verified source worktree and current session. For child results, include the assigned run ID and operation ID in the session. Keep the source path separate from execution cwd and the publication checkout. Parent completion preserves the child result identity. Review, submit and finish preserve the frozen reviewed commit and tree; implementation and fix observe the new committed source. Retain the source identity after finish removes the worktree. Reject changed identity before publication or delivery.
