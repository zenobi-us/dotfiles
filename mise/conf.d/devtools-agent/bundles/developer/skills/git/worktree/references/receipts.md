# Worktree receipts

Use receipts as the durable record for every worktree phase. Read [Contract boundaries](contracts.md) for owner definitions, current output, retained handoffs and authorized view upgrades.

New phase executions use `worktree-receipt/v4`. Retained `worktree-receipt/v1`, `worktree-receipt/v2` and `worktree-receipt/v3` events and explicitly authorized v1 envelope repairs keep their original semantics. Preserve original bytes. Mixed parent chains are valid. Read [Concurrent work streams](concurrency.md) before start, review, goal dispatch or finish. It owns cross-initiative coordination and the distinction between source review and integration validation.

Use the absolute installed `scripts/write-result.ts` with `--parent-event --repository <absolute-repository> --phase-context <phase-context.json> --input <outcome.json>` for parent records. Omit `--parent-event` for child results and use the assigned v2 delivery context. Parent writes do not consume child result slots. The writer validates store/source identity and refuses duplicate events. It resolves the configured store root to its physical path for publication, so system aliases such as `/home` work without changing receipt root fields or stable references. Workflow descendants still use no-follow traversal; symlinked event directories and event files remain rejected. Before publishing v2 events, it also checks the parent identity and timestamp. A child result must name its matching phase-start receipt for the same ticket. A successful phase completion must name its matching child result and preserve that result’s source commit, tree, branch and status. Failed launches can close an attempt without a child result.

Strict readers infer source changes from checkout, workspace, branch and base identities, and from commit/tree identities when the phase freezes source. A change requires the exact operator-approved candidate and its approval marker on a fresh review start; omitting the marker cannot bypass validation. Same-source implementation and fix results may advance commit/tree, including partial failed-launch closures. Historical v1 source comparison rules remain unchanged.

Approved source transitions require the original base branch and Git proof that the candidate descends from the original source commit. Recovery and explorer inspection reject unrelated commits and unavailable source objects. Coordination does not execute Git ancestry checks: it reports unverifiable transition evidence and cannot establish valid history. Historical receipt bytes remain unchanged.

The read-only inspector includes per-receipt `diagnostics` in its JSON output. Diagnostics have `ref`, `code`, `severity` and `message` fields. It reports unavailable historical roots, unavailable source objects, inconsistent source trees, parent chronology and completion bindings together. Coordination mode checks envelopes and links without probing source objects. V1 reconciliation differences remain warnings; they do not establish a new successful review or finish. Valid checksum-bound history supplements appear as information, not unresolved defects. A published, ticket-completed finish with failed worktree cleanup reports `cleanup_pending`; it does not authorize another implementation or integration.

Coordinator journal kinds use lowercase underscore-separated names. Noncanonical kinds and timestamps that precede their ancestors make reservations ambiguous. Preserve the original events and obtain authorization before appending a reconciliation.

## Workflow layout

Resolve the absolute installed shared-context skill directory as `SHARED_CONTEXT_SKILL_ROOT`. Run its CLI from the target repository or surviving base worktree.

Resolve the workflow record with:

```sh
"$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve workflow --id <ticket-id> --json
```

Resolve each evidence run separately with:

```sh
"$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve evidence --workflow <ticket-id> --run <run-id> --json
```

Use only:

```text
events/
artifacts/reviews/
artifacts/snapshots/
artifacts/evidence/
projections/
manifest.yaml
```

`events/` is authoritative and append-only. `artifacts/` holds immutable
authored outputs and evidence. `projections/` and `manifest.yaml` are generated
and replaceable. Evidence can use a different store from the workflow. Do not
write workflow state to `.scratch/`, `<ticket>/local/`, the ticket collection, or the source collection.

## Rules

- Create one receipt for every `start`, implementation completion, `review`,
  `fix`, `submit`, and `finish` event.
- The parent playbook MUST create a phase-start receipt before it launches an agent.
- The child agent MUST create one phase-result receipt after it completes its work.
- The parent playbook MUST create one phase-complete receipt after it reads and validates the result receipt.
- Store every receipt under `events/`.
- Never overwrite an event or result receipt.
- Allocate a new receipt ID before every write. Fail when the target path already exists.
- Record the exact source commit and tree that the agent inspected or changed.
- Link each receipt to its parent receipt.
- Treat chat, pane output, and `/tmp` handoffs as transport only. They are not workflow state.
- Treat `manifest.yaml` and `projections/` as generated views. Before an authorized manifest or latest-status update, use the installed `scripts/write-view.ts` command from [Contract boundaries](contracts.md). It upgrades only mutable owned views and preserves rejected inputs.
- Name each review artifact `artifacts/reviews/review-<receipt-id>.md`. A relative artifact `ref` that is not found from the repository root resolves inside the receipt's `workflow.ref` folder.
- Put `verdict` only on the review phase-result receipt. The inspector reads the verdict and artifact from the result that a review phase-complete receipt names as its parent.

## Shared recovery decision

Operator approvals remain provenance, not phase execution. They do not replace the latest phase for recovery, count as review or fix attempts, or require review verdicts and artifacts. Keep their references in recovery inputs.


