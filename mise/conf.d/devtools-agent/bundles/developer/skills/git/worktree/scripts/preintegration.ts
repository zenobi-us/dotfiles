import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { validateRecord } from "../../../../../agent-core/skills/muxer-subagents/scripts/records";
import { validateReceiptContract } from "./receipt-contract";
import { validateReceipt } from "./receipt-validation";
import { receiptParentIssues } from "./receipt-diagnostics";
import { readPhaseArtifact, validatePhaseEvidence } from "./phase-evidence";
import { Ajv } from "../../../../../agent-core/schema-validator";
import advanceDefinition from "../references/contracts/preintegration-base-advance-approval-v1.json";
import observationDefinition from "../references/contracts/preintegration-observation-v1.json";
import { approvedSourceTransition, sourceTransitionAncestryIssue } from "./source-transition";

type Fields = Record<string, unknown>;
export interface ClosedPrepareFinish { start: Fields; result: Fields; completion: Fields }
export interface PreintegrationObservation {
  start: string; result: string; completion: string; runId: string; operationId: string;
  shutdownRef: string; observedAt: string; baseRef: string; baseAtStart: string; baseAtShutdown: string;
  baseCurrent: string; remote: string; remoteRef: string; remoteBefore: string; remoteCurrent: string;
}
const sourceKeys = ["workflow_id", "ticket_ref", "repository", "worktree", "workspace_path", "source_branch", "base_branch", "source_commit", "source_tree", "attempt"];
const hash = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const { $schema: _dialect, ...advanceSchema } = advanceDefinition;
const validator = new Ajv({ allErrors: true, ownProperties: true, strict: false });
const validAdvanceApproval = validator.compile(advanceSchema);
const { $schema: _observationDialect, ...observationSchema } = observationDefinition;
const validObservation = validator.compile(observationSchema);
export interface RetainedPreintegrationObservation {
  schemaVersion: "worktree-preintegration-observation/v1";
  workflow_id: string;
  observation: PreintegrationObservation;
  commands: { command: string; args: string[]; code: number; stdout: string }[];
}

// A reference string is not closure evidence. The observer below validates the actual artifacts.
export function closedPrepareFinishes(finishes: Fields[]): ClosedPrepareFinish[] | undefined {
  if (!finishes.length || finishes.some(row => row.schemaVersion !== "worktree-receipt/v4" || row.phase !== "finish" || row.checkpoint != null)) return;
  const starts = finishes.filter(row => row.event === "phase-start");
  const attempts: ClosedPrepareFinish[] = [];
  for (const start of starts) {
    const results = finishes.filter(row => row.event === "phase-result" && row.parent_receipt === start.receipt_id);
    if (start.status !== "started" || typeof start.authorized_operation_id !== "string" || !start.authorized_operation_id.trim()
      || typeof start.integration_resolution_authorization !== "string" || !start.integration_resolution_authorization.trim()
      || results.length !== 1) return;
    const result = results[0]!;
    const completions = finishes.filter(row => row.event === "phase-complete" && row.parent_receipt === result.receipt_id);
    if (completions.length !== 1 || result.delegation_contract !== "worktree-delegated-phase/v1"
      || result.operation_id !== start.authorized_operation_id
      || ["run_id", "operation_id", "session_id", "launch_policy_ref", "worker_model_ref"].some(key => typeof result[key] !== "string" || !String(result[key]).trim())
      || result.launch_policy_ref !== start.launch_policy_ref) return;
    const completion = completions[0]!;
    for (const row of [result, completion]) {
      if (sourceKeys.some(key => row[key] !== start[key]) || !["blocked", "failed"].includes(String(row.status))
        || row.failure_step !== "prepare" || row.merged_commit !== null
        || ["pushed", "ticket_completed", "worktree_removed", "workspace_closed"].some(key => row[key] !== false)
        || row.integration_via === "pull-request" || row.pull_request_url != null || row.source_removed === true) return;
    }
    if (completion.status !== result.status || typeof completion.worker_shutdown_ref !== "string" || !completion.worker_shutdown_ref.trim()) return;
    attempts.push({ start, result, completion });
  }
  if (!attempts.length || attempts.length * 3 !== finishes.length) return;
  return attempts;
}

