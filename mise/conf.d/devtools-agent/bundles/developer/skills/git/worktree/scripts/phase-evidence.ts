import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { validateReceiptArtifacts } from "./receipt-size";
import { receiptParentIssues } from "./receipt-diagnostics";
import type { ReceiptDiagnostic } from "./receipt-diagnostics";
import { validateReceiptContract } from "./receipt-contract";
import { validateRecord } from "../../../../../agent-core/skills/muxer-subagents/scripts/records";
import { validateModelCheck } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import { Ajv } from "../../../../../agent-core/schema-validator";
import { contractIdentity } from "./contract-identity";
import { approvedSourceTransition, sourceTransitionAncestryIssue } from "./source-transition";
import policyDefinition from "../references/contracts/launch-policy-v1.json";
import authorizationDefinition from "../references/contracts/finish-authorization-v1.json";
import { retainedPreintegrationResults } from "./preintegration";

const artifactAjv = new Ajv({ allErrors: true, ownProperties: true, strict: false });
artifactAjv.addFormat("date-time", value => {
  if (!/^\d{4}-\d{2}-\d{2}[tT](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:[zZ]|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) || !Number.isFinite(Date.parse(value))) return false;
  const date = new Date(value.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.slice(0, 10);
});
const { $schema: _policyDialect, ...policySchema } = policyDefinition;
const { $schema: _authorizationDialect, ...authorizationSchema } = authorizationDefinition;
const validPolicy = artifactAjv.compile(policySchema);
const validAuthorization = artifactAjv.compile(authorizationSchema);

type Fields = Record<string, unknown>;
function record(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Phase evidence requires an object");
  return value as Fields;
}

function validateAuthorization(authorization: Fields): void {
  contractIdentity(authorization, "worktree-finish-authorization", 1);
  if (!validAuthorization(authorization)) throw new Error(`Invalid finish authorization: ${artifactAjv.errorsText(validAuthorization.errors)}`);
}
export async function readPhaseArtifact(receipt: Fields, key: string, workflow: Fields): Promise<Fields> {
  const ref = receipt[key];
  const entries = [...(Array.isArray(receipt.inputs) ? receipt.inputs : []), ...(Array.isArray(receipt.outputs) ? receipt.outputs : [])];
  const artifact = entries.find(entry => entry?.ref === ref);
  if (typeof ref !== "string" || !artifact) throw new Error(`Phase requires checksum-bound ${key}`);
  await validateReceiptArtifacts({ schemaVersion: "worktree-receipt/v4", inputs: [artifact], outputs: [] }, workflow);
  const prefix = String(workflow.ref) + "/";
  const local = ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;
  const bytes = await Bun.file(resolve(String(workflow.path), local)).bytes();
  if (bytes.byteLength !== artifact.bytes || artifact.sha256 !== createHash("sha256").update(bytes).digest("hex")) throw new Error("Phase artifact changed during reading");
  return record(JSON.parse(new TextDecoder().decode(bytes)));
}

export function phaseStart(receipt: Fields, ancestors: Fields[]): Fields | undefined {
  let child = receipt;
  for (const parent of ancestors) {
    const errors = receiptParentIssues(child, parent).filter(issue => issue.severity === "error");
    if (errors.length) throw new Error(errors.map(issue => issue.message).join("\n"));
    if (parent.phase !== (receipt.phase === "implementation" ? "start" : receipt.phase) || parent.attempt !== receipt.attempt) return undefined;
    if (parent.event === "phase-start") return parent;
    if (parent.event !== "phase-checkpoint") return undefined;
    child = parent;
  }
}

function sameArtifact(receipt: Fields, start: Fields, key: string): boolean {
  const left = [...(Array.isArray(receipt.inputs) ? receipt.inputs : []), ...(Array.isArray(receipt.outputs) ? receipt.outputs : [])].find(entry => entry?.ref === receipt[key]);
  const right = [...(Array.isArray(start.inputs) ? start.inputs : []), ...(Array.isArray(start.outputs) ? start.outputs : [])].find(entry => entry?.ref === start[key]);
  return receipt[key] === start[key] && Boolean(left && right && ["sha256", "bytes", "media_type"].every(field => left[field] === right[field]));
}
function delegatedResult(receipt: Fields, ancestors: Fields[]): boolean {
  if (receipt.schemaVersion !== "worktree-receipt/v4" || receipt.event !== "phase-result" || !["implementation", "review", "fix", "submit", "finish"].includes(String(receipt.phase))) return false;
  const start = phaseStart(receipt, ancestors);
  const delegated = receipt.delegation_contract != null || Boolean(start?.authorized_operation_id)
    || ["submit", "finish"].includes(String(receipt.phase)) && (receipt.run_id != null || receipt.operation_id != null
      || Boolean(start?.launch_policy_ref && start.session_id !== receipt.session_id));
  if (delegated) {
    if (receipt.delegation_contract !== "worktree-delegated-phase/v1") throw new Error("Delegated publication requires its declared phase contract");
    validateReceiptContract(receipt);
  }
  return delegated;
}

export async function validatePhaseEvidence(receipt: Fields, ancestors: Fields[], workflow: Fields, repository: string, exec: Exec, history?: ReadonlyMap<unknown, Fields>, retiredResults?: ReadonlySet<unknown>): Promise<void> {
  if (receipt.schemaVersion !== "worktree-receipt/v4") return;
  const delegated = delegatedResult(receipt, ancestors);
  if (receipt.launch_policy_ref != null) {
    const policy = await readPhaseArtifact(receipt, "launch_policy_ref", workflow);
    contractIdentity(policy, "worktree-launch-policy", 1);
    if (!validPolicy(policy)) throw new Error(`Invalid launch-policy snapshot: ${artifactAjv.errorsText(validPolicy.errors)}`);
    const capture = Date.parse(String(policy.captured_at));
    const start = receipt.event === "phase-start" ? receipt : ancestors.find(parent => parent.event === "phase-start" && parent.receipt_id === policy.phase_start);
    if (capture > Date.parse(String(receipt.created_at)) || start && capture > Date.parse(String(start.created_at))) throw new Error("Launch policy capture must precede its phase start");
    const config = record(policy.config), caller = record(policy.caller), native = record(policy.native_target);
    if (policy.workflow_id !== receipt.workflow_id
      || policy.phase !== (receipt.phase === "implementation" ? "start" : receipt.phase)
      || (config.present ? !/^[a-f0-9]{64}$/.test(String(config.sha256)) : config.sha256 !== null)
      || ["agent", "version", "session", "instance"].some(key => typeof caller[key] !== "string" || !caller[key])
      || typeof native.model !== "string" || policy.requested_selector == null) throw new Error("Invalid launch-policy snapshot");
    if (receipt.event === "phase-start" && policy.phase_start !== receipt.receipt_id) throw new Error("Launch policy belongs to a different phase start");
    if (receipt.event === "phase-result" && policy.selected_agent !== receipt.agent) throw new Error("Result agent differs from retained launch policy");
  }
  if (receipt.finish_authorization_ref != null) validateAuthorization(await readPhaseArtifact(receipt, "finish_authorization_ref", workflow));
  if (delegated) {
    const start = phaseStart(receipt, ancestors);
    if (!start || !start.launch_policy_ref || !sameArtifact(receipt, start, "launch_policy_ref")) throw new Error("Delegated publication requires its matching phase-start launch policy");
    const policy = await readPhaseArtifact(receipt, "launch_policy_ref", workflow);
    if (start.authorized_operation_id != null && receipt.operation_id !== start.authorized_operation_id) throw new Error("Worker result belongs to a different authorized operation");
    const check = await readPhaseArtifact(receipt, "worker_model_ref", workflow);
    validateModelCheck(check, String(receipt.run_id), "released");
    const state = record(check.state), expected = record(policy.expected_model), observed = record(state.observed);
    const workerState = check.state!;
    if (Date.parse(String(policy.captured_at)) > workerState.capturedAt) throw new Error("Launch policy capture must precede the worker observation");
    if (check.status !== "accepted"
      || state.session !== receipt.session_id || state.agent !== receipt.agent
      || policy.worker_version != null && state.version !== policy.worker_version
      || state.session === record(policy.caller).session || observed.model !== expected.model || observed.provider !== expected.provider) throw new Error("Worker model evidence does not match the selected launch and actual child session");
    for (const checkpoint of ancestors.slice(0, ancestors.indexOf(start))) {
      if (checkpoint.run_id !== receipt.run_id || checkpoint.operation_id !== receipt.operation_id || checkpoint.session_id !== receipt.session_id) throw new Error("Finish checkpoint belongs to a different worker");
    }
    if (receipt.phase === "finish") await authorizeRemovedFinish(receipt, repository, workflow, ancestors, exec, history, retiredResults);
  }
  if (receipt.event === "phase-complete" && ancestors[0] && delegatedResult(ancestors[0], ancestors.slice(1))) {
    const shutdown = await readPhaseArtifact(receipt, "worker_shutdown_ref", workflow);
    validateRecord(shutdown, "muxer-resources", String(ancestors[0].run_id));
    if (shutdown.schemaVersion !== "muxer-resources/v2" || shutdown.runId !== ancestors[0].run_id || shutdown.shutdown !== "confirmed"
      || !Array.isArray(shutdown.processes) || !shutdown.processes.length || shutdown.processes.some(row => record(row).state !== "stopped")) throw new Error("Parent completion requires separate confirmed worker shutdown evidence");
    if (Date.parse(String(shutdown.observedAt)) < Date.parse(String(ancestors[0].created_at))) throw new Error("Worker shutdown observation predates its result");
  }
}

export async function inspectPhaseEvidence(entries: { ref: string; fields: Fields }[], workflow: Fields, repository: string, exec: Exec): Promise<ReceiptDiagnostic[]> {
  const diagnostics: ReceiptDiagnostic[] = [];
  const byId = new Map(entries.map(({ fields }) => [fields.receipt_id, fields]));
  const retiredResults = new Set<unknown>();
  if (entries.some(entry => entry.fields.preintegration_observation_ref != null)) {
    try {
      for (const id of await retainedPreintegrationResults(entries.map(entry => entry.fields), workflow, repository, exec)) retiredResults.add(id);
    } catch (error) {
      const ref = entries.find(entry => entry.fields.preintegration_observation_ref != null)!.ref;
      diagnostics.push({ ref, code: "invalid_phase_evidence", severity: "error", message: error instanceof Error ? error.message : String(error) });
    }
  }
  for (const { ref, fields } of entries) {
    if (fields.retired_source_cleanup_ref == null) continue;
    try {
      for (const id of await retiredFinishResults(fields, byId, workflow, repository, exec)) retiredResults.add(id);
    } catch (error) {
      diagnostics.push({ ref, code: "invalid_phase_evidence", severity: "error", message: error instanceof Error ? error.message : String(error) });
    }
  }
  for (const { ref, fields } of entries) {
    if (fields.schemaVersion !== "worktree-receipt/v4") continue;
    const ancestors: Fields[] = [];
    const seen = new Set([fields.receipt_id]);
    let parent = byId.get(fields.parent_receipt);
    while (parent && !seen.has(parent.receipt_id)) {
      seen.add(parent.receipt_id);
      ancestors.push(parent);
      parent = byId.get(parent.parent_receipt);
    }
    try { await validatePhaseEvidence(fields, ancestors, workflow, repository, exec, byId, retiredResults); }
    catch (error) {
      diagnostics.push({ ref, code: "invalid_phase_evidence", severity: "error", message: error instanceof Error ? error.message : String(error) });
    }
  }
  return diagnostics;
}

export async function authorizeRemovedFinish(identity: Fields, repository: string, workflow: Fields, ancestors: Fields[], exec: Exec, history?: ReadonlyMap<unknown, Fields>, retiredResults?: ReadonlySet<unknown>): Promise<void> {
  const start = phaseStart(identity, ancestors);
  const checkpoints = start ? ancestors.slice(0, ancestors.indexOf(start)) : [];
  const removalRecorded = removalBoundary(identity) || checkpoints.some(removalBoundary);
  if (removalRecorded && (identity.source_removed === false || identity.worktree_removed === false)) throw new Error("Finish removal claims conflict with the durable removal boundary");
  if (!removalRecorded) {
    try { await realpath(String(identity.worktree)); return; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    // Later cleanup must not retroactively turn an earlier nonremoved result into removed-source delivery.
    if (history && laterRemovalRecorded(identity, history)) return;
    if (retiredResults?.has(identity.receipt_id)) return;
  }
  const source: Fields = { worktree: identity.worktree, branch: identity.source_branch, base_branch: identity.base_branch, commit: identity.source_commit, tree: identity.source_tree };
  const checkpoint = ancestors[0];
  if (!start || checkpoint?.event !== "phase-checkpoint" || checkpoint.checkpoint !== "worktree_removed"
    || checkpoint.worktree_removed !== true || checkpoint.pushed !== true || checkpoint.ticket_completed !== true
    || !start.finish_authorization_ref || !sameArtifact(identity, start, "finish_authorization_ref")) throw new Error("Removed-source child delivery requires explicit authorization and a durable worktree_removed checkpoint");
  for (const checkpoint of ancestors.slice(0, ancestors.indexOf(start))) {
    if (["run_id", "operation_id", "session_id", "agent", "muxer"].some(key => checkpoint[key] !== identity[key])) throw new Error("Finish checkpoint belongs to a different worker");
  }
  const authorization = await readPhaseArtifact(identity, "finish_authorization_ref", workflow);
  validateAuthorization(authorization);
  const authorizedSource = record(authorization.source);
  const common = await exec("git", ["-C", repository, "rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const recordedCommon = await exec("git", ["-C", String(identity.repository), "rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const objects = await exec("git", ["-C", repository, "rev-parse", String(source.commit) + "^{commit}", String(source.commit) + "^{tree}"]);
  if (objects.code !== 0 || objects.stdout.trim() !== source.commit + "\n" + source.tree) throw new Error("Removed source objects do not match frozen identity");
  if (common.code !== 0 || authorization.schemaVersion !== "worktree-finish-authorization/v1"
    || authorization.allow_source_removal !== true || typeof authorization.authorization !== "string" || !authorization.authorization.trim()
    || authorization.workflow_id !== identity.workflow_id || authorization.phase_start !== start.receipt_id
    || recordedCommon.code !== 0 || await realpath(recordedCommon.stdout.trim()) !== await realpath(common.stdout.trim())
    || authorization.repository_common_dir !== await realpath(common.stdout.trim())
    || ["worktree", "branch", "base_branch", "commit", "tree"].some(key => authorizedSource[key] !== source[key])) throw new Error("Removed-source delivery authorization does not match frozen source and repository identity");
}

function removalBoundary(receipt: Fields): boolean {
  return receipt.phase === "finish" && (receipt.source_removed === true || receipt.worktree_removed === true || receipt.checkpoint === "worktree_removed");
}

const sourceFields = ["worktree", "workspace_path", "source_branch", "base_branch", "source_commit", "source_tree"] as const;

async function retiredFinishResults(observation: Fields, history: ReadonlyMap<unknown, Fields>, workflow: Fields, repository: string, exec: Exec): Promise<unknown[]> {
  const chain: Fields[] = [];
  const seen = new Set([observation.receipt_id]);
  let child = observation;
  while (child.parent_receipt != null) {
    const parent = history.get(child.parent_receipt);
    if (!parent || seen.has(parent.receipt_id) || receiptParentIssues(child, parent).some(issue => issue.severity === "error")) {
      throw new Error("Retired source cleanup requires an intact parent chain");
    }
    chain.push(parent);
    seen.add(parent.receipt_id);
    child = parent;
  }
  const [cleanup, approval] = chain;
  if (observation.schemaVersion !== "worktree-receipt/v4" || observation.phase !== "finish" || observation.event !== "operator-approval"
    || observation.status !== "approved" || cleanup?.phase !== "finish" || cleanup.event !== "phase-start" || cleanup.status !== "started"
    || approval?.phase !== "finish" || approval.event !== "operator-approval" || approval.status !== "approved") {
    throw new Error("Retired source cleanup proof must follow its approved finish start");
  }
  validateReceiptContract(observation);
  const transitionIndex = chain.findIndex((entry, index) => {
    const parent = chain[index + 1];
    return index >= 2 && parent != null && approvedSourceTransition(entry, parent);
  });
  const transition = chain[transitionIndex], original = chain[transitionIndex + 1];
  if (!transition || !original || original.worktree === transition.worktree
    || sourceFields.some(key => cleanup[key] !== transition[key])) {
    throw new Error("Retired source cleanup requires an approved transition to the reviewed source");
  }
  const ancestry = await sourceTransitionAncestryIssue(transition, original, repository, exec);
  if (ancestry) throw new Error(ancestry.message);
  const objects = await exec("git", ["-C", repository, "rev-parse", `${original.source_commit}^{tree}`, `${transition.source_commit}^{tree}`]);
  if (objects.code !== 0 || objects.stdout.trim() !== `${original.source_tree}\n${transition.source_tree}`) {
    throw new Error("Retired source cleanup does not match the frozen source trees");
  }
  for (const receipt of [cleanup, approval]) {
    const target = record(receipt.original_checkout_disposition);
    if (target.worktree !== original.worktree || target.branch !== original.source_branch || target.expected_commit !== original.source_commit
      || target.remove_checkout !== true || target.delete_branch !== false) {
      throw new Error("Retired source cleanup does not match the approved checkout removal");
    }
  }
  const proof = await readPhaseArtifact(observation, "retired_source_cleanup_ref", workflow);
  const target = record(proof.target), command = record(proof.command), state = record(proof.independent_observations);
  const observedAt = Date.parse(String(proof.observed_at));
  if (!(observedAt >= Date.parse(String(cleanup.created_at)) && observedAt <= Date.parse(String(observation.created_at)))
    || target.path !== original.worktree || target.branch !== original.source_branch || target.expected_commit !== original.source_commit
    || command.exit_code !== 0 || command.branch_outcome !== "not_attempted"
    || state.path_absent !== true || state.worktree_registration_absent !== true || state.branch_retained_at !== original.source_commit
    || state.worker_shutdown !== "confirmed") {
    throw new Error("Retired source cleanup proof does not establish removal of the approved checkout");
  }
  // This proves what happened later, not that an earlier worker delivered from a removed checkout.
  const results = chain.slice(transitionIndex + 2).filter(result =>
    result.phase === "finish" && result.event === "phase-result" && ["blocked", "failed", "FINISH_FAILED"].includes(String(result.status))
    && result.worktree_removed === false && result.worktree_preserved === true && result.source_removed !== true
    && sourceFields.every(key => result[key] === original[key]));
  if (!results.length) throw new Error("Retired source cleanup proof has no matching preserved finish result");
  return results.map(result => result.receipt_id);
}

function laterRemovalRecorded(receipt: Fields, history: ReadonlyMap<unknown, Fields>): boolean {
  for (const later of history.values()) {
    if (later.phase !== "finish" || !["phase-checkpoint", "phase-result"].includes(String(later.event))
      || later.worktree_removed !== true || later.pushed !== true || later.ticket_completed !== true || later.merged_commit == null
      || ["workflow_id", "ticket_ref", "repository", "worktree", "workspace_path", "source_branch", "base_branch", "source_commit", "source_tree"].some(key => later[key] !== receipt[key])) continue;
    validateReceiptContract(later);
    const seen = new Set<unknown>();
    let child = later;
    while (!seen.has(child.receipt_id)) {
      seen.add(child.receipt_id);
      const parent = history.get(child.parent_receipt);
      if (!parent || receiptParentIssues(child, parent).some(issue => issue.severity === "error")) break;
      if (parent.receipt_id === receipt.receipt_id) return true;
      child = parent;
    }
  }
  return false;
}

export interface ArtifactMetadata {
  kind: string;
  ref: string;
  sha256: string;
  bytes: number;
  media_type: string;
}
export function artifactMetadata(ref: string, bytes: Uint8Array): ArtifactMetadata {
  return { kind: "snapshot", ref, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.byteLength, media_type: "application/json" };
}
