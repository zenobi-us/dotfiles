# Playbook: review

Review a worktree in a fresh agent session.

Read [Phase dispatch](../dispatch.md) first. The dispatcher freezes the target and prepares the start and handoff. The authorized worker reviews that target and publishes its review artifact and single typed result. It skips dispatcher launch, acknowledgement, tracker mutation, and closure.

The reviewer MUST use a new pane or tab. It MUST NOT reuse the implementation or fixer session.

## Inspect and recover first

Resolve the canonical ticket and absolute installed `WORKTREE_SKILL_ROOT`. From the repository or surviving base worktree run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" <canonical-ticket-ref> --json
```

Follow the shared decision and execution gates in `references/receipts.md` before the normal process below. This command recovers its own interrupted attempt. Inspection is read-only; the playbook performs any authorized reconciliation or retry. If a different action is recommended, dispatch that playbook rather than bypassing its gates. Observe active owners, check reservations and ownership, obtain required scoped takeover approval, and never auto-kill a session. Append recovery provenance; preserve prior receipts and partial source.

## Preconditions

- Read `references/receipts.md`.
- Resolve the canonical ticket `ref` and backend with the ticket skill. Cross-check
  the workflow record.
- Use Worktrunk, the `code-review` skill, and the `muxerContract` and
  `agentContract` resolved by the `muxer-subagents` skill.
- Use the designated surviving context checkout, normally the base checkout, for repository-backed tracker and workflow publication. Run shared-context there and retain its absolute checkout path, route table, alignment root, workflow store, and reference. Verify that this checkout and the source worktree resolve to the same real Git common directory. Preserve shared-store routes; the source checkout is not the workflow publication root.
- Follow `ALIGNMENT-ROOT.md`. Resolve the workflow root with
  `shared-context resolve workflow --id <ticket-id>`.
- Store one review artifact at
  `artifacts/reviews/review-<review-receipt-id>.md`. Never copy its body into the
  tracker, chat, or another directory.

## Preconditions that block the review

Reject the request when any of these conditions is true:

- The ticket, source branch, or worktree is unknown.
- No valid implementation/fix evidence establishes a clean review target. A valid child result missing parent completion must be reconciled first, not rejected solely for the missing completion.
- An agent session for the worktree is still active.
- The source branch changed after the review handoff was created and no new handoff was made.

## Process

1. Resolve the ticket and workflow root. Reconcile a valid review result and artifact missing parent completion without rerunning the reviewer. For an abandoned review or missing/unusable result/artifact, start a fresh review attempt after liveness/ownership checks. Never reuse the earlier reviewer session or invent its verdict. Both prior SUCCESS and FAILURE become stale when source commit/tree changes; review the current clean target again.
2. Read the latest implementation or fix receipt, the latest draft under
   `artifacts/snapshots/`, the ticket, context, ADRs, and agent instructions.
3. Resolve the source branch, base branch, worktree path, and current source commit.
   Before freezing the target or launching the reviewer, recheck active streams across every initiative:

   ```sh
   "$WORKTREE_SKILL_ROOT/scripts/coordination.ts" <canonical-ticket-ref> --json \
     --scope <reviewed-repository-relative-path>
   ```

   Repeat `--scope` for the actual reviewed files or directories. Apply [Concurrent work streams](../concurrency.md) and the CLI interpretation in [Cross-initiative coordination](start.md#cross-initiative-coordination). Include the assessment and authoritative input references in the review handoff.
   Inspect the proposed ticket's owners, ownership, source observations, and receipt references, including linked-checkout owners without goal reservations. Reconcile liveness and uncertain ownership before a new review dispatch; empty reservations do not establish an unowned workspace.
4. Freeze the review target to the current source commit and tree. Resolve the current base branch to its exact commit SHA as `review_base_commit`. Record these identities in the review handoff; later base movement does not change the frozen source.
5. Prepare a new review phase-start context and outcome with a new attempt ID. The shared dispatch command publishes it once before launch. Never overwrite an earlier receipt.
6. Write a temporary review handoff containing:
   - ticket `ref` and backend;
   - source and base branches;
   - absolute worktree path;
   - frozen source commit and tree;
   - `review_base_commit`: the exact observed base commit SHA;
   - `changed_scope`: an array of reviewed repository-relative paths;
   - `affected_contracts`: an array of interface, schema, dependency, generated-output, or resource contract names; use `[]` only when none apply;
   - `integration_checks`: a non-empty array of `{argv: string[]}` commands selected from actual repository checks and ticket acceptance criteria;
   - implementation or fix receipt path;
   - draft PR snapshot path;
   - workflow store and reference;
   - absolute designated context checkout path and its resolved context route table;
   - relevant ADRs and validation commands;
   - exact review artifact path;
   - review receipt path.
7. Use `dispatch.ts launch` with the prepared start, standard review handoff, exact live caller identity, and verified worker version. The shared boundary binds phase policy to the actual fresh reviewer. Retain its delivery context and assigned result target. Do not send input to the previous session.
8. Require the reviewer to write its phase-result with `"$WORKTREE_SKILL_ROOT/scripts/write-result.ts" --repository <absolute-designated-context-checkout> --phase-context <phase-context.json> --input <outcome.json>`, following `references/receipts.md`. This writes authoritative YAML and delivers the parent result in one operation. Resolve publication through the supplied context checkout, not the review source cwd; keep all publication writes outside the frozen source. Do not launch the agent a second time.
   Its v4 review result MUST record `review_base_commit`, `changed_scope`, `affected_contracts`, and `integration_checks` under those exact names. Require explicit changed paths; an empty `changed_scope` is appropriate only for a metadata-only source review. Require at least one real integration check with a non-empty executable/argument array. Keep source commit/tree exact and include the affected producer/consumer contracts in the review artifact.
9. Wait through the muxer contract. Read the assigned transport result through result-delivery. Validate the authoritative receipt and artifact independently before acknowledgement. Do not extract JSON from pane output.
10. Verify that the reviewer created one immutable phase-result receipt and one
    review artifact. The artifact MUST identify the frozen source commit.
11. Make sure that the reviewer did not change the source tree. If the tree changed, create a failed phase-complete receipt and stop.
12. Run the smallest validation command that proves the reviewed work passes. Record the command and result in the review receipt.
13. Use `SUCCESS` when no blocking findings remain. Use `FAILURE` when any blocking finding remains.
14. Ask the ticket skill to append the verdict, reviewed commit, timestamp, and
    review artifact link to the ticket. Do not copy the review body.
15. Follow the shared parent closure procedure. Close only the review pane and confirm owned resource shutdown. Keep the worktree workspace.
16. Use `dispatch.ts accept` to validate again, retain shutdown evidence, publish the result-bound completion, and acknowledge. Regenerate the manifest and projections without dropping earlier reviews.

Require compact finding metadata in the v4 receipt and full findings only in the immutable review artifact. Record `blocking_finding_ids` and `non_blocking_finding_ids` as separate receipt metadata that classifies every finding exactly once. Preserve priority severity independently; medium or P2 does not itself mean blocking. These arrays support later selected fixes and retrospectives without changing the review verdict. Record its SHA-256, byte count and media type in `outputs`. Follow the bounded-content rules in `references/receipts.md`; do not duplicate the artifact body.

## Review requirements

Review the ticket requirements, repository standards, recorded validation, actual diff from `review_base_commit` to the frozen source, and every relevant ADR. Use the recorded commit identities, not a base branch name that can advance during review.

Apply [Concurrent work streams](../concurrency.md) to the frozen source and record the observed review-base identity separately. Include cross-initiative interface/resource hazards and required integration checks in the review artifact. Base-only movement does not change the frozen source; source commit/tree changes require a fresh review.

The reviewer MUST NOT modify source files, tests, configuration, generated files, or workflow state outside the review receipt and review artifact.

For every blocking finding, record:

```md
{ADR id} {ADR name} : {violation description}

  - [filename:lineno] {specific finding}