Every phase command recovers its own interrupted attempt; recovery is not limited to `continue` or `goal`. Resolve the absolute installed `WORKTREE_SKILL_ROOT` and, from the repository or surviving base worktree, run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" <canonical-ticket-ref> --json
```

`"$WORKTREE_SKILL_ROOT/scripts/router.ts" inspect <canonical-ticket-ref> --json` exposes the same read-only entry point. Both consume `scripts/recovery.ts`'s single decision. The decision carries `action`, `mode`, `label`, `reason`, `requiredApproval`, `parentReceipt`, `inputs`, and optional `alternatives`. An absent action is not permission to select an arbitrary phase. Inspection reports a decision; it never performs recovery mutations.

| Mode | Execution rule |
| --- | --- |
| `begin` | Run the recommended phase after its normal preconditions. |
| `reconcile` | Validate the existing child result, artifacts, exact source identities, validation, and shutdown; append the missing parent completion without repeating child work. For finish, reconcile actual integration/publication/cleanup boundaries below. |
| `retry` | A missing or unusable child result is not success. After ownership/liveness checks, run a new attempt, with a fresh reviewer for abandoned or unusable review. |
| `takeover` | Recover incomplete start implementation or traceable partial fix in a fresh session and existing worktree; preserve source, including dirty partial work. |
| `observe` | Observe the active owner/reserved dispatch through the muxer contract; do not launch a duplicate. |
| `blocked` | Report the exact missing, ambiguous, or inconsistent evidence. Broken parent graphs block; missing evidence is not proof that an operation did not occur. |
| `complete` | Verified FINISHED plus current remote/tracker/cleanup evidence proves completion; no new mutation. |

Before any recovery mutation, inspect afresh, verify agent liveness, active goal reservations, ticket/coordinator ownership, and direct blockers. A timeout, idle pane, missing marker, or unknown session is not proof of shutdown. A known live owner must be observed or explicitly handed off. Unknown or different ownership requires explicit, scoped takeover approval, recorded before execution; approval does not authorize a duplicate live session. Never automatically kill an agent. Use the ticket skill for idempotent held claims or consented ownership transfer; `claimed` alone proves neither ownership nor implementation.

A valid result without parent completion is reconciled, not rerun. Missing/unusable result or review artifact requires a new attempt, never an invented successful receipt. Incomplete start selects start takeover; incomplete review selects fresh review retry; incomplete fix selects fix takeover only when findings and partial source are traceable, otherwise fresh review once a valid clean implementation target is established. Source changes after either review verdict select fresh review, not stale fix or finish. Valid implementation/fix selects review. A current clean SUCCESS selects finish by default, with submit as the publication-policy alternative. When source-bound non-blocking findings exist, fix is an opt-in alternative governed by the fix playbook. Keep finish recovery and ownership gates authoritative. A submitted PR, tracker commit, evidence run, or artifact alone does not prove implementation or completion.

For every recovery attempt append provenance to new receipts: consumed receipts and artifacts in `inputs`, prior attempt/parent reference, observed source and session identities, recovery mode/reason, ownership and approval evidence, validation and actual outcomes. Preserve older receipts and partial source. Do not rewrite an abandoned attempt, invent an evidence run, or add recovery frontmatter to tickets. Shared-context resolves locations; it does not prove workflow existence. Recovery never runs storage `init` or `migrate`.

## Initial start classification

Tracker and evidence-only commits do not establish implementation. For an unstarted ticket with no receipts, source commits, or source workspace, offer `Start` after direct prerequisites complete. Run normal ownership and reservation checks during start; unknown ownership alone does not imply takeover.

Source commits or a matching workspace without receipts require inspection and preservation of existing work. A branch without a checked-out workspace also requires inspection. Multiple candidate workspaces block selection until the source is identified. Inventory, commit-history, and source-inspection failures block a new start and retain the specific error.

Graphs show `READY` only for `start` in `begin` mode. Start recovery and takeover remain `BLOCKED`, with the recovery action and reason available in the detail view. Receipt-based recovery and active-owner decisions retain precedence.

## Append-only envelope repair

Generated v1 child results require a retained parent phase-start whose phase matches the result phase; implementation maps to start. Reject mismatches before authoritative event or transport writes. Preserve retained v1 bytes.

New publication requires `--phase-context`. A full v1 child envelope is accepted only when its retained v1 phase-start matches its ticket, workflow, repository, source, attempt, and session identity exactly. A changed child session uses generated context with the assigned live handoff.

For an explicitly authorized v1 repair, pass `--repair-authorization <approval-id>`. First retain an `operator-approval` event with status `approved`, the same ticket, workflow and repository, and `envelope_repair: {receipt_id, sha256}`. The checksum covers the exact UTF-8 input file bytes. The writer requires an existing parent and rejects a changed payload, wrong approval, or missing approval. This option does not authorize a new v1 execution.

An explicitly authorized history repair may restore missing receipts from retained source-worktree or Git records. Create byte-identical copies with exclusive writes; record their source and SHA-256. Preserve every original receipt and parent link.

To supplement a malformed historical envelope, append a normal receipt with a valid parent and current source identity. An authorized repair may retain the historical v1 envelope; do not invent v2 candidate evidence for an old integration. New phase executions use v4. Record `history_repair_reason`, `history_repair_authorization`, and `history_supplements`. List each target in `inputs`. Each supplement contains its root-relative event `ref`, exact original-byte `sha256`, and one or more of:

- `evidence`: the missing `{store, ref}` envelope. It must identify an existing object in the independently resolved evidence store under this workflow. Preserve the recorded evidence; do not invent an execution.
- `normalize_workflow_root: true`: normalize a historical repository-worktree store root to the current workflow store root. The original root must equal the recorded worktree; repository, store and workflow reference must already match.
- `normalize_finish_workspace: true`: normalize only a retained v1 finish whose `workspace_path` equals its parent `repository`, differs from its absolute `worktree`, and whose `source_workspace_path` equals that `worktree`. The effective `workspace_path` becomes `worktree`; original bytes, source identities, session identifiers, outcome and parent links remain unchanged. This does not apply to v2 or other phases.

- `input_refs`: a non-empty list of `{index, ref}` entries. `index` is the zero-based position of an existing input whose `ref` property is absent. Supply only that property; preserve its kind and other metadata. Each `ref` MUST name an existing file inside this workflow's `artifacts/` directory and MUST also appear in the repair receipt's `inputs`. Absolute paths, escaping symlinks, directories, duplicate indices, existing refs (including empty ones), and other entry fields are rejected. This supplies provenance only; it does not establish operator approval or change execution authority.

The inspector validates supplements before constructing the parent graph. Targets must be older event files in this collection. Duplicate targets, changed checksums, missing evidence objects, replacements of existing evidence and other field changes block inspection. Source commit/tree, verdict, status, ticket identity and parent links cannot be supplemented. Raw event fields remain available beside the validated effective receipt view. The supplement holder must itself pass normal receipt validation. A repair is not a new implementation, review verdict, or authorization to take over a live session.

For a terminal v1 finish repair, retain the exact reviewed source commit/tree and source worktree in the appended finish envelope. Record the current repair checkout, commit/tree and session separately in recovery provenance. Reverify the integration mapping, remote reachability, tracker state and source removal before retaining `FINISHED`; do not claim that historical validation ran again. The repair records the current observation of an old integration, not a new finish execution.

### Moved publication checkout

For a moved base checkout, use `relocate_repository: {from, to}` in each checksum-bound history supplement. Append a v4 `operator-approval` with `status: approved`, explicit repair authorization, all target receipts in `inputs`, and a valid parent. Publish it with the installed `scripts/write-result.ts --parent-event --repository <current-checkout> --phase-context <context.json> --input <outcome.json>`.

The old path MUST be absent. Its recorded `repository` and `workflow.root` MUST both equal `from`; `to` MUST equal the current publication checkout. The workflow store and reference MUST remain unchanged. A surviving source worktree MUST share the current checkout's real Git common directory. Its recorded commit/tree MUST exist, and the commit MUST be an ancestor of its current HEAD. A matching remote or copied commit is insufficient.

The supplement changes only effective `repository` and `workflow.root` fields. Preserve original bytes, source paths, commit/tree, timestamps, parent links, status and verdict. The writer validates the repair's parent checksum before publication. Later publication reads the validated effective parent through the inspector.

Reinspect after publication. Require valid history and unchanged original checksums. A relocation approval authorizes neither a new phase nor implementation takeover. If the source worktree is gone or belongs to another Git common directory, stop and recover repository identity first.

### Squash integration after checkout removal

If an operator integrated the source through squash and removed both checkouts, use [Squash recovery](squash-recovery.md).
Do not substitute a new checkout for a historical source path.
The squash recovery operation preserves the original receipt bytes and requires approval of an exact integration plan.
Its approval starts a new implementation attempt. It does not retain an earlier review verdict or establish ticket completion.

### Targeted source path plans

Use the absolute installed `scripts/repair.ts` entry point for a targeted path repair. `plan` reads state only. It does not create workflow directories, approve a phase, change a claim, or apply a historical repair.

```sh
"$WORKTREE_SKILL_ROOT/scripts/repair.ts" plan request.json
"$WORKTREE_SKILL_ROOT/scripts/repair.ts" apply plan.json approval.json
```

Run both commands from the surviving context checkout. Save the complete `plan` JSON output as `plan.json`. The request names the canonical ticket and exact event references:

```json
{
  "ticket_ref": "tracker/tickets/T-1.md",
  "targets": [
    {
      "ref": "workflows/T-1/events/start-1.yaml",
      "source_path": "/absolute/source-worktree",
      "launch_ref": "workflows/T-1/artifacts/snapshots/retained-launch.json",
      "source_ref": "workflows/T-1/artifacts/snapshots/retained-start.yaml"
    }
  ]
}
```

The plan lists original receipt SHA-256 values, original paths, proposed paths, source observations, retained launch checksums, the full event inventory, and remaining blockers. The operator must approve its exact `plan_sha256`. A changed target, launch artifact, event inventory, workflow route, checkout identity, source branch, source HEAD or source tree requires a new plan and new approval. All targets are rechecked before the single immutable append. Apply and the normal receipt writer hold the same exclusive workflow publication lock. Repair keeps final inventory, history-tip, launch/source evidence, and source checks inside that lock through the immutable append. A competing publication either fails on the lock or invalidates the exact approved plan before repair can append. If a process leaves `events/.publication.lock`, inspect its recorded owner before explicitly removing the abandoned lock; no command automatically steals it. Rejection creates no repair receipt and changes no original event.

`approval.json` contains `plan_sha256`, a non-empty `authorization` that records the operator's explicit approval, and `receipt`. Use the v4 envelope for `receipt`, with `event: operator-approval`, `status: approved`, and `attempt: 0`. Name a new receipt ID and the unique current history tip as its parent. Record the current repair session and exact source identity. Use a separate context checkout for publication. List every target, retained launch artifact, and retained source receipt in `inputs`, and the new event in `outputs`. File references require SHA-256, byte count, and media type. Supply a current `created_at` later than all retained events. Approval for a different plan is not valid.

Path corrections change only `worktree` and `workspace_path` in the effective receipt. Both become `source_path`. Existing paths must resolve to that same physical checkout root, or to the recorded parent checkout. Git common-directory identity alone never selects between checkouts. For a parent-checkout mismatch, retain unchanged production muxer `run.json` bytes as `launch_ref` and a retained `worktree-receipt/v1` or `worktree-receipt/v2` phase-start receipt as `source_ref`. The native run must identify the recorded child pane, muxer, agent, and actual checkout through `target` and `cwd`. Validate its UUID `runId`; if the target records `run_id`, they must match. Do not assume the workflow `session_id` equals the muxer run ID. The source receipt must bind the ticket, workflow, repository, branch, base, phase, attempt, and source path to the target or its phase-start parent. Frozen phases require the same commit/tree. Implementation and fix may advance from the retained start commit only when Git proves its tree and ancestry. Keep the original retained record and its provenance; do not invent launch evidence to make a plan pass.

Planning also verifies the source checkout's physical Git directory, common directory, and recorded commit-to-tree mapping. The current source HEAD may have advanced since the historical event. The plan freezes that current observation for apply; it does not replace the event's historical source commit or tree. Aliases of the same checkout need no launch artifact. Missing, unrelated, or ambiguous source paths remain blocked. Moved or removed worktree recovery is a separate operation.

Apply appends a bounded v4 operator receipt with `history_repair_plan_ref`, its fingerprint, authorization, and checksum-bound `history_supplements[].path_correction`. The complete approved plan stays in an immutable JSON artifact under `artifacts/snapshots/`. Each correction retains `original_paths`, `source_path`, the observed `source`, and optional launch/source references and checksums. Inspection accepts retained v2 repair holders without changing their bytes. It validates the plan artifact for new v4 holders. It preserves raw fields, parent links, outcomes, source commits, and verdicts. Later source commits, detached HEAD, and normal worktree removal do not erase a verified historical correction. An existing replacement checkout, a retargeted alias, or changed original, plan, launch, or source receipt bytes still blocks inspection. A repair grants no implementation, takeover, review, or integration authority.

## Partial source closure

A failed or blocked `phase-complete` for start, implementation, or fix can preserve incomplete source when `result_missing: true` names its matching phase-start parent. The writer observes the current commit, tree, and `source_dirty` instead of freezing the launch commit. Keep the source worktree and all partial files. The writer still checks the checkout, branch, repository, attempt, ticket, workflow, and session context.

For these phases, the parent can close a received failed or blocked result with a failed or blocked completion. The completion must name that result as its parent and keep the exact child commit and tree. The writer permits dirty partial source and records `source_dirty` from Git.

Successful completions and review, submit, or finish phases still require a clean checkout and frozen source identities. A missing result never authorizes a successful completion.

## Receipt fields

The writer generates `workflow.store`, `workflow.root`, and `workflow.ref` from the corresponding
fields returned by `"$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve workflow --id <ticket-id> --json`.
`workflow.root` is the store root. It is not the returned `path`, which includes
`workflows/<ticket-id>`. Never substitute the workflow directory for the store root.

