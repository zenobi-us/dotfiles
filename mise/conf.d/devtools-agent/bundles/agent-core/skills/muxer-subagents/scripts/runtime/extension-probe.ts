import type { ModelState } from "./model-state";

interface ProbeRequest {
  session: string;
  resolve(state: ModelState): void;
  reject(error: unknown): void;
}
interface EventBus {
  emit(event: string, data: unknown): void;
  on(event: string, handler: (data: unknown) => void): () => void;
}

export function serveRuntimeProbe(events: EventBus, capture: () => Promise<ModelState>): void {
  events.on("agent_model_runtime_probe", data => {
    const request = data as ProbeRequest;
    void capture().then(state => {
      if (state.session !== request.session) throw new Error("Runtime probe session changed");
      request.resolve(state);
    }).catch(request.reject);
  });
}

export function requestRuntimeProbe(events: Pick<EventBus, "emit">, session: string): Promise<ModelState> {
  const { promise, resolve, reject } = Promise.withResolvers<ModelState>();
  const timer = setTimeout(() => reject(new Error("Live model capture is unavailable for this entrypoint")), 2000);
  events.emit("agent_model_runtime_probe", {
    session,
    resolve: (state: ModelState) => { clearTimeout(timer); resolve(state); },
    reject: (error: unknown) => { clearTimeout(timer); reject(error); },
  } satisfies ProbeRequest);
  return promise;
}
