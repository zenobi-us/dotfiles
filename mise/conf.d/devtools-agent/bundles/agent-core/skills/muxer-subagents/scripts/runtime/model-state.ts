// Session-selected identity, not provider-internal request routing. No environment
// variable is accepted as evidence; each host activation owns a fresh instance.
import { randomUUID, createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

export type Agent = "omp" | "pi" | "claude" | "codex" | "zot";
export interface ModelIdentity { model: string; provider: string | null }
export interface SessionIdentity { agent: Agent; version: string; session: string; instance: string }
export interface ModelState extends SessionIdentity {
  schemaVersion: "agent-model-state/v1";
  observed: ModelIdentity;
  revision: number;
  capturedAt: number;
  channel: string;
}
export interface NativeSelection { model: string; provider?: string }
export interface Capabilities {
  explicitSelection: boolean;
  callerCapture: boolean;
  nativeAliasResolution: boolean;
  workerObservation: boolean;
  liveRefresh: boolean;
  // Short-lived lifecycle hooks publish the last observed model. A probe can
  // read it only when the launch policy opts in to lifecycle verification.
  lifecycleProbe: boolean;
  scope: string;
}
// OMP uses inspected exact releases. Other hosts retain their verified version floor.
const minimumVersions: Record<Exclude<Agent, "omp">, string> = { pi: "0.83.0", claude: "2.1.294", codex: "0.72.0", zot: "0.4.20" };

function versionCore(version: string): number[] | undefined {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(version);
  return match ? match.slice(1, 4).map(Number) : undefined;
}

function isVerifiedVersion(agent: Agent, version: string): boolean {
  if (agent === "omp") return version === "19.4.9" || version === "19.7.0";
  const actual = versionCore(version);
  const minimum = versionCore(minimumVersions[agent])!;
  if (!actual) return false;
  for (let i = 0; i < 3; i++) if (actual[i] !== minimum[i]) return actual[i] > minimum[i];
  return true;
}

export function capabilities(agent: Agent, version: string): Capabilities {
  if (!isVerifiedVersion(agent, version)) throw new Error(`Unverified ${agent} host version: ${version}`);
  return {
    explicitSelection: true,
    callerCapture: agent !== "codex",
    nativeAliasResolution: agent === "omp",
    workerObservation: agent !== "codex",
    liveRefresh: agent === "omp" || agent === "pi",
    lifecycleProbe: agent === "claude",
    scope: agent === "codex" ? "capture unsupported: no owned app-server runtime producer or activation handoff" : agent === "zot" ? "before_agent_start interception; not hello_ack defaults" : agent === "claude" ? "SessionStart and PostModelSwitch lifecycle; not synchronous tool-boundary capture" : "live extension context",
  };
}
export function nonempty(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Missing ${name}`);
  return value;
}
export function identity(agent: Agent, version: string, session: string): SessionIdentity {
  capabilities(agent, version);
  return { agent, version, session: nonempty(session, "session identity"), instance: randomUUID() };
}
export function sameModel(a: ModelIdentity, b: ModelIdentity): boolean {
  return a.model === b.model && a.provider === b.provider;
}
export function assertBound(state: ModelState, expected: SessionIdentity, now = Date.now(), maxAge = 5000): void {
  if (state.schemaVersion !== "agent-model-state/v1") throw new Error("Unsupported model state schema");
  if (!capabilities(state.agent, state.version).workerObservation) throw new Error(`Model observation is unsupported for ${state.agent}`);
  for (const key of ["agent", "version", "session", "instance"] as const) {
    if (state[key] !== expected[key]) throw new Error(`Mismatched runtime ${key}`);
    nonempty(state[key], key);
  }
  nonempty(state.observed?.model, "observed model");
  if (state.observed.provider !== null) nonempty(state.observed.provider, "observed provider");
  if (!Number.isSafeInteger(state.revision) || state.revision < 1 || !Number.isFinite(state.capturedAt) || now < state.capturedAt || now - state.capturedAt > maxAge) throw new Error("Stale runtime evidence");
}

export class ModelSession {
  private state?: ModelState;
  private stopped = false;
  private readonly listeners = new Set<(state: ModelState) => void>();
  constructor(readonly owner: SessionIdentity, readonly channel: string, initial?: ModelState) {
    if (!capabilities(owner.agent, owner.version).callerCapture) throw new Error(`Model capture is unsupported for ${owner.agent}`);
    nonempty(owner.session, "session identity");
    nonempty(owner.instance, "activation identity");
    if (initial) { assertBound(initial, owner, initial.capturedAt); this.state = initial; }
  }
  observe(model: ModelIdentity, now = Date.now()): ModelState {
    if (this.stopped) throw new Error("Runtime activation ended");
    nonempty(model.model, "observed model");
    if (model.provider !== null) nonempty(model.provider, "observed provider");
    const changed = !this.state || !sameModel(this.state.observed, model);
    this.state = { ...this.owner, schemaVersion: "agent-model-state/v1", observed: { ...model }, revision: (this.state?.revision ?? 0) + Number(changed), capturedAt: now, channel: this.channel };
    if (changed) for (const listener of this.listeners) listener(this.snapshot(now));
    return this.snapshot(now);
  }
  snapshot(now = Date.now()): ModelState {
    if (this.stopped || !this.state) throw new Error("No active model evidence");
    assertBound(this.state, this.owner, now);
    return { ...this.state, observed: { ...this.state.observed } };
  }
  onChange(listener: (state: ModelState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  guard(expected: ModelState): void {
    assertBound(expected, this.owner, expected.capturedAt);
    const current = this.snapshot();
    if (current.revision !== expected.revision || !sameModel(current.observed, expected.observed)) throw new Error("Session model selection changed");
  }
  close(): void { this.stopped = true; this.listeners.clear(); }
}

// Private, session-and-activation-keyed files allow short-lived lifecycle hooks
// to communicate without sharing a cwd singleton or trusting inherited metadata.
export function stateRoot(): string {
  return join(process.env.XDG_RUNTIME_DIR || join(homedir(), ".local", "state"), "agent-model-runtime");
}
export function statePath(owner: SessionIdentity, root = stateRoot()): string {
  const key = JSON.stringify({ agent: owner.agent, version: owner.version, session: owner.session, instance: owner.instance });
  return join(root, createHash("sha256").update(key).digest("hex").slice(0, 32) + ".json");
}
export function publish(state: ModelState, root = stateRoot()): string {
  assertBound(state, state);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const path = statePath(state, root);
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(state), { mode: 0o600, flag: "wx" });
    renameSync(temporary, path);
  } finally { rmSync(temporary, { force: true }); }
  return path;
}
export function readState(owner: SessionIdentity, root = stateRoot(), now = Date.now(), maxAge = 5000): ModelState {
  const state = JSON.parse(readFileSync(statePath(owner, root), "utf8")) as ModelState;
  assertBound(state, owner, now, maxAge);
  return state;
}

/** Reject inherited parent identity and unresolved/provider-incomplete selection. */
export function verifyWorker(caller: SessionIdentity, worker: ModelState, expectedWorker: SessionIdentity, selected: ModelIdentity): void {
  assertBound(worker, expectedWorker);
  if (worker.instance === caller.instance || (worker.agent === caller.agent && worker.session === caller.session)) throw new Error("Parent identity is not worker evidence");
  if (!selected.provider || !worker.observed.provider) throw new Error("Exact provider observation is unsupported");
  if (!sameModel(worker.observed, selected)) throw new Error("Worker model selection mismatch");
}
export function removeState(owner: SessionIdentity, root = stateRoot()): void {
  rmSync(statePath(owner, root), { force: true });
}
