import { randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { resolveContextRecord, resolveSharedContext, type Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { acknowledgeResult, loadDeliveryContext, publishImmutableFile, readDeliveredResult, type DeliveryContext } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";
import { spawnAgent, type SpawnAgent, type SpawnMuxer, type SpawnOptions, type SpawnResult } from "../../../../../agent-core/skills/muxer-subagents/scripts/spawn";
import { currentSubagentDepth, sessionMetadata } from "../../../../../agent-core/skills/muxer-subagents/scripts/session-context";
import { readRun } from "../../../../../agent-core/skills/muxer-subagents/scripts/signals";
import { observeResources } from "../../../../../agent-core/skills/muxer-subagents/scripts/resources";
import { probeRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import { preflightSelection, readCheck, readSelection, selectionPath, type LaunchSelection } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import { capabilities, verifyWorker, type Agent, type SessionIdentity } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/model-state";
import { artifactMetadata, readPhaseArtifact, validatePhaseEvidence } from "./phase-evidence";
import { inspectPolicy, modelVerification, POLICY_PHASES, type ModelVerification, type PolicyInspection, type PolicyPhase } from "./policy";
import { inspectTicket } from "./inspect";
import { generateReceipt } from "./phase-context";
import { validateReceiptContract } from "./receipt-contract";
import { validateReceiptArtifacts } from "./receipt-size";
import { validateReceipt } from "./receipt-validation";
import { retainLaunchPolicy } from "./capture-policy";
import { receiptEvent, type RecoveryDecision } from "./recovery";
import type { TicketWorkflow } from "./model";
import { validatePhaseConfirmation, type PhaseConfirmation } from "./entrypoint-policy";

export type Fields = Record<string, unknown>;
function object(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Fields;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Expected a non-empty string");
  return value;
}
function inputs(outcome: Fields): unknown[] {
  if (outcome.inputs === undefined) return [];
  if (!Array.isArray(outcome.inputs)) throw new Error("Expected artifact inputs");
  return outcome.inputs;
}
export const execute: Exec = async (command, args, cwd) => {
  const process = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
  return { code, stdout: code ? stdout + stderr : stdout };
};

export async function workflowTarget(repository: string, id: string): Promise<Fields> {
  const context = await resolveSharedContext(execute, repository);
  if (!context || context.error) throw new Error(context?.error ?? "Cannot resolve publication context");
  const workflow = await resolveContextRecord(context, { kind: "workflow", id });
  if (!workflow.path || !workflow.ref) throw new Error("Cannot resolve workflow");
  return workflow;
}

export async function writePhaseEvent(repository: string, context: Fields, outcome: Fields): Promise<Fields> {
  const temporary = await mkdtemp(join(tmpdir(), "worktree-phase-"));
  try {
    await writeFile(join(temporary, "context.json"), JSON.stringify(context));
    await writeFile(join(temporary, "outcome.json"), JSON.stringify(outcome));
    const written = await execute(join(import.meta.dir, "write-result.ts"), ["--parent-event", "--repository", repository, "--phase-context", join(temporary, "context.json"), "--input", join(temporary, "outcome.json")], repository);
    if (written.code) throw new Error(written.stdout);
    return JSON.parse(written.stdout);
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

export interface LaunchOptions {
  repository: string;
  context: Fields;
  outcome: Fields;
  handoff: string;
  caller: SessionIdentity;
  muxer: SpawnMuxer;
  agent: SpawnAgent;
  workerVersion: string;
  confirmation?: PhaseConfirmation;
}

// The seam replaces only process creation in focused tests. Policy and authorization stay in this owner.
export interface LaunchServices {
  inspect: typeof inspectTicket;
  probe: typeof probeRuntime;
  policy: typeof inspectPolicy;
  preflight: typeof preflightSelection;
  target: typeof workflowTarget;
  write: typeof writePhaseEvent;
  spawn: (options: SpawnOptions) => Promise<SpawnResult>;
}
const launchServices: LaunchServices = { inspect: inspectTicket, probe: probeRuntime, policy: inspectPolicy, preflight: preflightSelection, target: workflowTarget, write: writePhaseEvent, spawn: spawnAgent };

type PreparationOptions = Pick<LaunchOptions, "repository" | "context" | "caller">;
type PreparationServices = Pick<LaunchServices, "inspect" | "probe" | "target">;

// Lifecycle verification applies only to an opted-in agent without a live probe.
// Every other agent keeps live verification, whatever the policy says.
export function effectiveVerification(policy: Pick<PolicyInspection, "verification">, agent: Agent, version: string): ModelVerification {
  return modelVerification(policy, agent) === "lifecycle" && !capabilities(agent, version).liveRefresh ? "lifecycle" : "live";
}

export async function prepareStart(options: PreparationOptions, services: PreparationServices = launchServices): Promise<Fields> {
  if (sessionMetadata().role === "child") throw new Error("Only the dispatcher prepares an initial start");
  const { repository, context, caller } = options;
  const source = object(context.source), ticket = object(context.ticket), session = object(context.session);
  if (context.phase !== "start" || context.event !== "phase-start" || context.parent_receipt !== null
    || context.receipt_schema !== "worktree-receipt/v4" || !isAbsolute(repository) || !isAbsolute(text(source.worktree))
    || ![context.receipt_id, context.workflow_id].every(value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value))
    || session.session_id !== caller.session || session.agent !== caller.agent) throw new Error("Preparation requires an initial caller-owned start context");
  const inspection = await services.inspect(text(ticket.ref), execute, repository);
  if (inspection.decision.action !== "start" || inspection.decision.mode !== "begin" || inspection.decision.requiredApproval
    || inspection.workflow.receipts.length || inspection.workflow.inspection?.source.state !== "missing") throw new Error("Initial preparation requires an unstarted ticket without existing source");
  // Preparation captures no policy: it checks only that the caller identity is
  // current. Launch rechecks the caller under the policy verification opt-in.
  await services.probe({ owner: caller, lifecycle: true });
  const occupied = await lstat(text(source.worktree)).then(() => true, error => {
    if (error.code === "ENOENT") return false;
    throw error;
  });
  const branch = await execute("git", ["-C", repository, "show-ref", "--verify", "--quiet", `refs/heads/${text(source.branch)}`]);
  if (occupied || branch.code !== 1) throw new Error("Initial source path or branch already exists");
  const base = await execute("git", ["-C", repository, "rev-parse", "--verify", `${text(source.base_branch)}^{commit}`]);
  const tree = await execute("git", ["-C", repository, "rev-parse", "--verify", `${text(source.base_branch)}^{tree}`]);
  if (base.code || tree.code || source.commit !== base.stdout.trim() || source.tree !== tree.stdout.trim()) throw new Error("Initial source must pin the selected base commit and tree");
  const workflow = await services.target(repository, text(context.workflow_id));
  const name = `start-preparation-${context.receipt_id}.json`;
  const bytes = Buffer.from(JSON.stringify({
    schemaVersion: "worktree-start-preparation/v1", repository: await realpath(repository), caller,
    workflow_id: context.workflow_id, receipt_id: context.receipt_id, ticket, source, session, captured_at: new Date().toISOString()
  }) + "\n");
  await mkdir(join(text(workflow.path), "artifacts/snapshots"), { recursive: true });
  if (!await publishImmutableFile(join(await realpath(text(workflow.path)), "artifacts/snapshots", name), bytes.toString())) throw new Error("Initial preparation already exists");
  return artifactMetadata(`${workflow.ref}/artifacts/snapshots/${name}`, bytes) as unknown as Fields;
}

async function preparedInitialStart(options: LaunchOptions, inspection: { workflow: TicketWorkflow; decision: RecoveryDecision }, workflow: Fields): Promise<boolean> {
  if (options.outcome.initial_preparation_ref == null) return false;
  const preparation = await readPhaseArtifact(options.outcome, "initial_preparation_ref", workflow);
  const { context } = options;
  const observed = inspection.workflow.inspection;
  const source = object(context.source);
  if (preparation.schemaVersion !== "worktree-start-preparation/v1" || preparation.repository !== await realpath(options.repository)
    || preparation.workflow_id !== context.workflow_id || preparation.receipt_id !== context.receipt_id
    || !isDeepStrictEqual(preparation.caller, options.caller) || !isDeepStrictEqual(preparation.source, source)
    || !isDeepStrictEqual(preparation.ticket, context.ticket) || !isDeepStrictEqual(preparation.session, context.session)
    || context.phase !== "start" || context.parent_receipt !== null || inspection.workflow.receipts.length
    || inspection.decision.action !== "start" || inspection.decision.mode !== "takeover" || observed?.ownership === "active"
    || observed?.inventoryError || observed?.commitsError || observed?.historyValid !== true
    || observed?.commits.some(commit => commit.kind === "source")
    || observed?.source.state !== "available" || observed.source.dirty !== false || observed.source.candidates !== 1
    || observed.source.path !== source.worktree || observed.source.branch !== source.branch
    || observed.source.commit !== source.commit || observed.source.tree !== source.tree) throw new Error("Initial preparation differs from caller-owned source");
  return true;
}

export async function launchPhase(options: LaunchOptions, services = launchServices): Promise<SpawnResult> {
  const metadata = sessionMetadata();
  if (metadata.role === "child" || metadata.runId) throw new Error("A phase worker executes its assigned authorization; it cannot dispatch another phase");
  const depth = currentSubagentDepth();
  if (depth < 0 || depth >= 2) throw new Error("Invalid dispatcher depth");
  const { context, repository } = options;
  const phase = text(context.phase) as PolicyPhase;
  if (!POLICY_PHASES.includes(phase) || context.event !== "phase-start" || context.receipt_schema !== "worktree-receipt/v4") throw new Error("Dispatch requires a v4 phase-start context for one of the five phases");
  if (!isAbsolute(repository) || ![context.receipt_id, context.workflow_id].every(value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value))) throw new Error("Dispatch requires absolute publication context and safe record IDs");
  const session = object(context.session), ticket = object(context.ticket), source = object(context.source);
  if (session.session_id !== options.caller.session || session.agent !== options.caller.agent || session.muxer !== options.muxer) throw new Error("Phase start must identify the actual dispatcher");
  const inspection = await services.inspect(text(ticket.ref), execute, repository);
  const workflow = await services.target(repository, text(context.workflow_id));
  const initialStart = await preparedInitialStart(options, inspection, workflow);
  const decision = inspection.decision;
  const remaining = options.outcome.recovery_remaining_operations;
  const latest = inspection.workflow.receipts.find(receipt => receiptEvent(receipt) !== "operator-approval");
  const resumeEffects = ["submit", "finish"].includes(phase) && decision.mode === "reconcile"
    && inspection.workflow.inspection?.ownership === "inactive"
    && latest != null && receiptEvent(latest) !== "phase-result"
    && Array.isArray(remaining) && remaining.length > 0 && remaining.every(value => typeof value === "string" && value);
  if (["observe", "blocked", "complete"].includes(decision.mode) || decision.mode === "reconcile" && !resumeEffects
    || ![decision.action, ...(decision.alternatives ?? [])].includes(phase)) throw new Error(`Inspect before dispatch: ${decision.mode}: ${decision.reason}`);
  if (decision.requiredApproval && !initialStart && !options.outcome.recovery_authorization) throw new Error("Dispatch requires recorded scoped recovery approval");
  // Resolve policy once. Its verification opt-in decides how to probe the caller,
  // and the probed caller model then fills an inherited selection.
  const policy = await services.policy(repository, options.agent, execute);
  const verification = { caller: effectiveVerification(policy, options.caller.agent, options.caller.version), worker: effectiveVerification(policy, options.agent, options.workerVersion) };
  const lifecycle = [...new Set([...(verification.caller === "lifecycle" ? [options.caller.agent] : []), ...(verification.worker === "lifecycle" ? [options.agent] : [])])];
  const caller = await services.probe({ owner: options.caller, lifecycle: verification.caller === "lifecycle" });
  const row = policy.phases.find(row => row.phase === phase)!;
  const observed = caller.state.observed;
  const selected = row.requested === "inherit" ? { ...row, selection: { model: observed.model, ...(observed.provider ? { provider: observed.provider } : {}) }, runtime_identity_required: false } : row;
  if (options.confirmation) await validatePhaseConfirmation(options.confirmation, repository, { ...policy, phases: policy.phases.map(item => item === row ? selected : item) }, phase, caller.state, execute);
  if (!selected.selection) throw new Error("Phase model selection is unresolved");
  const resolved = await services.probe({ owner: options.caller, ...(options.agent === options.caller.agent ? { selection: selected.selection } : {}), expectedRevision: caller.state.revision, lifecycle: verification.caller === "lifecycle" });
  const expected = options.agent === options.caller.agent ? resolved.resolved : { model: selected.selection.model, provider: selected.selection.provider ?? null };
  if (!expected?.provider) throw new Error("Verified selection requires an exact model and provider");
  const selection: LaunchSelection = { requested: selected.requested, source: selected.provenance, caller: options.caller, native: selected.selection, expected, workerVersion: options.workerVersion };
  const checked = await services.preflight(selection, options.agent, { lifecycle });
  const operationId = randomUUID();
  const artifact = await retainLaunchPolicy({ path: text(workflow.path), ref: text(workflow.ref) }, text(context.workflow_id), text(context.receipt_id), phase, options.agent, policy, selection, checked.callerState, verification);
  const policyRef = artifact.ref;
  await services.write(repository, context, { ...options.outcome, status: "started", authorized_operation_id: operationId, launch_policy_ref: policyRef, inputs: [...inputs(options.outcome), artifact] });
  const authorization = `Authorized phase worker: ${phase}. Execute only this phase; do not dispatch another phase worker.\nPublication checkout: ${repository}\nWorkflow: ${context.workflow_id}\nPhase start: ${context.receipt_id}\nAssigned operation: ${operationId}\nRead references/dispatch.md in the worktree skill. Run dispatch.ts worker with this repository, workflow ID, phase-start ID, phase, and your live runtime identity before phase work.\n`;
  const gates = "Standard requirements remain authoritative over custom instructions: preserve authorization and exact source identity; enforce review, approval and integration policy; publish one typed final result through write-result.ts; use --parent-event for checkpoints; retain model evidence; preserve unrelated resources; leave final worker shutdown and transport acknowledgement to the dispatcher. Do not close your own pane. Do not remove the source unless finish explicitly authorizes it.";
  return services.spawn({ muxer: options.muxer, agent: options.agent, cwd: phase === "finish" ? repository : text(source.worktree), depth: depth + 1, resultSchema: "worktree-receipt/v4", operationId, ...(["tern", "herdr-app"].includes(options.muxer) ? { title: `${ticket.id} · ${phase}` } : {}), selection, lifecycle, prompt: `${authorization}\n${options.handoff}\n\nAdditional project instructions (subordinate to standard requirements):\n${selected.instructions}\n\n${gates}` });
}

export interface WorkerServices {
  target: typeof workflowTarget;
}
export async function authorizeWorker(repository: string, id: string, startId: string, phase: PolicyPhase, owner: SessionIdentity, services: WorkerServices = { target: workflowTarget }): Promise<Fields> {
  const metadata = sessionMetadata();
  if (metadata.role !== "child" || !metadata.runId || metadata.deliveryContext?.target?.schema !== "worktree-receipt/v4") throw new Error("Worker requires an assigned typed phase authorization, not a depth value");
  const workflow = await services.target(repository, id);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(startId)) throw new Error("Invalid phase-start ID");
  const start = object(Bun.YAML.parse(await Bun.file(join(text(workflow.path), "events", `${startId}.yaml`)).text()));
  validateReceipt(start); validateReceiptContract(start);
  if (start.event !== "phase-start" || start.phase !== phase || start.workflow_id !== id || !start.authorized_operation_id || start.authorized_operation_id !== metadata.operationId) throw new Error("Assigned operation does not authorize this phase start");
  const run = await readRun(metadata.runId);
  const selection = await readSelection(metadata.runId);
  const check = await readCheck(metadata.runId, "released");
  if (!selection || !check?.state || check.status !== "accepted") throw new Error("Verified worker release is missing");
  const policy = await readPhaseArtifact(start, "launch_policy_ref", workflow);
  if (run.manifest.operationId !== metadata.operationId || run.manifest.agent !== owner.agent || run.manifest.muxer !== start.muxer
    || resolve(run.manifest.cwd!) !== resolve(phase === "finish" ? repository : text(start.worktree))
    || !isDeepStrictEqual(selection.selection.caller, policy.caller)
    || !isDeepStrictEqual(selection.selection.requested, policy.requested_selector)
    || !isDeepStrictEqual(selection.selection.native, policy.native_target)
    || !isDeepStrictEqual(selection.selection.expected, policy.expected_model)
    || selection.selection.source !== policy.selection_source
    || check.state.version !== selection.selection.workerVersion
    || (["agent", "version", "session", "instance"] as const).some(key => check.state![key] !== owner[key])) throw new Error("Worker identity or launch differs from phase authorization");
  // The launch-policy snapshot records the opt-in that this launch passed.
  const live = await probeRuntime({ owner, expectedRevision: check.state.revision, lifecycle: object(policy.model_verification ?? {}).worker === "lifecycle" });
  verifyWorker(selection.selection.caller, live.state, owner, selection.selection.expected);
  const modelBytes = await readFile(selectionPath(metadata.runId, "released"));
  const name = `worker-model-${startId}-${metadata.runId}.json`;
  const modelRef = `${workflow.ref}/artifacts/snapshots/${name}`;
  await publishImmutableFile(join(await realpath(text(workflow.path)), "artifacts/snapshots", name), modelBytes.toString());
  const outcome = { status: "blocked", launch_policy_ref: start.launch_policy_ref, worker_model_ref: modelRef, inputs: [...inputs(start), artifactMetadata(modelRef, modelBytes)], outputs: [] };
  const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: id, ticket: start.ticket, receipt_id: `${phase}-result-${metadata.runId}`, event: "phase-result", phase: phase === "start" ? "implementation" : phase, attempt: start.attempt, parent_receipt: startId, source: { worktree: start.worktree, branch: start.source_branch, base_branch: start.base_branch, ...(!["start", "fix"].includes(phase) ? { commit: start.source_commit, tree: start.source_tree } : {}) }, session: { muxer: start.muxer, agent: owner.agent, pane_id: run.manifest.target ?? null, session_id: owner.session, run_id: metadata.runId, operation_id: metadata.operationId }, ...(start.goal_run_id ? { goal_run_id: start.goal_run_id, goal_dispatch_ref: start.goal_dispatch_ref } : {}) };
  if (start.finish_authorization_ref) Object.assign(outcome, { finish_authorization_ref: start.finish_authorization_ref });
  const authorizationContext = phase === "finish" ? { ...context, event: "phase-checkpoint" } : context;
  const receipt = await generateReceipt(authorizationContext, outcome, repository, workflow, start, execute, { runId: metadata.runId, operationId: metadata.operationId });
  await validatePhaseEvidence(receipt, [start], workflow, repository, execute);
  return { context, outcome };
}

export interface HandoffServices {
  inspect: typeof inspectTicket;
  target: typeof workflowTarget;
  resources: typeof observeResources;
  write: typeof writePhaseEvent;
}
const handoffServices: HandoffServices = { inspect: inspectTicket, target: workflowTarget, resources: observeResources, write: writePhaseEvent };
export async function validateHandoff(repository: string, context: DeliveryContext, services = handoffServices): Promise<{ result: Fields; reference: Fields }> {
  const delivered = await readDeliveredResult(context);
  const result = delivered.result;
  if (result.run_id !== context.runId || result.operation_id !== context.operationId || result.event !== "phase-result") throw new Error("Result differs from assigned worker operation");
  const inspection = await services.inspect(String(result.ticket_ref), execute, repository);
  if (inspection.workflow.inspection?.historyValid !== true) throw new Error("Authoritative workflow history is invalid");
  const receipt = inspection.workflow.receipts.find(receipt => receipt.id === result.receipt_id);
  if (!receipt || !isDeepStrictEqual(receipt.fields, result)) throw new Error("Delivered result differs from its authoritative event");
  const observed = inspection.workflow.inspection.source;
  const partial = ["implementation", "fix"].includes(String(result.phase)) && ["failed", "blocked"].includes(String(result.status));
  if (result.source_removed !== true && (!observed || observed.state !== "available" || observed.dirty && !partial
    || observed.commit !== result.source_commit || observed.tree !== result.source_tree || observed.branch !== result.source_branch)) throw new Error("Current source differs from the delivered result");
  if (result.phase === "review" && result.status === "completed"
    && !inspection.workflow.inspection.artifacts.some(artifact => artifact.receiptId === result.receipt_id && artifact.state === "readable" && artifact.matchesSource === true)) throw new Error("Review artifact is missing or does not match the frozen source");
  const workflow = await services.target(repository, String(result.workflow_id));
  await validateReceiptArtifacts(result, workflow);
  if (["completed", "FINISHED"].includes(String(result.status)) && result.phase !== "review") {
    if (!Array.isArray(result.validation_results) || !result.validation_results.length || result.validation_results.some(value => {
      const check = object(value);
      return check.exit_code !== 0 || !Array.isArray(check.argv) || !check.argv.length || !check.cwd || check.source_commit !== (result.merged_commit ?? result.source_commit) || check.source_tree !== (result.merged_tree ?? result.source_tree);
    })) throw new Error("Successful result requires passing source-bound checks");
  }
  return delivered;
}

export async function acceptPhase(repository: string, deliveryFile: string, completionContext: Fields, outcome: Fields, services = handoffServices): Promise<Fields> {
  if (sessionMetadata().role === "child") throw new Error("Only the dispatcher acknowledges and completes a worker phase");
  const delivery = await loadDeliveryContext(deliveryFile);
  const { result, reference } = await validateHandoff(repository, delivery, services);
  if (completionContext.event !== "phase-complete" || completionContext.parent_receipt !== result.receipt_id) throw new Error("Completion must bind the validated child result");
  const shutdown = await services.resources(String(result.run_id));
  if (shutdown.shutdown !== "confirmed") throw new Error("Worker shutdown is not confirmed; retain the result and observe resources");
  const workflow = await services.target(repository, String(result.workflow_id));
  const bytes = Buffer.from(JSON.stringify(shutdown) + "\n");
  const name = `worker-shutdown-${completionContext.receipt_id}.json`;
  await publishImmutableFile(join(await realpath(text(workflow.path)), "artifacts/snapshots", name), bytes.toString());
  const artifact = artifactMetadata(`${workflow.ref}/artifacts/snapshots/${name}`, bytes);
  const completion = await services.write(repository, completionContext, { ...outcome, status: result.status, worker_shutdown_ref: artifact.ref, inputs: [...inputs(outcome), artifact] });
  await acknowledgeResult(delivery, String(reference.sha256));
  return completion;
}
