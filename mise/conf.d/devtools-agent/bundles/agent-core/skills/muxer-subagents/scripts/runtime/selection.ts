import { watch } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { runSignalPath, writeRunSignal } from "../signals.ts";
import { publishFile, readRecord } from "../records.ts";
import { probeRuntime, type LiveRuntime, type ProbeResult } from "./live.ts";
import { assertBound, capabilities, nonempty, sameModel, verifyWorker, type Agent, type ModelIdentity, type ModelState, type NativeSelection, type SessionIdentity } from "./model-state.ts";
import { Ajv } from "../../../../schema-validator.ts";
import checkDefinition from "../../references/contracts/muxer-model-check-v1.json";
import stateDefinition from "../../references/contracts/agent-model-state-v1.json";

const { $schema: _stateDialect, ...stateSchema } = stateDefinition;
const modelAjv = new Ajv({ allErrors: true, ownProperties: true, strict: false });
modelAjv.addSchema(stateSchema, "agent-model-state-v1.json");
const validModelCheck = modelAjv.compile<ModelCheck>(checkDefinition);

export interface LaunchSelection {
  requested: string | NativeSelection;
  source: "caller" | "defaults" | "phase";
  caller: SessionIdentity;
  native: NativeSelection;
  expected: ModelIdentity;
  workerVersion: string;
}
export interface SelectionRecord {
  schemaVersion: "muxer-selection/v1";
  runId: string;
  agent: Agent;
  selection: LaunchSelection;
  callerState: ModelState;
}
export interface ModelCheck {
  schemaVersion: "muxer-model-check/v1";
  runId: string;
  stage: "startup" | "released" | "changed" | "failed";
  status: "accepted" | "recovery_required";
  state?: ModelState;
  reason?: string;
}
function object(value: unknown, fields: string[], name: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Invalid ${name}`);
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => !fields.includes(key)) || fields.some(key => !(key in record))) throw new Error(`Invalid ${name} fields`);
  return record;
}
function native(value: unknown): NativeSelection {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid native selection");
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => key !== "model" && key !== "provider")) throw new Error("Invalid native selection fields");
  nonempty(record.model, "native model");
  if (record.provider !== undefined) nonempty(record.provider, "native provider");
  return record as unknown as NativeSelection;
}
export function parseSelection(value: unknown): LaunchSelection {
  const record = object(value, ["requested", "source", "caller", "native", "expected", "workerVersion"], "launch selection");
  if (!["caller", "defaults", "phase"].includes(String(record.source))) throw new Error("Invalid selection source");
  if (typeof record.requested === "string") nonempty(record.requested, "requested selector"); else native(record.requested);
  native(record.native);
  const expected = object(record.expected, ["model", "provider"], "expected model");
  nonempty(expected.model, "expected model"); nonempty(expected.provider, "expected provider");
  const caller = object(record.caller, ["agent", "version", "session", "instance"], "caller identity");
  for (const value of Object.values(caller)) nonempty(value, "caller identity");
  capabilities(caller.agent as Agent, String(caller.version));
  nonempty(record.workerVersion, "worker version");
  return record as unknown as LaunchSelection;
}
// `lifecycle` lists the agents that the launch policy opted in to lifecycle
// verification. Any other caller or worker needs a live probe.
export interface PreflightOptions { lifecycle?: readonly Agent[] }
export async function preflightSelection(value: unknown, agent: Agent, options: PreflightOptions = {}): Promise<{ selection: LaunchSelection; callerState: ModelState }> {
  const selection = parseSelection(value);
  const worker = capabilities(agent, selection.workerVersion);
  if (!worker.liveRefresh && !(options.lifecycle?.includes(agent) && worker.lifecycleProbe)) throw new Error(`Verified launch is unsupported for ${agent}: no synchronous worker guard`);
  const inherited = selection.source === "caller" || selection.requested === "inherit";
  if (inherited && selection.caller.agent !== agent) throw new Error("Cross-agent inheritance is unsupported");
  const sameAgent = selection.caller.agent === agent;
  const caller = await probeRuntime({ owner: selection.caller, ...(sameAgent ? { selection: selection.native } : {}), lifecycle: options.lifecycle?.includes(selection.caller.agent) });
  if (sameAgent) {
    if (!caller.resolved || !sameModel(caller.resolved, selection.expected)) throw new Error("Native selector does not resolve to the expected identity");
  } else if (!sameModel({ model: selection.native.model, provider: selection.native.provider ?? null }, selection.expected)) {
    throw new Error("Cross-agent selection requires an exact provider and model");
  }
  if (inherited && !sameModel(caller.state.observed, selection.expected)) throw new Error("Inherited selection does not match the caller");
  return { selection, callerState: caller.state };
}
export function selectionPath(runId: string, stage?: ModelCheck["stage"]): string {
  return join(dirname(runSignalPath(runId)), stage ? `model-${stage}.json` : "selection.json");
}
export async function saveSelection(record: SelectionRecord): Promise<void> {
  await publishFile(selectionPath(record.runId), JSON.stringify(record) + "\n");
}
export async function saveCheck(check: ModelCheck): Promise<void> {
  await publishFile(selectionPath(check.runId, check.stage), JSON.stringify(check) + "\n");
}
export async function readSelection(runId: string): Promise<SelectionRecord | undefined> {
  let value: unknown;
  try { value = await readRecord(selectionPath(runId)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
  const record = object(value, ["schemaVersion", "runId", "agent", "selection", "callerState"], "selection record");
  if (record.schemaVersion !== "muxer-selection/v1" || record.runId !== runId) throw new Error("Unsupported selection record identity");
  const selection = parseSelection(record.selection);
  capabilities(record.agent as Agent, selection.workerVersion);
  const state = record.callerState as ModelState;
  assertBound(state, selection.caller, state.capturedAt);
  return record as unknown as SelectionRecord;
}
export async function readCheck(runId: string, stage: ModelCheck["stage"]): Promise<ModelCheck | undefined> {
  let value: unknown;
  try { value = await readRecord(selectionPath(runId, stage)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
  validateModelCheck(value, runId, stage);
  return value;
}
export function validateModelCheck(value: unknown, runId: string, stage: ModelCheck["stage"]): asserts value is ModelCheck {
  if (!validModelCheck(value)) throw new Error(`Invalid model check record: ${modelAjv.errorsText(validModelCheck.errors)}`);
  const record = value;
  if (record.runId !== runId || record.stage !== stage) throw new Error("Model check does not match its run and stage");
  if (record.state) assertBound(record.state, record.state, record.state.capturedAt);
}
export async function waitCheck(runId: string, stage: ModelCheck["stage"], timeoutMs: number): Promise<ModelCheck> {
  const directory = dirname(selectionPath(runId));
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const changed = Promise.withResolvers<void>();
    const watcher = watch(directory, () => changed.resolve());
    const timer = setTimeout(changed.resolve, Math.max(0, deadline - Date.now()));
    try {
      const check = await readCheck(runId, stage);
      if (check) return check;
      if (Date.now() >= deadline) throw new Error(`Worker ${stage} handshake timed out`);
      await changed.promise;
    } finally { clearTimeout(timer); watcher.close(); }
  }
}
export async function releaseWorker(record: SelectionRecord, timeoutMs = 15000): Promise<ModelCheck> {
  const startup = await waitCheck(record.runId, "startup", timeoutMs);
  if (startup.status !== "accepted" || !startup.state) throw new Error(startup.reason ?? "Worker startup rejected");
  if (startup.state.agent !== record.agent || startup.state.version !== record.selection.workerVersion) throw new Error("Unexpected worker host");
  // A selection record for an agent without a live probe exists only after a
  // lifecycle opt-in passed preflight.
  const worker = await probeRuntime({ owner: startup.state, selection: record.selection.native, expectedRevision: startup.state.revision, lifecycle: !capabilities(record.agent, record.selection.workerVersion).liveRefresh });
  verifyWorker(record.selection.caller, worker.state, startup.state, record.selection.expected);
  if (!worker.resolved || !sameModel(worker.resolved, record.selection.expected)) throw new Error("Worker native selector mismatch");
  const release: ModelCheck = { schemaVersion: "muxer-model-check/v1", runId: record.runId, stage: "released", status: "accepted", state: worker.state };
  await saveCheck(release);
  return release;
}

// One explicitly loaded worker extension owns this gate. A rejection remains
// sticky even if the user changes back to the original model later.
export class WorkerGate {
  private baseline?: ModelState;
  private failure?: string;
  private starting?: Promise<void>;
  private handoffDelivered = false;
  constructor(readonly runId: string, readonly runtime: LiveRuntime) {}
  async start(): Promise<void> {
    this.starting ??= this.startOnce();
    return this.starting;
  }
  async handoff(): Promise<string | undefined> {
    await this.start();
    await this.guard();
    if (this.handoffDelivered) return;
    const path = join(dirname(selectionPath(this.runId)), "phase.txt");
    const content = await readFile(path, "utf8");
    await rm(path);
    this.handoffDelivered = true;
    return content;
  }
  private async startOnce(): Promise<void> {
    const record = await readSelection(this.runId);
    if (!record) throw new Error("Missing worker launch selection");
    let worker: ProbeResult | undefined;
    try {
      worker = this.runtime.probe({ owner: this.runtime.owner(), selection: record.selection.native });
      if (worker.state.agent !== record.agent || worker.state.version !== record.selection.workerVersion) throw new Error("Unexpected worker host");
      verifyWorker(record.selection.caller, worker.state, worker.state, record.selection.expected);
      if (!worker.resolved || !sameModel(worker.resolved, record.selection.expected)) throw new Error("Worker native selector mismatch");
      this.baseline = worker.state;
      await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: this.runId, stage: "startup", status: "accepted", state: worker.state });
      const release = await waitCheck(this.runId, "released", 20000);
      if (release.status !== "accepted" || !release.state || release.state.instance !== this.baseline.instance || release.state.session !== this.baseline.session) throw new Error("Worker release rejected");
      await this.guard();
    } catch (error) {
      this.failure = String(error);
      if (!await readCheck(this.runId, "startup")) await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: this.runId, stage: "startup", status: "recovery_required", ...(worker ? { state: worker.state } : {}), reason: this.failure });
      throw error;
    }
  }
  async guard(): Promise<void> {
    if (this.failure) throw new Error(this.failure);
    if (!this.baseline) throw new Error("Worker startup is not authorized");
    let current: ModelState | undefined;
    try {
      current = this.runtime.probe({ owner: this.baseline }).state;
      if (current.revision !== this.baseline.revision || !sameModel(current.observed, this.baseline.observed)) throw new Error("Session model selection changed");
    } catch (error) {
      this.failure = `Recovery required; preserve actual effects: ${String(error)}`;
      await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: this.runId, stage: "changed", status: "recovery_required", ...(current ? { state: current } : {}), reason: this.failure });
      await writeRunSignal(this.runId, "failed", "agent", { detail: this.failure });
      throw new Error(this.failure);
    }
  }
}
