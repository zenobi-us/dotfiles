// Version-scoped native payload readers. Call only from the owning host's
// lifecycle/connection, never from saved settings, transcripts or parent env.
import { identity, ModelSession, nonempty, capabilities, type ModelState, type SessionIdentity } from "./model-state.ts";

// Claude Code selects its provider only from these routing variables in its own
// process environment. A hook inherits that environment from the host, so it
// reads the host's routing, not a parent's. A custom base URL can front any
// backend, so it stays unknown rather than defaulting to Anthropic.
export function claudeProvider(environment: Record<string, string | undefined>): string | null {
  const enabled = (name: string): boolean => Boolean(environment[name]) && !["0", "false"].includes(environment[name]!.toLowerCase());
  const routes = [["CLAUDE_CODE_USE_BEDROCK", "bedrock"], ["CLAUDE_CODE_USE_VERTEX", "vertex"], ["CLAUDE_CODE_USE_FOUNDRY", "foundry"]].filter(([name]) => enabled(name!));
  if (routes.length > 1) return null;
  if (routes.length === 1) return routes[0]![1]!;
  const base = environment.ANTHROPIC_BASE_URL?.trim().replace(/\/+$/, "");
  return !base || base === "https://api.anthropic.com" ? "anthropic" : null;
}

export class ClaudeChannel {
  private session?: ModelSession;
  // `provider` comes from claudeProvider() at the hook boundary. Null means unknown.
  constructor(readonly version: string, owner?: SessionIdentity, initial?: ModelState, readonly provider: string | null = null) {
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
    // The hook payload has no provider. Null is not Anthropic: a session may use
    // Bedrock, Vertex, or an API-compatible endpoint (see claudeProvider).
    return this.session.observe({ model: nonempty(model, "Claude lifecycle model"), provider: this.provider });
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
