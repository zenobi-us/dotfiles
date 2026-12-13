// Version-scoped native payload readers. Call only from the owning host's
// lifecycle/connection, never from saved settings, transcripts or parent env.
import { identity, ModelSession, nonempty, capabilities, type ModelState, type SessionIdentity } from "./model-state.ts";

export class ClaudeChannel {
  private session?: ModelSession;
  constructor(readonly version: string, owner?: SessionIdentity, initial?: ModelState) {
    capabilities("claude", version);
    if (owner) {
      if (owner.agent !== "claude" || owner.version !== version) throw new Error("Mismatched Claude activation");
      this.session = new ModelSession(owner, "claude-lifecycle", initial);
    }
  }
  receive(input: Record<string, unknown>): ModelState | undefined {
    const sessionId = nonempty(input.session_id, "Claude session_id");
    // Subagents share session_id with their parent. They are not the main worker.
    if (input.agent_id) throw new Error("Claude subagent model capture is unsupported");
    if (input.hook_event_name === "SessionStart") {
      this.session?.close();
      this.session = new ModelSession(identity("claude", this.version, sessionId), "claude-lifecycle");
    }
    if (!this.session || this.session.owner.session !== sessionId) throw new Error("Mismatched or missing Claude lifecycle activation");
    if (input.hook_event_name === "SessionEnd") { this.session.close(); return undefined; }
    const model = input.hook_event_name === "SessionStart" ? input.model : input.hook_event_name === "PostModelSwitch" ? input.to_model : undefined;
    // Claude does not expose a provider on this channel. Null is not Anthropic:
    // a session may use Bedrock, Vertex, or an API-compatible endpoint.
    return this.session.observe({ model: nonempty(model, "Claude lifecycle model"), provider: null });
  }
}

export class ZotChannel {
  private version?: string;
  private session?: ModelSession;
  receive(frame: Record<string, unknown>): ModelState | undefined {
    if (frame.type === "hello_ack") {
      if (frame.protocol_version !== 1) throw new Error("Unsupported Zot extension protocol");
      this.version = nonempty(frame.zot_version, "Zot version");
      capabilities("zot", this.version);
      return undefined; // hello_ack model has no session binding and may be stale.
    }
    if (frame.type === "event" && (frame.event === "session_start" || frame.event === "session_end")) {
      this.session?.close(); this.session = undefined;
      return undefined;
    }
    if (frame.type !== "event_intercept" || frame.event !== "before_agent_start") return undefined;
    if (!this.version) throw new Error("Missing Zot handshake");
    const id = nonempty(frame.session_id, "Zot session_id");
    if (this.session?.owner.session !== id) {
      this.session?.close();
      this.session = new ModelSession(identity("zot", this.version, id), "zot-before-agent-start");
    }
    return this.session!.observe({ model: nonempty(frame.model, "Zot model"), provider: nonempty(frame.provider, "Zot provider") });
  }
  guard(expected: ModelState): void {
    if (!this.session) throw new Error("No Zot session evidence");
    this.session.guard(expected);
  }
  close(): void { this.session?.close(); }
}