export async function observePreintegration(attempt: ClosedPrepareFinish, entries: Fields[], workflow: Fields, repository: string, exec: Exec): Promise<PreintegrationObservation> {
  return await retainedObservation(attempt, entries, workflow, repository, exec)
    ?? await observeClosedPrepare(attempt, entries, workflow, repository, exec);
}

export async function capturePreintegration(attempt: ClosedPrepareFinish, entries: Fields[], workflow: Fields, repository: string, exec: Exec): Promise<RetainedPreintegrationObservation> {
  const commands: RetainedPreintegrationObservation["commands"] = [];
  const capture: Exec = async (command, args, cwd) => {
    if (cwd != null) throw new Error("Pre-integration capture requires explicit command paths");
    const result = await exec(command, args);
    commands.push({ command, args: [...args], code: result.code, stdout: result.stdout });
    return result;
  };
  const observation = await observeClosedPrepare(attempt, entries, workflow, repository, capture);
  return { schemaVersion: "worktree-preintegration-observation/v1", workflow_id: String(attempt.start.workflow_id), observation, commands };
}

// Historical proof retires only an exact transitioned epoch, never a pending authorization or a later finish.
async function retainedObservation(attempt: ClosedPrepareFinish, entries: Fields[], workflow: Fields, repository: string, exec: Exec): Promise<PreintegrationObservation | undefined> {
  const byId = new Map(entries.map(entry => [entry.receipt_id, entry]));
  const transitioned = entries.find(entry => {
    const approval = byId.get(entry.parent_receipt);
    return approval !== undefined && approval.parent_receipt === attempt.completion.receipt_id && approvedSourceTransition(entry, approval);
  });
  if (!transitioned) return;
  const approval = byId.get(transitioned.parent_receipt)!;
  const ancestry = await sourceTransitionAncestryIssue(transitioned, approval, repository, exec);
  if (ancestry) throw new Error(ancestry.message);
  const objects = await run(exec, "git", ["-C", repository, "rev-parse", `${attempt.start.source_commit}^{tree}`, `${transitioned.source_commit}^{tree}`]);
  if (objects.trim() !== `${attempt.start.source_tree}\n${transitioned.source_tree}`) throw new Error("Historical pre-integration source objects differ");
  const refs = new Set<unknown>();
  for (const holder of entries) {
    if (holder.preintegration_observation_ref == null || refs.has(holder.preintegration_observation_ref)) continue;
    refs.add(holder.preintegration_observation_ref);
    const raw = await readPhaseArtifact(holder, "preintegration_observation_ref", workflow);
    if (!validObservation(raw)) throw new Error(`Invalid retained pre-integration observation: ${validator.errorsText(validObservation.errors)}`);
    const proof = raw as unknown as RetainedPreintegrationObservation;
    if (proof.observation.start !== attempt.start.receipt_id) continue;
    const observedAt = Date.parse(proof.observation.observedAt);
    const ancestors = new Set<unknown>();
    let ancestor: Fields | undefined = holder;
    while (ancestor && !ancestors.has(ancestor.receipt_id)) {
      ancestors.add(ancestor.receipt_id);
      ancestor = byId.get(ancestor.parent_receipt);
    }
    if (!ancestors.has(transitioned.receipt_id)) throw new Error("Historical proof must follow its exact approved source transition");
    if (holder.schemaVersion !== "worktree-receipt/v4" || !["phase-result", "phase-complete"].includes(String(holder.event))
      || proof.workflow_id !== attempt.start.workflow_id || proof.observation.result !== attempt.result.receipt_id
      || proof.observation.completion !== attempt.completion.receipt_id || proof.observation.runId !== attempt.result.run_id
      || proof.observation.operationId !== attempt.result.operation_id || proof.observation.shutdownRef !== attempt.completion.worker_shutdown_ref
      || !Number.isFinite(observedAt) || observedAt < Date.parse(String(attempt.completion.created_at))
      || observedAt > Date.parse(String(holder.created_at))) throw new Error("Historical pre-integration observation does not bind its closed attempt and receipt");
    let index = 0;
    const replay: Exec = async (command, args, cwd) => {
      const recorded = proof.commands[index++];
      if (cwd != null || !recorded || command !== recorded.command || JSON.stringify(args) !== JSON.stringify(recorded.args)) throw new Error("Historical pre-integration command evidence is incomplete or changed");
      if (command === "git" && ["show", "diff-tree", "cat-file", "merge-base"].includes(args[2] ?? "")) {
        const actual = await exec(command, args);
        if (actual.code !== recorded.code || comparableGitOutput(args, actual.code, actual.stdout) !== comparableGitOutput(args, recorded.code, recorded.stdout)) throw new Error("Historical pre-integration Git objects differ from recorded evidence");
        return actual;
      }
      return { code: recorded.code, stdout: recorded.stdout };
    };
    const verified = await observeClosedPrepare(attempt, entries, workflow, repository, replay, true);
    const { observedAt: _newTime, ...actual } = verified;
    const { observedAt: _oldTime, ...expected } = proof.observation;
    if (index !== proof.commands.length || Object.keys(actual).some(key => actual[key as keyof typeof actual] !== expected[key as keyof typeof expected])) throw new Error("Historical pre-integration observations differ from their verified evidence");
    return proof.observation;
  }
}

