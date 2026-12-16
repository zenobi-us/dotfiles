// The host answers each probe from its current context. A file or inherited
// parent environment alone cannot satisfy a live delegation probe.
import { createServer, createConnection, type Server } from "node:net";
import { chmodSync, mkdirSync, rmSync } from "node:fs";
import { ModelSession, identity, nonempty, publish, removeState, statePath, stateRoot, assertBound, capabilities, type Agent, type ModelState, type NativeSelection, type SessionIdentity, type ModelIdentity } from "./model-state.ts";
import { probeLifecycle } from "./lifecycle.ts";

export interface LiveContext {
  session(): string;
  model(): ModelIdentity;
  resolve(selection: NativeSelection): ModelIdentity;
  changes?(): Iterable<ModelIdentity>;
}
export interface ProbeResult { state: ModelState; requested?: NativeSelection; resolved?: ModelIdentity }
// `lifecycle` lets an agent without a live probe answer from its lifecycle hook
// record. Only a launch policy that opted in to lifecycle verification sets it.
export interface ProbeRequest { owner: SessionIdentity; selection?: NativeSelection; expectedRevision?: number; lifecycle?: boolean }

export class LiveRuntime {
  private context?: LiveContext;
  private session?: ModelSession;
  private server?: Server;
  private socket?: string;
  private changeHandlers = new Set<(state: ModelState) => void>();
  constructor(readonly agent: Agent, readonly version: string, readonly root = stateRoot()) {
    if (!capabilities(agent, version).liveRefresh) throw new Error(`Live refresh is unsupported for ${agent}`);
  }
  owner(): SessionIdentity {
    if (!this.session) throw new Error("Runtime not initialized");
    return this.session.owner;
  }
  onChange(handler: (state: ModelState) => void): () => void {
    this.changeHandlers.add(handler);
    return () => { this.changeHandlers.delete(handler); };
  }
  async refresh(context: LiveContext): Promise<ModelState> {
    this.context = context;
    const sessionId = nonempty(context.session(), "host session identity");
    if (this.session?.owner.session !== sessionId) {
      await this.closeActivation();
      this.context = context;
      const session = new ModelSession(identity(this.agent, this.version, sessionId), "live-extension");
      this.session = session;
      session.onChange(state => { for (const handler of this.changeHandlers) handler(state); });
      mkdirSync(this.root, { recursive: true, mode: 0o700 });
      this.socket = statePath(session.owner, this.root).replace(/\.json$/, ".sock");
      this.server = createServer(client => {
        client.setTimeout(2000, () => client.destroy());
        let input = "";
        client.on("data", chunk => {
          input += chunk.toString();
          if (input.length > 8192) { client.destroy(); return; }
          if (!input.includes("\n")) return;
          try { client.end(JSON.stringify({ result: this.probe(JSON.parse(input)) }) + "\n"); }
          catch (error) { client.end(JSON.stringify({ error: String(error) }) + "\n"); }
        });
        client.on("error", () => { /* The caller can disconnect before the host replies. */ });
      });
      const ready = Promise.withResolvers<void>();
      this.server.once("error", ready.reject);
      this.server.listen(this.socket, () => { chmodSync(this.socket!, 0o600); ready.resolve(); });
      await ready.promise;
      this.server.unref();
    }
    for (const model of context.changes?.() ?? []) this.session!.observe(model);
    const state = this.session!.observe(context.model());
    publish(state, this.root);
    return state;
  }
  probe(request: ProbeRequest): ProbeResult {
    if (!this.context || !this.session) throw new Error("Runtime not initialized");
    if (this.context.session() !== this.session.owner.session) throw new Error("Session switched; refresh required");
    for (const model of this.context.changes?.() ?? []) this.session.observe(model);
    const state = this.session.observe(this.context.model());
    assertBound(state, request.owner);
    if (request.expectedRevision !== undefined && request.expectedRevision !== state.revision) throw new Error("Session model selection changed");
    publish(state, this.root);
    if (!request.selection) return { state };
    nonempty(request.selection.model, "native model selector");
    const resolved = this.context.resolve(request.selection);
    nonempty(resolved.model, "resolved model");
    return { state, requested: { ...request.selection }, resolved };
  }
  private async closeActivation(): Promise<void> {
    if (this.session) { removeState(this.session.owner, this.root); this.session.close(); }
    if (this.server) {
      const closed = Promise.withResolvers<void>();
      this.server.close(() => closed.resolve());
      await closed.promise;
    }
    if (this.socket) rmSync(this.socket, { force: true });
    this.server = undefined; this.socket = undefined; this.session = undefined;
  }
  async close(): Promise<void> { this.context = undefined; await this.closeActivation(); this.changeHandlers.clear(); }
}

export async function probeRuntime(request: ProbeRequest, root = stateRoot()): Promise<ProbeResult> {
  const supported = capabilities(request.owner.agent, request.owner.version);
  if (!supported.liveRefresh) {
    if (request.lifecycle && supported.lifecycleProbe) return probeLifecycle(request, root);
    throw new Error(`Live refresh is unsupported for ${request.owner.agent}`);
  }
  const socket = statePath(request.owner, root).replace(/\.json$/, ".sock");
  const { promise, resolve, reject } = Promise.withResolvers<ProbeResult>();
  const client = createConnection(socket);
  let input = "";
  const fail = (error: Error): void => { client.destroy(); reject(error); };
  client.setTimeout(2000, () => fail(new Error("Runtime probe timed out")));
  client.on("error", fail);
  client.on("connect", () => client.write(JSON.stringify(request) + "\n"));
  client.on("data", chunk => {
    input += chunk.toString();
    if (input.length > 16384) fail(new Error("Oversized runtime response"));
  });
  client.on("end", () => {
    try {
      const response = JSON.parse(input);
      if (response.error) throw new Error(response.error);
      const result = response.result as ProbeResult;
      assertBound(result.state, request.owner);
      if (request.expectedRevision !== undefined && result.state.revision !== request.expectedRevision) throw new Error("Session model selection changed");
      if (request.selection && (!result.resolved || !result.requested)) throw new Error("Unresolved native selection");
      resolve(result);
    } catch (error) { reject(error); }
  });
  return promise;
}
