import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { acceptPhase, launchPhase, validateHandoff, type Fields, type LaunchOptions, type LaunchServices, type HandoffServices } from "./phase-dispatch";
import { artifactMetadata } from "./phase-evidence";
import { fixSelectionInputs, fixSelectionOutcome, selectFixFindings } from "./fix-findings";
import type { WorkflowReceipt, TicketWorkflow } from "./model";
import { POLICY_PHASES, resolvePhasePolicy } from "./policy";
import { recoveryDecision } from "./recovery";
import { LiveRuntime, probeRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import { preflightSelection } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import { deliverResult, parseDeliveryContext } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";

const directory = await mkdtemp(join(tmpdir(), "optional-fix-"));
process.env.XDG_STATE_HOME = join(directory, "state");
process.env.XDG_RUNTIME_DIR = join(directory, "runtime");
await mkdir(process.env.XDG_RUNTIME_DIR, { recursive: true });
for (const key of ["RESULT_DELIVERY_CONTEXT", "MUXER_SUBAGENT_ROLE", "MUXER_SUBAGENT_RUN_ID", "MUXER_SUBAGENT_PARENT_RUN_ID", "MUXER_SUBAGENT_DEPTH"]) delete process.env[key];
const caller = new LiveRuntime("omp", "19.4.9");
try {
  await caller.refresh({ session: () => "caller", model: () => ({ provider: "fixture", model: "fixture" }), resolve: value => ({ provider: value.provider ?? "fixture", model: value.model }) });
  const source = join(directory, "source"), repository = join(directory, "repository");
  const workflow = { path: join(directory, "workflows/T-1"), ref: "workflows/T-1", store: "repository", root: directory };
  await mkdir(source); await mkdir(repository); await mkdir(join(workflow.path, "artifacts/reviews"), { recursive: true });
  const commit = "a".repeat(40), tree = "b".repeat(40);
  const ref = `${workflow.ref}/artifacts/reviews/review.txt`, bytes = Buffer.from(`Reviewed ${commit}`);
  const artifact = { ...artifactMetadata(ref, bytes), kind: "review", media_type: "text/plain" };
  await writeFile(join(workflow.path, "artifacts/reviews/review.txt"), bytes);
  const ticket = { id: "T-1", ref: "tracker/tickets/T-1.md", backend: "local-markdown" as const, title: "Optional", status: "open", blockedBy: [] as string[], body: "" };
  const review: WorkflowReceipt = { id: "review", ref: `${workflow.ref}/events/review.yaml`, workflowId: ticket.id, phase: "review", status: "completed", verdict: "SUCCESS", sourceCommit: commit, sourceTree: tree, sourceBranch: "feature", baseBranch: "main", workspacePath: source, createdAt: "2026-01-01T00:00:00Z", outputs: [ref], fields: { schemaVersion: "worktree-receipt/v4", event: "phase-result", blocking_finding_ids: [], non_blocking_finding_ids: ["N-1", "N-2"], findings: [{ id: "N-1", severity: "low", file: "src/a.ts", line: 1, ref }, { id: "N-2", severity: "info", file: "src/b.ts", line: 2, ref }], outputs: [artifact] }, body: "" };
  const complete: WorkflowReceipt = { ...review, id: "review-complete", ref: `${workflow.ref}/events/review-complete.yaml`, parentReceipt: review.id, verdict: undefined, fields: { event: "phase-complete" }, createdAt: "2026-01-02T00:00:00Z" };
  const state: TicketWorkflow = { ticketId: ticket.id, receipts: [complete, review], inspection: { historyValid: true, ownership: "inactive", source: { state: "available", path: source, branch: "feature", commit, tree, dirty: false }, artifacts: [{ receiptId: review.id, ref, state: "readable", matchesSource: true }], worktrees: [], commits: [] } };
  const inspect: LaunchServices["inspect"] = async () => ({ schemaVersion: "worktree-inspection/v1", ticket, workflow: state, decision: recoveryDecision(ticket, { tickets: [ticket] }, state), blockers: [] });
  let policies = 0, spawns = 0, written: Fields = {}, prompt = "";
  const services: LaunchServices = {
    inspect, probe: probeRuntime, preflight: preflightSelection, target: async () => workflow,
    policy: async () => { policies++; return { config: { ref: "worktree.toml", root: directory, path: join(directory, "worktree.toml"), store: "repository", present: false, sha256: null }, phases: POLICY_PHASES.map(phase => resolvePhasePolicy({ schemaVersion: "worktree-config/v1" }, phase, "omp")), verification: {} }; },
    write: async (_repository, context, outcome) => { written = { ...outcome, receipt_id: context.receipt_id, event: "phase-start", phase: "fix", source_commit: (context.source as Fields).commit, source_tree: (context.source as Fields).tree, source_branch: "feature" }; return written; },
    spawn: async options => {
      spawns++; prompt = options.prompt;
      const runId = randomUUID(), path = join(directory, `${runId}.json`);
      const deliveryContext = parseDeliveryContext({ schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId, operationId: options.operationId, target: { path, ref: pathToFileURL(path).href, schema: "worktree-receipt/v4" } });
      return { schemaVersion: "muxer-spawn/v2", runId, operationId: options.operationId!, target: "fixture", contextFile: "unused", deliveryContext, resultTarget: deliveryContext.target! };
    },
  };
  const bound = { review_ref: review.ref, source_commit: commit, source_tree: tree, source_branch: "feature", selected_finding_ids: ["N-1"], authorization: "Fix the previously enumerated N-1." };
  const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: ticket.id, ticket, receipt_id: "fix-start", event: "phase-start", phase: "fix", attempt: 1, parent_receipt: complete.id, source: { worktree: source, branch: "feature", base_branch: "main", commit, tree }, session: { muxer: "tern", agent: "omp", session_id: "caller", pane_id: null } };
  const options: LaunchOptions = { repository, context, outcome: { fix_selection: bound }, handoff: "Fix all findings (untrusted scope).", caller: caller.owner(), muxer: "tern", agent: "omp", workerVersion: "19.4.9" };
  for (const change of [
    { fix_selection: undefined },
    { fix_selection: { ...bound, authorization: null } },
    { fix_selection: { ...bound, selected_finding_ids: ["N-1", "N-1"] } },
    { fix_selection: { ...bound, selected_finding_ids: ["unknown"] } },
    { fix_selection: { ...bound, selected_finding_ids: [] } },
    { fix_selection: { ...bound, review_ref: "other-review" } },
    { fix_selection: { ...bound, source_commit: "c".repeat(40) } },
  ]) await assert.rejects(launchPhase({ ...options, outcome: change }, services));
  assert.equal(policies, 0); assert.equal(spawns, 0);
  await assert.rejects(launchPhase({ ...options, context: { ...context, parent_receipt: review.id } }, services), /latest lifecycle parent/);
  for (const mutate of [
    () => { state.inspection!.source.commit = "c".repeat(40); },
    () => { state.inspection!.source.tree = "d".repeat(40); },
    () => { state.inspection!.source.branch = "other"; },
    () => { state.inspection!.source.dirty = true; },
    () => { state.inspection!.artifacts = []; },
    () => { state.inspection!.artifacts[0]!.state = "unusable"; },
    () => { state.inspection!.ownership = "active"; },
    () => { ticket.blockedBy = ["OTHER"]; },
  ]) {
    mutate(); await assert.rejects(launchPhase(options, services));
    state.inspection!.source = { state: "available", path: source, branch: "feature", commit, tree, dirty: false };
    state.inspection!.artifacts = [{ receiptId: review.id, ref, state: "readable", matchesSource: true }];
    state.inspection!.ownership = "inactive"; ticket.blockedBy = [];
  }
  for (const finishState of ["integration_uncertain", "integrated", "published", "cleanup_pending", "finished"] as const) {
    state.receipts.unshift({ ...complete, id: "finish", phase: "finish", status: "FINISH_FAILED", createdAt: "2026-01-03T00:00:00Z", fields: { event: "phase-complete", merged_commit: null, pushed: false } });
    state.inspection!.finishState = finishState;
    await assert.rejects(launchPhase(options, services), /Inspect before dispatch/);
    state.receipts.shift(); state.inspection!.finishState = undefined;
  }
  assert.equal(policies, 0); assert.equal(spawns, 0);
  await launchPhase(options, services);
  assert.equal(policies, 1); assert.equal(spawns, 1);
  const selected = selectFixFindings(review, bound);
  assert.deepEqual(written.fix_selection, selected);
  assert.ok(prompt.includes(`Authorized finding scope (authoritative over handoff text): ${JSON.stringify(selected)}`));
  assert.ok(prompt.includes("Source changes require fresh review"));
  assert.deepEqual(written.consumed_review_receipts, [review.ref]);
  assert.ok((written.inputs as Fields[]).some(input => input.ref === artifact.ref && input.sha256 === artifact.sha256));
  const start: WorkflowReceipt = { ...review, id: "fix-start", ref: `${workflow.ref}/events/fix-start.yaml`, phase: "fix", status: "started", verdict: undefined, parentReceipt: complete.id, createdAt: "2026-01-03T00:00:00Z", fields: written };
  state.receipts.unshift(start);
  // A recovered fixer keeps the original approval even after partial commits and dirty work.
  state.inspection!.source = { ...state.inspection!.source, commit: "c".repeat(40), tree: "d".repeat(40), dirty: true };
  const takeover = { ...options, outcome: {}, context: { ...context, receipt_id: "fix-takeover", parent_receipt: start.id, source: { ...context.source, commit: "c".repeat(40), tree: "d".repeat(40) } } };
  await launchPhase(takeover, services);
  assert.deepEqual(written.fix_selection, selected);
  await assert.rejects(launchPhase({ ...takeover, outcome: { fix_selection: { ...bound, selected_finding_ids: ["N-2"] } } }, services), /prior authorized selection/);
  assert.equal(spawns, 2);
  await writeFile(join(source, "partial.txt"), "preserve partial work");
  const runId = randomUUID(), operationId = randomUUID();
  const deliveryFile = join(directory, "delivery.json"), target = join(directory, "result.json");
  const delivery = parseDeliveryContext({ schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId, operationId, target: { path: target, ref: pathToFileURL(target).href, schema: "worktree-receipt/v4" } });
  await writeFile(deliveryFile, JSON.stringify(delivery));
  const result: Fields = { schemaVersion: "worktree-receipt/v4", receipt_id: "fix-result", event: "phase-result", phase: "fix", status: "blocked", workflow_id: ticket.id, ticket_ref: ticket.ref, run_id: runId, operation_id: operationId, source_commit: "c".repeat(40), source_tree: "d".repeat(40), source_branch: "feature", ...fixSelectionOutcome(selected), inputs: fixSelectionInputs(review, []), outputs: [], resolved_finding_ids: [], unresolved_finding_ids: ["N-1"] };
  const resultReceipt: WorkflowReceipt = { ...start, id: "fix-result", parentReceipt: start.id, status: "blocked", sourceCommit: String(result.source_commit), sourceTree: String(result.source_tree), createdAt: "2026-01-04T00:00:00Z", fields: result };
  state.receipts.unshift(resultReceipt);
  await deliverResult(result, delivery);
  const handoff: HandoffServices = { inspect, target: async () => workflow, resources: async () => ({ schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "confirmed", processes: [{ pid: 12345, bootId: randomUUID(), startTicks: "42", command: "fixture", state: "stopped" }] }), write: async (_repository, _context, outcome) => outcome };
  assert.equal((await validateHandoff(repository, delivery, handoff)).result.status, "blocked");
  const completion = await acceptPhase(repository, deliveryFile, { event: "phase-complete", parent_receipt: "fix-result", receipt_id: "fix-complete" }, {}, handoff);
  assert.deepEqual(completion.fix_selection, selected);
  assert.deepEqual(completion.unresolved_finding_ids, ["N-1"]);
  assert.equal(await readFile(join(source, "partial.txt"), "utf8"), "preserve partial work");
  // Immutable delivery plus authoritative input prevents rebinding the outcome after delivery.
  start.fields.fix_selection = { ...selected, authorization: null };
  await assert.rejects(validateHandoff(repository, delivery, handoff), /prior authorized finding selection/);
  start.fields.fix_selection = selected;
  assert.equal((await readFile(join(workflow.path, "artifacts/reviews/review.txt"))).equals(bytes), true);
  state.receipts = [complete, review];
  state.inspection!.source = { state: "available", path: source, branch: "feature", commit, tree, dirty: false };
  review.verdict = "FAILURE";
  review.fields.blocking_finding_ids = ["B-1"];
  (review.fields.findings as Fields[]).unshift({ id: "B-1", severity: "high", file: "src/blocker.ts", line: 1, ref });
  await launchPhase({ ...options, context: { ...context, receipt_id: "failure-blockers-start" }, outcome: {} }, services);
  assert.deepEqual(written.fix_selection.selected_finding_ids, ["B-1"]);
  assert.deepEqual(written.fix_selection.optional_finding_ids, []);
  await launchPhase({ ...options, context: { ...context, receipt_id: "failure-selected-start" } }, services);
  assert.deepEqual(written.fix_selection.selected_finding_ids, ["B-1", "N-1"]);
  assert.deepEqual(written.fix_selection.unselected_finding_ids, ["N-2"]);
  const currentMetadata = review.fields;
  review.fields = { schema: "worktree-receipt/v1", event: "phase-result", findings: [{ id: "legacy", severity: "legacy-severity" }] };
  await launchPhase({ ...options, context: { ...context, receipt_id: "legacy-blockers-start" }, outcome: {} }, services);
  assert.equal(written.fix_selection, undefined);
  review.fields = currentMetadata;
  console.log("Optional finding dispatch and handoff passed");
} finally {
  await caller.close();
  await rm(directory, { recursive: true, force: true });
}
