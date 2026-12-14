// Owns codex detection and invocation arguments.
import type { AgentModule } from "./types.ts";
import { modelArguments } from "./native-selection.ts";

export const agent = {
  id: "codex",
  contract: "references/agents/codex.md",
  detect: (environment) => environment.AGENT === "codex",
  command: ({ muxer, promptFile, selection }) => ["codex", ...(muxer === "herdr-app" ? ["--no-daemon"] : []), ...modelArguments("codex", selection), "--", `@${promptFile}`],
} satisfies AgentModule;