Finish runs in the parent session and MAY record `pane_id: null` before or after ticket completion. A phase-start receipt MAY record `pane_id: null`, because the parent writes it before the pane opens. Parent `phase-complete`, `operator-approval`, and `operator-decision-required` receipts MAY record `pane_id: null`, but MUST name a non-empty parent session ID. Operator records identify the parent decision; they do not require a child pane. This does not waive session identity, receipt provenance, or recovery evidence. Child implementation, review, and fix results still require their child pane identity.

For active workflows, `repository` MAY name another existing checkout of the same Git repository. The inspector MUST verify that both checkouts resolve to the same real Git common directory. A matching origin or source commit alone is insufficient. Repository workflow roots may retain the recorded parent repository or source worktree root when both share the current store’s Git common directory. Shared workflow roots must match the independently resolved store. A retained repository-store root MAY name its recorded source worktree when the inspector proves that it shares the current store’s Git common directory. Store and workflow references MUST still match. This permits byte-identical receipt copies in the base checkout while a review target remains frozen. These checks do not normalize or rewrite receipt fields.

Every ticket-phase receipt MUST include:

```yaml
schemaVersion: worktree-receipt/v4
receipt_id: review-0003
workflow_id: GH-42
phase: review
attempt: 1
parent_receipt: implementation-0002

repository: /absolute/path/to/repository
worktree: /absolute/path/to/worktree
source_branch: feature/ABC-123-example
base_branch: main
source_commit: 0123456789abcdef0123456789abcdef01234567
source_tree: 89abcdef0123456789abcdef0123456789abcdef01
created_at: 2026-09-29T12:00:00Z

muxer: herdr-app
workspace_path: /absolute/path/to/worktree
pane_id: 42
agent: pi
session_id: session-id-or-null

ticket:
  backend: github
  id: "42"
  ref: https://github.com/owner/repository/issues/42

workflow:
  store: shared
  root: /resolved/shared/root
  ref: shared://workflows/GH-42

evidence:
  store: repository
  ref: workflows/GH-42/artifacts/evidence/manual-001

ticket_ref: https://github.com/owner/repository/issues/42

inputs:
  - kind: ticket
    ref: https://github.com/owner/repository/issues/42
  - kind: evidence
    ref: workflows/GH-42/artifacts/evidence/manual-001

outputs:
  - kind: receipt
    ref: review-0003

status: completed
```

