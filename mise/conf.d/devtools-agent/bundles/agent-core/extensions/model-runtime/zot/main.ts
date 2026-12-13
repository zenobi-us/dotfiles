#!/usr/bin/env -S mise exec -- bun
// Zot's subprocess protocol is not Pi's extension API. Subscribe only to the
// model-bearing interception and session boundaries, never transcript events.
import { createInterface } from "node:readline";
import { ZotChannel } from "../../../skills/muxer-subagents/scripts/runtime/channels.ts";
import { publish, removeState, type ModelState } from "../../../skills/muxer-subagents/scripts/runtime/model-state.ts";

if (import.meta.main) {
  const channel = new ZotChannel();
  let state: ModelState | undefined;
  const emit = (frame: object): void => { process.stdout.write(JSON.stringify(frame) + "\n"); };
  emit({ type: "hello", name: "agent-model-runtime", version: "1.0.0", capabilities: ["events"] });
  const lines = createInterface({ input: process.stdin });
  try {
    for await (const line of lines) {
      const frame = JSON.parse(line);
      if (frame.type === "shutdown") { emit({ type: "shutdown_ack" }); break; }
      const captured = channel.receive(frame);
      if (frame.type === "hello_ack") {
        emit({ type: "subscribe", events: ["session_start", "session_end"], intercept: ["before_agent_start"] });
        emit({ type: "ready" });
      }
      if (frame.type === "event" && ["session_start", "session_end"].includes(frame.event)) {
        if (state) removeState(state);
        state = undefined;
      }
      if (captured) {
        if (state && state.instance !== captured.instance) removeState(state);
        state = captured;
        publish(captured);
        const owner = { agent: state.agent, version: state.version, session: state.session, instance: state.instance };
        emit({ type: "event_intercept_response", id: frame.id, system_prompt: `${frame.system_prompt}\n\nRuntime model lifecycle identity: ${JSON.stringify(owner)}. Live tool-boundary refresh is unsupported; do not treat lifecycle state as a delegation probe.` });
      }
    }
  } catch (error) { console.error(String(error)); process.exitCode = 1; }
  finally { lines.close(); channel.close(); if (state) removeState(state); }
}
