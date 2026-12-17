# Phase dispatch

Use this boundary for `start`, `review`, `fix`, `submit`, and `finish`. Resolve `WORKTREE_SKILL_ROOT` to the installed worktree skill directory. Run its absolute scripts from the designated surviving context checkout. The dispatcher retains coordination. Each authorized worker executes one phase.

## Dispatcher

1. Read the selected phase playbook. Resolve the canonical ticket and context routes. Inspect recovery, ownership, reservations, blockers, source, review, and required approvals. Perform the playbook's preparation before launch. A launch command is not approval to claim, integrate, push, complete a ticket, or remove resources.
2. For an active worker, observe its recorded run through muxer-subagents. For an existing valid result, validate and reconcile it without launch. For an interrupted submit or finish without a usable result, inspect actual Git, remote, PR, tracker, and cleanup effects. Record scoped `recovery_authorization` and non-empty `recovery_remaining_operations` before a fresh worker may execute only those operations. Preserve unknown effects and live owners.
3. Keep `tasks`, goal preparation, and goal coordination in this caller. Before each goal-owned mutating attempt, persist its reservation and consume its dispatch allowance. A fix also consumes its fix allowance. Pass `goal_run_id` and `goal_dispatch_ref` in the phase context. A failed launch still consumes that reservation. Preserve prior token accounting and outstanding reservations across recovery. A worker cannot reserve or launch the next phase.
4. Resolve and read the muxer and agent contracts. Capture the exact live caller identity from runtime context, not environment defaults. Prepare a `worktree-phase-context/v2` phase-start context and an outcome file. Use a new safe receipt ID and attempt. Retain approval, coordination, reservation, source, and recovery evidence. Do not publish the phase start separately: `dispatch.ts launch` writes it once.
5. Prepare the standard phase handoff as a text file. Include the canonical ticket/backend, source worktree/branch/base and frozen commit/tree where required, designated context checkout and routes, consumed receipts, requirements, checks, phase-specific artifacts, and result requirements. For finish, retain the exact removal authorization and its metadata in the start outcome before launch. Run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/dispatch.ts" launch \
  --repository <absolute-surviving-context-checkout> \
  --phase-context <start-context.json> --input <start-outcome.json> \
  --handoff <standard-handoff.txt> --caller '<live-runtime-identity-json>' \
  --muxer <resolved-muxer> --agent <selected-agent> --worker-version <verified-version>
```

`launch` inspects again, resolves policy once from the designated context, probes the caller under the policy verification opt-in, and retains one immutable launch-policy snapshot. It binds a unique `authorized_operation_id` to the durable start, then invokes the verified muxer launcher with the same effective selection and instructions. Defaults precede phase instructions. Standard requirements retain priority over both. There is no unverified launch or model fallback. Lifecycle verification is a weaker, recorded check that applies only to an agent that the policy opts in, as described in [Phase policy](configuration.md#model-verification).

For an explorer action, read canonical tickets, workflow state, routes, and policy from the surviving main checkout identified by Worktrunk. Verify its real Git common directory against the initiating checkout. A source-checkout explorer must not use source-branch tracker or policy copies. If this context is unavailable or ambiguous, block preparation. Keep the initiating chat as coordinator. Preserve its active model and exact runtime identity. Write the confirmed policy object to a unique temporary JSON file. Pass it as `--confirmation <file>` to `dispatch.ts launch`. The launch checks current canonical routes, policy bytes, phase selection, caller activation, and selection revision before writing a start or creating a worker. A mismatch requires fresh explorer confirmation; do not omit or rewrite the confirmed object. Host-chat creation alone does not launch a phase worker.

Every launch allocates a new run and process/session. `start`, `review`, `fix`, and `submit` use the source worktree. `finish` uses the surviving context checkout. Source identity remains the recorded source, not execution cwd. Save the returned `muxer-spawn/v2` context, result target, run, operation, and selection evidence. If launch fails after allocation, inspect its retained run before retrying. Never send another phase into that pane.

## Initial start preparation

For an initial `start/begin` with no prior receipts or source, prepare the phase-start context before claiming the ticket or creating its worktree. Set `parent_receipt: null`. Supply the planned absolute source path, new branch, base branch, and selected base commit/tree. Bind this preparation to the live caller:

```sh
"$WORKTREE_SKILL_ROOT/scripts/dispatch.ts" prepare-start \
  --repository <absolute-surviving-context-checkout> \
  --phase-context <start-context.json> --caller '<live-runtime-identity-json>'
```

Retain the returned checksum-bound snapshot in the start outcome inputs and set `initial_preparation_ref` to its ref. Then claim the ticket and create the new source at the pinned base with Worktrunk. Use the same context and caller for `launch`. The launch recheck accepts only this caller-owned, clean, unchanged preparation. It does not require takeover approval for the new claim/worktree. Unknown pre-existing source, changed caller/source, active ownership, and missing preparation keep the normal recovery gates. Preparation captures no policy and starts no worker.

## Authorized worker

A child role, run identity, or depth value alone does not authorize work. The released handoff names one phase start and operation. Before phase work, run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/dispatch.ts" worker \
  --repository <absolute-surviving-context-checkout> --id <workflow-id> \
  --start <phase-start-id> --phase <start|review|fix|submit|finish> \
  --runtime '<this-worker-live-runtime-identity-json>' \
  --phase-context <new-result-context.json> --input <new-outcome.json>
```