Every receipt MUST list the durable records it consumed in `inputs`.
Every receipt MUST list the durable records it created in `outputs`.
Temporary handoffs MUST NOT appear as authoritative outputs.

When dispatched by a goal coordinator, every phase handoff and ticket-phase receipt MUST carry `goal_run_id` and `goal_dispatch_ref`. Include the reservation in receipt `inputs`; parent and child phases preserve these fields. A standalone worktree command omits them. Keep the goal run fixed across the receipt chain. Each new phase-start may name its own reserved dispatch; its child result and parent completion must retain that phase dispatch. Reconciliation may link older receipts through a new coordinator event without rewriting those receipts.

When an input or output references an external evidence object, include its
`sha256` checksum with the stable `ref`. V4 file artifacts require a checksum and byte count, including local files. Historical local file evidence does not need a checksum.

Implementation receipts MUST also record changed files, validation results, the implementation summary, and open questions.

Completed v4 review receipts MUST record `verdict: SUCCESS|FAILURE` and compact finding metadata or a finding-manifest reference. The immutable review artifact MUST contain every full finding, including ID, severity, ADR reference, file, line, description, required change, and validation command.

When a blocked or failed review has no usable verdict, omit `verdict`. An explicit verdict MUST be `SUCCESS` or `FAILURE`. A missing verdict does not establish review success.

Fix receipts MUST record the consumed review receipt IDs, resolved finding IDs, unresolved finding IDs, validation results, and the new source commit.

## Bounded receipt content

New v4 receipts are metadata records, not evidence containers. Preserve all v1-v3 historical bytes. Never truncate evidence or rewrite an old event to meet these limits.

| Boundary | Maximum UTF-8 bytes |
| --- | ---: |
| Complete serialized YAML event | 65,536 |
| Complete pretty-printed JSON result | 65,536 |
| Each string value | 2,048 |
| Aggregate narrative text | 8,192 |
| Each field name | 128 |