export async function retainedPreintegrationResults(entries: Fields[], workflow: Fields, repository: string, exec: Exec): Promise<unknown[]> {
  const results: unknown[] = [];
  for (const start of entries.filter(entry => entry.phase === "finish" && entry.event === "phase-start")) {
    const result = entries.find(entry => entry.event === "phase-result" && entry.parent_receipt === start.receipt_id);
    const completion = result && entries.find(entry => entry.event === "phase-complete" && entry.parent_receipt === result.receipt_id);
    const attempt = result && completion && closedPrepareFinishes([start, result, completion])?.[0];
    if (attempt && await retainedObservation(attempt, entries, workflow, repository, exec)) results.push(result!.receipt_id);
  }
  return results;
}

async function observeClosedPrepare(attempt: ClosedPrepareFinish, entries: Fields[], workflow: Fields, repository: string, exec: Exec, historical = false): Promise<PreintegrationObservation> {
  const { start, result, completion } = attempt;
  const byId = new Map(entries.map(row => [row.receipt_id, row]));
  for (const receipt of [start, result, completion]) {
    validateReceiptContract(receipt);
    validateReceipt(receipt);
    const ancestors: Fields[] = [];
    const seen = new Set([receipt.receipt_id]);
    let child = receipt;
    while (child.parent_receipt != null) {
      const parent = byId.get(child.parent_receipt);
      if (!parent || seen.has(parent.receipt_id)) throw new Error("Prepare-only recovery requires an intact authorized parent chain");
      // The workflow inspector owns older repaired envelopes; publication can supply their immutable raw bytes.
      // Validate this phase's links without reinterpreting unrelated pre-repair source identities.
      if ((child === receipt || child.receipt_id === result.receipt_id) && receiptParentIssues(child, parent).some(issue => issue.severity === "error")) throw new Error("Prepare-only recovery requires matching authorized phase links");
      seen.add(parent.receipt_id); ancestors.push(parent); child = parent;
    }
    await validatePhaseEvidence(receipt, ancestors, workflow, repository, exec, byId, historical ? new Set([result.receipt_id]) : undefined);
  }
  const shutdown = await readPhaseArtifact(completion, "worker_shutdown_ref", workflow);
  const router = fileURLToPath(new URL("../../../../../agent-core/skills/muxer-subagents/scripts/router.ts", import.meta.url));
  const live = JSON.parse(await run(exec, router, ["read", String(result.run_id)]));
  const manifest = live.manifest, resources = live.resources;
  validateRecord(resources, "muxer-resources", String(result.run_id));
  const processes = resources.processes as Fields[];
  const retainedModel = await readPhaseArtifact(result, "worker_model_ref", workflow);
  const released = Array.isArray(live.modelChecks) ? live.modelChecks.filter((check: Fields) => check.stage === "released") : [];
  if (released.length !== 1 || !isDeepStrictEqual(released[0], retainedModel) || !isDeepStrictEqual(resources, shutdown)) throw new Error("Canonical released model or shutdown observation differs from retained worker evidence");
  if (manifest?.runId !== result.run_id || manifest?.operationId !== result.operation_id || manifest?.agent !== result.agent
    || resources.shutdown !== "confirmed" || !processes.length || processes.some(row => row.state !== "stopped")
    || !["completed", "failed", "cancelled"].includes(live.signal?.state)
    || !live.modelChecks?.some((row: Fields) => (row.state as Fields | undefined)?.session === result.session_id)) throw new Error("Prepare-only worker is active or its live identity is unverified");
  const begin = Math.floor(Date.parse(String(start.created_at)) / 1000) * 1000;
  const end = Math.ceil(Date.parse(String(shutdown.observedAt)) / 1000) * 1000;
  if (!Number.isFinite(begin) || !Number.isFinite(end) || end < begin || Date.parse(String(result.created_at)) > end) throw new Error("Prepare-only execution interval is unverified");
  const baseRef = `refs/heads/${start.base_branch}`;
  await run(exec, "git", ["-C", repository, "check-ref-format", baseRef]);
  const remote = typeof start.remote === "string" ? start.remote : "origin";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(remote)) throw new Error("Prepare-only remote identity is invalid");
  const remoteRef = `refs/heads/${start.base_branch}`;
  const trackingRef = `refs/remotes/${remote}/${start.base_branch}`;
  const fetchUrls = await run(exec, "git", ["-C", repository, "remote", "get-url", "--all", remote]);
  const pushUrls = await run(exec, "git", ["-C", repository, "remote", "get-url", "--push", "--all", remote]);
  if (fetchUrls !== pushUrls || fetchUrls.trim().split("\n").length !== 1) throw new Error("Prepare-only remote destinations differ");
  const approvalHolders = entries.filter(row => row.preintegration_base_advance_approval_ref != null);
  let approval: Fields | undefined;
  const approvalRefs = new Set<unknown>();
  for (const holder of approvalHolders) {
    if (approvalRefs.has(holder.preintegration_base_advance_approval_ref)) continue;
    approvalRefs.add(holder.preintegration_base_advance_approval_ref);
    const candidate = await readPhaseArtifact(holder, "preintegration_base_advance_approval_ref", workflow);
    if (!validAdvanceApproval(candidate)) throw new Error(`Invalid pre-integration advance approval: ${validator.errorsText(validAdvanceApproval.errors)}`);
    if (candidate.finish_start !== start.receipt_id) continue;
    if (approval || candidate.workflow_id !== start.workflow_id || candidate.run_id !== result.run_id || candidate.operation_id !== result.operation_id
      || candidate.base_ref !== baseRef || candidate.remote !== remote || candidate.remote_ref !== remoteRef) throw new Error("Base advance approval does not bind this exact finish");
    approval = candidate;
  }
  const base = await refInterval(repository, baseRef, begin, end, exec, approval);
  const tracking = await refInterval(repository, trackingRef, begin, Date.now(), exec);
  const observed = (await run(exec, "git", ["-C", repository, "ls-remote", "--heads", remote, remoteRef])).trim().split(/\s+/);
  if (observed.length !== 2 || observed[1] !== remoteRef || observed[0] !== tracking.before) throw new Error("Remote target changed or its earlier observation is unavailable");
  if (approval && (approval.base_before !== base.before || approval.remote_before !== observed[0])) throw new Error("Base advance approval differs from independent target observations");
  for (const tip of [base.current, observed[0]!]) {
    await run(exec, "git", ["-C", repository, "cat-file", "-e", `${tip}^{commit}`]);
    const contains = await exec("git", ["-C", repository, "merge-base", "--is-ancestor", String(start.source_commit), tip]);
    if (contains.code !== 1) throw new Error("Source integration is present or its absence cannot be verified");
  }
  await run(exec, "git", ["-C", repository, "merge-base", "--is-ancestor", base.atEnd, base.current]);
  // Reflogs cover start through independently confirmed shutdown, including interactive time after delivery.
  // Only exact separately approved commits can explain ref movement inside that interval.
  return {
    start: String(start.receipt_id), result: String(result.receipt_id), completion: String(completion.receipt_id),
    runId: String(result.run_id), operationId: String(result.operation_id), shutdownRef: String(completion.worker_shutdown_ref), observedAt: new Date().toISOString(),
    baseRef, baseAtStart: base.before, baseAtShutdown: base.atEnd, baseCurrent: base.current,
    remote, remoteRef, remoteBefore: tracking.before, remoteCurrent: observed[0]!,
  };
}