```

Use `NO ADR` when no ADR applies. State why the finding blocks completion.

## Output

```md
## Verdict
{SUCCESS or FAILURE only for a usable validated review; otherwise failed/blocked/unavailable with reason}

## Scope
{ticket, branch, base branch, and frozen source commit}

## Findings
- {blocking finding, or "None"}

## Validation
- {command}: {result}

## Review artifact
{new immutable path, or unavailable with reason}

## Review receipt
{new immutable receipt path, or unavailable with reason}

## Next step
{Next action and reason from fresh shared inspection after recording the outcome. Recommend fix only for current usable FAILURE findings, or finish/submit only for current clean SUCCESS. For failed, blocked, or unavailable results, report the inspected recovery/observation requirement instead.}
```

## Generated receipt identity

Use `references/receipts.md` to prepare `worktree-phase-context/v2` before each parent or child write. Pass `--phase-context <phase-context.json>` to `scripts/write-result.ts`. Supply only outcomes and evidence through `--input`; do not copy the receipt envelope.

Bind the context to the canonical ticket, resolved workflow ID, existing parent receipt, verified source worktree and current session. For child results, include the assigned run ID and operation ID in the session. Keep the source path separate from execution cwd and the publication checkout. Parent completion preserves the child result identity. Review, submit and finish preserve the frozen reviewed commit and tree; implementation and fix observe the new committed source. Retain the source identity after finish removes the worktree. Reject changed identity before publication or delivery.