The writer checks the generated envelope before creating an event or delivering a result. It rejects oversized content with its measured size and an artifact-extraction instruction. It does not auto-extract, truncate, or silently drop fields.

Keep identity, status, source hashes, commands, working directories, exit codes, finding IDs and short outcomes inline. Store full logs, reports, diffs, file contents, review findings, transcripts, snapshots and binary evidence in immutable artifacts. Never embed another receipt, an artifact body, stdout/stderr, base64, or a data URI. Reference prior events instead of copying their chains.

Narrative means string values outside identity and reference envelopes, changed-file/scope/contract lists, integration commands, finding metadata and technical check/integration fields. `scripts/receipt-size.ts` owns the exact field classification. All strings, including metadata, still have the per-string limit. The total event and JSON limits apply to every field.

Validation entries contain `argv`, absolute `cwd`, `exit_code`, `source_commit`, `source_tree`, an optional short `summary`, and an optional artifact `ref`. Put full stdout/stderr in a log artifact. The integration helper’s raw `output` field also belongs in that artifact, never the receipt. Keep source-bound passing integration checks inline; a log reference does not replace them.

V4 review receipts contain the verdict and compact `findings`: `{id, severity, file, line, ref}`. Store each finding's ADR reference, description, required change and validation command in the immutable review artifact. Use `findings_ref` instead of an oversized finding index. A completed review must list its review artifact in `outputs`. Historical v1-v3 reviews keep their original finding requirements.

If the changed-file list exceeds the limits, store it in an immutable JSON manifest under `artifacts/snapshots/`, set `changed_files_ref`, and retain non-empty inline `scope_paths` covering every changed path for coordination. Review `changed_scope` can use covering repository-relative directories; retain the exact file list in the manifest. Keep required integration commands inline.

Every referenced file artifact MUST exist before publication. List it in `inputs` or `outputs` with only `kind`, `ref`, `sha256`, `bytes`, `media_type` and optional `store`. The writer verifies its exact byte count and SHA-256. Use a workflow-relative `artifacts/...` ref or its canonical store ref. For a separately resolved evidence run, use its canonical file ref and matching store. Absolute paths, arbitrary URLs, directories and escaping paths or symlinks are not artifact references.

Artifact pointers in `*_ref`, findings or validation entries MUST also appear in `inputs` or `outputs`. Ticket, receipt, dispatch and evidence-run directory references remain metadata; they do not require file metadata. Never place content inside a reference object.

```yaml
validation_results:
  - argv: [bun, test]
    cwd: /absolute/source
    exit_code: 0
    source_commit: 0123456789abcdef0123456789abcdef01234567
    source_tree: 89abcdef0123456789abcdef0123456789abcdef01
    summary: All selected checks passed.
    ref: artifacts/evidence/build-0002.log
outputs:
  - kind: artifact
    ref: artifacts/evidence/build-0002.log
    sha256: 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
    bytes: 284711
    media_type: text/plain
```

Compute the checksum and byte count from the actual artifact. Do not copy the example values.

## Receipt validation

Publication and inspection use `scripts/receipt-validation.ts` for the common receipt envelope. `worktree` and `workspace_path` must contain the same absolute path. For an available source worktree, that path must resolve to the Git worktree root, not a directory inside it. The writer checks this before it writes an event or delivers a result. A failed check preserves existing events and creates no successful result. Historical inspection can retain receipts for removed worktrees; it does not establish current source availability.

## Approved source candidates

For a separate conflict-resolution candidate, retain the original source. Append an `operator-approval` with `status: approved` and `source_candidate: {worktree, branch, base_branch, commit, tree}`. Freeze the exact clean candidate after resolution and validation. The approval keeps the original source identity and links its prior receipt.

The next event must be a fresh review `phase-start`. Set outcome `source_transition` to the approval receipt ID and bind the phase context to the approved candidate. The writer requires the same ticket, workflow, base branch and exact target identity, a shared Git repository, a clean candidate, and original-source ancestry. The new review does not inherit the old verdict. Later events bind normally to the new source. Never edit historical receipts or use this transition for finish, child results, or completion.

## Generated phase context

New publication uses `--phase-context <phase-context.json> --input <outcome.json>`. The writer generates the receipt envelope. `--input` contains status, inputs, outputs, validation results and phase-specific evidence, not identity fields. Identity fields in outcomes are rejected, even when they match. New executions use v4. Generated v2 output requires a retained v2 parent: an assigned child result for its matching phase-start, a parent completion, a failed/blocked missing-result closure, or continuation of an existing finish checkpoint/result. Fresh v2 and v3 phase starts are rejected. V3 output requires a retained v3 parent and the same assigned-result or reconciliation gates; new phases use v4. Generated v1 child results require an existing v1 phase-start and its explicitly assigned v1 handoff. An initial generated v1 start is rejected. Full v1 envelopes remain supported for retained history and authorized repairs; this is not a v2 fallback.

The parent prepares the context from resolved phase authorization, not from execution cwd. It includes the canonical ticket, workflow ID, parent event ID, intended source branch and worktree, base branch and actual session. Resolve the workflow through the designated publication checkout. The writer independently resolves its store fields and reads the named parent. Ticket, workflow, source path, branch, base and goal identity must agree with that parent. Only the initial start may have a null parent.

```json
{
  "schemaVersion": "worktree-phase-context/v2",
  "receipt_schema": "worktree-receipt/v4",
  "receipt_id": "implementation-0002",
  "workflow_id": "TASK-1",
  "event": "phase-result",
  "phase": "implementation",
  "attempt": 1,
  "parent_receipt": "start-0001",
  "ticket": {"backend": "local-markdown", "id": "TASK-1", "ref": "tracker/tickets/TASK-1.md"},
  "source": {"worktree": "/absolute/source", "branch": "feature/TASK-1", "base_branch": "main"},
  "session": {"muxer": "herdr-app", "agent": "omp", "pane_id": "actual-child-pane", "session_id": "actual-session", "run_id": "assigned-run", "operation_id": "assigned-operation"}
}
```