async function refInterval(repository: string, ref: string, begin: number, end: number, exec: Exec, approval?: Fields): Promise<{ before: string; atEnd: string; current: string }> {
  const text = await run(exec, "git", ["-C", repository, "reflog", "show", "--date=iso-strict", "--format=%H %gD", `--since=${new Date(begin - 86400000).toISOString()}`, ref]);
  // Include one older entry even if the last change was more than a day before execution.
  const anchor = await run(exec, "git", ["-C", repository, "reflog", "show", "-1", "--date=iso-strict", "--format=%H %gD", `--until=${new Date(begin).toISOString()}`, ref]);
  const rows = [...new Set((text + "\n" + anchor).trim().split("\n").filter(Boolean))].map(line => {
    const match = /^([a-f0-9]{40}|[a-f0-9]{64}) .+@\{([^}]+)\}$/.exec(line);
    if (!match || !Number.isFinite(Date.parse(match[2]!))) throw new Error("Target reflog cannot establish an execution interval");
    return { commit: match[1]!, time: Date.parse(match[2]!) };
  });
  const prior = rows.find(row => row.time < begin);
  if (!prior) throw new Error("The earlier target reflog is unavailable");
  const advances = rows.filter(row => row.time >= begin && row.time <= end).reverse();
  const allowed = approval?.allowed_advances as { commit: string; tree: string; parents: string[]; paths: string[] }[] | undefined;
  if (advances.length !== (allowed?.length ?? 0)) throw new Error("Target changed during execution without exact independent base-advance approval");
  let atEnd = prior.commit;
  for (let index = 0; index < advances.length; index++) {
    const actual = advances[index]!, expected = allowed![index]!;
    if (actual.commit !== expected.commit || expected.parents.length !== 1 || expected.parents[0] !== atEnd) throw new Error("An intermediate base advance is unknown or rewrites history");
    const identity = (await run(exec, "git", ["-C", repository, "show", "-s", "--format=%T%n%P", actual.commit])).trim().split("\n");
    const paths = (await run(exec, "git", ["-C", repository, "diff-tree", "--no-commit-id", "--name-only", "-r", "-z", actual.commit])).split("\0").filter(Boolean).sort();
    if (identity[0] !== expected.tree || identity[1] !== expected.parents.join(" ")
      || JSON.stringify(paths) !== JSON.stringify([...expected.paths].sort())) throw new Error("The approved base commit tree, parents or paths differ from Git");
    atEnd = actual.commit;
  }
  const current = (await run(exec, "git", ["-C", repository, "rev-parse", "--verify", `${ref}^{commit}`])).trim();
  if (!hash.test(current)) throw new Error("Target ref is unavailable");
  return { before: prior.commit, atEnd, current };
}
function comparableGitOutput(args: string[], code: number, stdout: string): string {
  return args[2] === "merge-base" && args[3] === "--is-ancestor" && (code === 0 || code === 1) && /^\s*$/.test(stdout) ? "" : stdout;
}

async function run(exec: Exec, command: string, args: string[]): Promise<string> {
  const value = await exec(command, args);
  if (value.code !== 0) throw new Error(`Pre-integration observation failed: ${command} (exit ${value.code}): ${value.stdout}`);
  return value.stdout;
}