This command verifies the assigned typed delivery context, operation, phase start, source, released worker activation, live revision, selection, and launch-policy bytes. It probes the released activation and expected revision before validating the live model. The retained release bytes remain unchanged even after their live-evidence freshness interval. It retains the exact released model record as a checksum-bound workflow snapshot. It writes the authorized result context and initial outcome with exclusive writes. Keep their identity and artifact metadata. `start` produces an `implementation` result. Execute only the worker operations in the selected playbook; skip its dispatcher preparation, launch, wait, acknowledgement, and closure steps.

A worker never calls `launch`, starts another phase worker, changes goal accounting, acknowledges its own result, or closes its own pane. If authorization fails, preserve state and report blocked to the caller. Custom instructions cannot change these boundaries.

Run the phase's checks and retain full logs in immutable artifacts. Update the outcome to truthful `completed`, `failed`, or `blocked`; finish uses `FINISHED`, `FINISH_FAILED`, or `blocked`. Keep v4 content bounded. Use the owning `write-result.ts` with the result context and outcome exactly once, without `--parent-event`. It publishes the authoritative result and fills the assigned transport target in one operation. Checkpoints use `--parent-event` and never consume that target. If publication succeeds but delivery fails, recover delivery of those exact bytes; do not repeat work.

Finish must keep its execution cwd outside the removable source. Use only the explicit removal authorization and same-worker checkpoint chain. Preserve the reviewed source identity and verify its retained Git objects through the surviving checkout after removal. Worker process shutdown is the parent's later operation, not a source-cleanup precondition that requires the finish worker to stop itself.

## Parent validation and closure

1. Wait through the muxer contract. A blocked signal is not terminal completion. Read its retained evidence. Validate the assigned transport before closure:

```sh
"$WORKTREE_SKILL_ROOT/scripts/dispatch.ts" validate \
  --repository <absolute-surviving-context-checkout> \
  --delivery-context <saved-assigned-context.json>
```

2. Independently check the authoritative receipt, exact source and parent chain, artifact hashes, review findings, checks, approvals, and actual publication boundaries. Run the smallest consumer-visible check required by the phase. A valid transport, process exit, source removal, or pane closure does not prove domain success.
3. Observe owned resources while the worker is present. Stop owned services through their normal tools, close only its recorded pane through the muxer contract, and observe resources again. Preserve the source workspace except for authorized finish cleanup. Never stop an unrelated or unknown process. Unconfirmed shutdown blocks completion and the next launch; retain acceptance separately.
4. Prepare a parent phase-complete context bound to the exact result source, attempt, status, goal reservation, and parent receipt. Include phase-specific terminal finish evidence when applicable. Run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/dispatch.ts" accept \
  --repository <absolute-surviving-context-checkout> \
  --delivery-context <saved-assigned-context.json> \
  --phase-context <completion-context.json> --input <completion-outcome.json>
```

`accept` validates again, observes confirmed process shutdown, retains an immutable shutdown snapshot, writes the parent completion, and acknowledges the result hash. A blocked or failed domain result can be validly acknowledged; it remains blocked or failed. Failed or blocked implementation/fix closure preserves dirty partial files and records `source_dirty: true`. The branch, commit, tree, artifacts, and worker shutdown must still match. Successful results and frozen phases require clean source. If the result is missing or unusable, preserve the run and source and append an accurate failed/blocked parent closure with `result_missing: true`. Never invent a child result or acknowledge invalid content.

After completion, regenerate owned views and inspect the next action. A current SUCCESS can go directly to finish under direct integration policy. Submit remains an optional publication route, not a new prerequisite. Reconciliation appends missing parent evidence without a new child or reservation. A genuinely new mutating attempt requires a new reservation, start, run, operation, and worker session.

## Contract ownership

| Boundary | Owner and definition | Validation and compatibility |
| --- | --- | --- |
| Phase authorization and parent/child events | worktree phase-context/v2 and receipt/v4 | Existing context, receipt, source, parent, artifact, and evidence validators; preserve historical bytes |
| Launch policy and selected instructions | worktree launch-policy/v1 | phase-evidence.ts; immutable snapshot from designated context |
| Verified selection, worker activation, run, shutdown | muxer-subagents contracts | Owning parsers and live probes; no copied schema or model fallback |
| Typed final result and acknowledgement | result-delivery/v2 | Owning read/hash/ack; one assigned final slot |
| Goal reservations and accounting | worktree-goal/v2 | Existing caller journal and coordinator gates; no worker-owned scheduler |

The CLI reuses these contracts. Text handoffs are instructions, not a second durable authority. Temporary context/outcome file pairs are inputs to the existing writer, not another result format. No historical record conversion is required.