Child session run and operation IDs must match the assigned result-delivery context. Parent records use the parent session and may have a null pane. They do not consume a child handoff.

The writer resolves the source root to one absolute physical path and uses it for both `worktree` and `workspace_path`. It observes the branch, commit and tree through Git. A source path inside a worktree or a different checkout is rejected. Implementation and fix may omit source `commit` and `tree` to observe their new source. If either expectation is supplied, both must match. Review, submit, finish and parent completion require both expectations and preserve the parent identity. Frozen source must also be clean. A changed review source is rejected, not silently re-pinned.

Finish may execute from the parent checkout or another directory. After verified source removal, it retains the parent source path and frozen commit/tree and verifies the retained Git objects through the publication checkout. It never substitutes execution cwd or the integration candidate for reviewed source.

## Child result delivery

Use the agent-core result-delivery skill for transport, not workflow authority. Before launch, select worktree-receipt/v4 as the result schema and retain the muxer delivery context and target. Retained v1 handoffs must still receive v1 results; do not change a live handoff's schema.

Launch the child through the muxer spawn router with --result-schema worktree-receipt/v4. The router opens the fresh pane, sets RESULT_DELIVERY_CONTEXT and binds the run identity. Include the phase-start reference and result requirements. Do not launch the child twice.

The child prepares outcome and evidence as one JSON object, plus the validated phase context below. Resolve WORKTREE_SKILL_ROOT to this installed skill directory. From the source repository, invoke its absolute scripts/write-result.ts entrypoint with --repository, --phase-context and --input pointing to the context and outcome JSON files. Its mise shebang selects Bun. The command resolves the workflow through shared-context, checks the envelope and current source identities, writes an immutable YAML event and delivers the same object to the parent. It does not approve the phase, claim a ticket, merge, commit or push. Existing phase preconditions still apply.

Without `--parent-event`, the writer accepts child phase-result events for `implementation`, `review`, `fix`, `submit` and `finish`. Delegated submit and finish use the contract below. With `--parent-event`, it writes lifecycle records and finish checkpoints without consuming the child handoff. Omit `created_at`; the writer records the current UTC time. It rejects a `created_at` more than 10 minutes from the current time. Existing events are never overwritten. If publication succeeded but transport failed, preserve recovery JSON and recover delivery; do not repeat implementation, review or fix.

After the muxer reports completion, the parent reads the assigned result target through result-delivery. Validate its schema, run, operation and hash. Independently verify the authoritative YAML event, parent chain, source commit/tree, artifacts, validation, ownership and required publication. Acknowledge only after those checks. A blocked signal is not terminal completion. No pane marker is required.

Transport data and acknowledgement remain outside temporary muxer cleanup. Keep the authoritative event and transport result separate. Human sessions receive a summary and canonical receipt/artifact references. Machine callers can request JSON.

## Receipt protocol

Set `event: phase-start` and `status: started` before launching an agent. Set
`event: phase-result` on its result and `event: phase-complete` on the parent
completion. Phase-start and phase-complete receipts use the envelope above, but
MAY omit `evidence` when they produce no evidence run. Preserve their durable
input and output references. Phase-result receipts MUST include `evidence` when
an evidence run exists. When none exists, omit `evidence` or set it to `null`.
Do not invent an evidence run to satisfy the envelope.

1. Resolve the workflow root before selecting a receipt ID.
2. List the existing receipt IDs under `events/`.
3. Select the next unused sequence number.
4. Write a new file under `events/` with `--no-clobber` or the equivalent
   atomic operation.
5. Read the receipt after writing it.
6. Stop when a required field is missing or the target path exists.

Lifecycle control records remain part of the parent graph. They do not prove a phase result or authorize integration. The reader accepts these event/status pairs:

| Event | Status | Minimum attempt |
| --- | --- | --- |
| `phase-start` | `started`; retained finish starts may use `RUNNING` | 1 |
| `phase-input-ready`, `phase-checkpoint` | `started` | 1 |
| `operator-approval` | `approved` | 0 |
| `operator-decision-required` | `blocked` | 0 |
| `source-once-inputs-prepared`, `bounded-review-inputs-prepared` | `prepared` | 1 |

These control records MUST NOT carry a review verdict. Attempt zero records an operator decision, not a phase execution. Phase results still require a positive attempt and a result status below. Preserve historical status fields; do not rewrite receipts to make them readable.

Use these phase result values for `status`:

```text
completed
failed
blocked
```

Use `FINISHED` or `FINISH_FAILED` for terminal finish receipts. The example above shows the normal `completed` value.

Use these finish result states:

```text
FINISHED
FINISH_FAILED
```

A phase-complete receipt MUST link to the phase-result receipt when a usable child result exists. If no child result exists, the parent MAY append a failed or blocked phase-complete receipt with `result_missing: true`, `parent_receipt` naming the interrupted phase-start receipt, and `failure_reason` describing the observed failure. This parent-side record MUST NOT claim success or invent a child result. A later invocation inspects that failed/blocked attempt for retry or takeover. A projection MUST
NOT replace a receipt.

The append-only history under `events/` is the workflow record.

## Terminal finish receipt

A terminal finish receipt MUST use these fields:

```yaml
merged_commit: abc123
pushed: true
ticket_completed: true
worktree_removed: true
workspace_closed: true
```

When finish fails, it MUST also record:

```yaml
failure_step: push
failure_reason: ...
worktree_preserved: true
workspace_preserved: true
```

## Finish checkpoints and integration evidence

Use the ticket receipt envelope for append-only finish checkpoints. Set `phase: finish`, `status: FINISHING`, and `checkpoint` to the last verified boundary: `prepared`, `merged`, `pushed`, `ticket_completed`, or `worktree_removed`. Record `next_step`. Append `FINISH_FAILED` on failure; never erase earlier checkpoints.

Before integration, record `review_receipt`, `reviewed_source_commit`, `reviewed_source_tree`, `base_before`, `base_branch`, `remote`, `remote_ref`, `integration_method`, `integration_via` and `expected_merge_tree`. Resolve the method and route from the tracker policy described in `concurrency.md`. Retained receipts without `integration_via` use `direct`. Compute the expected clean result from the frozen reviewed source and current base. Follow `concurrency.md` for candidate creation, compatibility checks and product-code conflict resolution. Record the proposed commit message and ticket reference before integration.

After integration, record `merged_commit`, `merged_tree`, `merged_parents`, `candidate_branch` and `candidate_workspace`. V2 `merge` requires parents `[base_before, reviewed_source_commit]`; v2 `squash` requires `[base_before]`. Both require the computed expected tree. V1 retains its original single-base-parent squash rule. Record each check in `validation_results` with `argv`, absolute `cwd`, `exit_code`, `source_commit` equal to `merged_commit` and `source_tree` equal to `merged_tree`. Publication and completion require non-empty passing candidate-bound checks. `source_commit` and `source_tree` in the envelope continue to identify the reviewed source, not the integration candidate.

For `integration_via: pull-request`, record `pull_request_url`, `pull_request_number`, `pull_request_head`, `pull_request_base`, `pull_request_state` and `pull_request_merge_commit`. An integrated receipt requires state `merged`, head equal to `reviewed_source_commit`, base equal to `base_branch`, and merge commit equal to `merged_commit`. Keep PR submission separate from target publication. An open PR has no `merged_commit` and cannot claim publication, ticket completion or cleanup. Run checks on the actual hosted merge commit; checks on a synthetic candidate do not prove that boundary.

Remote reachability can verify PR integration while the local base still lags. Before tracker publication and local cleanup, safely fast-forward the clean local base to the verified remote history as described in the finish playbook. Preserve dirty or diverged work; report pending operations instead of discarding it.

After push, record `remote_observed_commit` and evidence that `merged_commit` is reachable from it on the named remote ref. Later legitimate commits on the base do not invalidate reachability. After ticket completion, record the canonical tracker reference, observed state, and publication evidence required by its backend. Record actual worktree/workspace identity and removal observations.

If a process stopped after a mutation but before its checkpoint, inspect actual state before retrying. Recover a missing merge checkpoint only if one unique commit is identified by the prepared base parent, expected tree, and recorded merge identity. Reconcile remote and tracker state independently. If evidence cannot establish a boundary, request human input rather than repeat a potentially completed mutation.

Older receipts remain readable. Missing recovery fields are not permission to fabricate evidence. Require independently verifiable evidence or human recovery instructions.

## Goal coordinator journal

This journal is not a ticket-phase receipt. For an initiative, resolve its workflow with `resolve workflow --id goal-<initiative-id> --json`. For an explicit ticket collection, sort and deduplicate canonical ticket references, serialize them as a compact JSON array, and compute the SHA-256 of its UTF-8 bytes. Use `resolve workflow --id goal-tickets-<sha256> --json`. Reordered selectors must resolve to the same journal. Verify that the returned location does not hold another workflow. Preparation reads existing journal events only. Create the journal after the user authorizes execution.

Store append-only YAML events under that workflow's `events/`, with `schemaVersion: worktree-goal/v2`. Use the receipt protocol's exclusive, no-clobber writes and parent links. Keep projections replaceable. Every event records its unique ID, parent event, timestamp, repository identity, canonical initiative reference (null for an explicit collection), frozen ticket references, workflow store/ref, coordinator session/muxer identity, and event kind.

The first `goal_started` event records the run ID, initial ticket receipt baseline, takeover approvals, per-ticket fix limit, dispatch limit, configured token budget, and associated OMP session/goal ID. The run ID survives coordinator restarts. A new invocation for the same unfinished initiative or exact ticket collection resumes that run; it does not create fresh allowances. A changed collection requires explicit scope approval and reconciliation of existing runs, claims, and consumed allowances before dispatch; a different hash is not permission to reset limits or duplicate work.

Before each mutating phase, append a `dispatch_reserved` event with ticket ref, phase, attempt, consumed receipt refs, exact source commit/tree when available, and remaining allowances. The reservation consumes one dispatch even if launch fails or the process stops before a ticket receipt appears. A `fix` reservation also consumes one fix cycle for that ticket. Link the phase-start receipt in a later `dispatch_observed` event. Preserve failed and unresolved reservations; never reserve a duplicate while a prior dispatch could still be active.

Append `dispatch_reconciled` after validating the phase result and parent completion receipts. A child marker or result receipt alone is not a completed parent phase. Recover a missing parent completion only from verified result, artifacts, validation, and agent shutdown; record the reconciliation without relaunching the child.

Derive consumed allowances from reservations in this run, not from chat memory or replaceable projections. Resume from the original baseline. Refuse dispatch when the cap is reached or the event chain cannot establish the count. An explicit `limits_renewed` event must record user approval, prior consumption, and the new total limits; preserve all history.

Record observed OMP token usage and its session/goal identity in checkpoints. On the same OMP goal, retain its runtime budget/accounting. Before creating a replacement goal, establish prior consumption from saved authoritative OMP accounting and carry forward only the remaining allowance. If exact accounting is unavailable, request explicit budget renewal; a lower-bound snapshot is not proof of remaining budget. Independent child spending is not bounded by this token budget.

Only one coordinator may write for a run. Verify recorded owner liveness through the muxer contract before taking ownership. A live coordinator must be observed or explicitly handed off, not duplicated. An absent or unverifiable owner requires recorded takeover approval before a new owner event. Do not infer ticket ownership from `claimed` alone. Record which ticket workflows the user permits this run to adopt; claiming or changing ownership remains the ticket skill's operation.

Append a checkpoint at pause, blocked, capped, and completion boundaries. Record outstanding dispatches, active agents, latest valid ticket receipts, recovery actions, and accounting evidence. Publish journal events according to the resolved store's rules. A journal write/publication failure blocks further dispatch.

## Projection requirements

`manifest.yaml` MUST contain:

```yaml
schemaVersion: worktree-workflow/v3
workflow_id: ABC-123
ticket_ref: https://github.com/owner/repository/issues/42
initiative: example-initiative
event_root: events
artifact_root: artifacts
projection_root: projections
latest_receipt: finish-0031
state: FINISHED
```

Use `null` for `initiative` when no initiative applies.

`projections/pr-draft.md` MUST contain:

- ticket summary;
- problem statement;
- implementation summary;
- changed files;
- validation results;
- review history;
- resolved findings;
- remaining findings;
- latest reviewer verdict;
- merge status;
- links to all supporting receipts and artifacts.

`projections/implementation-log.md` MUST contain:

- implementation and fix receipt history;
- changed files by phase;
- validation results by phase;
- unresolved questions.

`projections/latest-status.yaml` MUST contain:

```yaml
schemaVersion: worktree-latest-status/v2
workflow_id: ...
ticket: ...
state: ...
latest_receipt: ...
latest_source_commit: ...
latest_source_tree: ...
latest_review_verdict: SUCCESS|FAILURE|null
open_findings: []
```

## Snapshots and projections

Create versioned draft snapshots under `artifacts/snapshots/`, for example:

```text
artifacts/snapshots/pr-draft-0002.md
artifacts/snapshots/pr-draft-0004.md
```

Regenerate these convenience views after each implementation or fix:

```text
projections/pr-draft.md
projections/implementation-log.md
projections/latest-status.yaml
```

A projection MUST link to the receipts and review artifacts that support it. A later projection MUST NOT remove earlier review history.

## State transitions

The valid sequence is:

```text
CREATED → IMPLEMENTING → IMPLEMENTED → REVIEWING
REVIEWING → REVIEW_FAILED → FIXING → FIXED → REVIEWING
REVIEWING → REVIEW_PASSED → FINISHING → FINISHED
```

Require valid implementation/fix evidence for a new review target, current persisted `FAILURE` findings for a new fix, and a `SUCCESS` receipt covering the current clean source commit and tree for a new merge. These gates do not prohibit recovery of incomplete attempts selected by the shared decision: preserve partial start/fix source and reconcile valid results before choosing the next phase. Invalidate both review verdicts on subsequent source changes. After a verified merge, finish recovery uses the recorded reviewed-source-to-integration mapping; source-worktree removal does not invalidate that durable evidence.






## Retained v1 source branch check

Retained full-v1 child publication checks the observed source branch as well as HEAD commit and tree. A branch mismatch or detached HEAD fails before authoritative event or transport writes, even when the retained parent and child agree at the same commit and tree. Matching retained-v1 publication preserves the original parent bytes. Parent-event repair keeps its retained Git-object checks.

## Retained workflow-root continuation

Generated publication uses the same linked-checkout rule as inspection. A retained repository workflow root may equal the receipt repository or source workspace when both roots resolve to the same real Git common directory. Store and workflow reference must still match the resolved workflow. A matching origin or source commit is not enough. Keep retained parent bytes unchanged and record the current resolved workflow root in the new receipt.


## Delegated phases

Read [Phase dispatch](dispatch.md) for the shared five-phase execution boundary. A new dispatch start binds `authorized_operation_id` to the fresh worker's assigned operation. Worker results retain `worktree-delegated-phase/v1`, launch policy and observed model metadata. Implementation maps to the start phase. Existing unmarked historical records keep their semantics and bytes. Parent completion for every newly delegated phase requires independent confirmed worker shutdown. Depth does not authorize phase execution.

New submit and finish workers use the versioned `worktree-delegated-phase/v1` extension inside bounded v4 receipts. Historical parent finish records keep their existing semantics.

For new dispatches, use `dispatch.ts launch`. It resolves policy once, retains one immutable `worktree-launch-policy/v1` snapshot, writes the phase start, and launches the worker with that selection. It records `launch_policy_ref` and complete artifact metadata. Keep full effective instructions in the snapshot, not the bounded receipt. The standalone `capture-policy.ts` command supports retained manual launch procedures only; do not combine it with `dispatch.ts launch`.

After launch, retain the exact released `muxer-model-check/v1` bytes as a workflow snapshot. Set the result's `worker_model_ref` and include its hash, byte count and media type in inputs. This observed worker remains separate from the requested selector and caller. The result session records the assigned run and operation IDs. The writer checks the worker's session, agent and selected provider/model.

Finish checkpoints use `--parent-event` from the worker and retain its run, operation and session IDs. They link to the finish start or previous checkpoint. Only the final phase-result omits this flag and fills the assigned result slot. Final status is `FINISHED`, `FINISH_FAILED` or `blocked`. An open PR remains pending; it cannot claim publication or cleanup.

Before source removal, retain an explicit `worktree-finish-authorization/v1` artifact. Bind its `finish_authorization_ref` and complete metadata in the finish start. Record workflow ID, phase-start ID, exact source worktree/branch/base/commit/tree, real Git common directory, `allow_source_removal: true`, and the operator's authorization. This artifact authorizes delivery, not cleanup. Preserve busy-process and ownership checks.

After verified publication, ticket completion and source removal, append a `worktree_removed` checkpoint with those verified flags. A removed-source final result must consume the same authorization bytes and same-worker checkpoint chain. The writer verifies frozen Git objects through the surviving publication checkout and checks physical repository identity. Other phases still require their source checkout.

After final delivery, the parent verifies worker shutdown independently of source and candidate cleanup. Retain a `muxer-resources/v2` snapshot under `worker_shutdown_ref` in the parent completion. It must name the result's run and confirm stopped owned processes. A result, pane closure or source removal is not shutdown proof.

Inspection reads the recorded worker run even when its execution cwd differs from the removed source. Valid child results select reconciliation before another phase. Preserve pending PRs, partial publication, cleanup pending and uncertain integration evidence; inspect actual remote effects before any retry.
