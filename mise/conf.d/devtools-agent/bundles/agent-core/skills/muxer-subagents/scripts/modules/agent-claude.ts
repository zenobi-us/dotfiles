// Owns claude detection and invocation arguments.
import type { AgentModule } from "./types.ts";
import { modelArguments } from "./native-selection.ts";

export const agent = {
  id: "claude",
  contract: "references/agents/claude.md",
  detect: (environment) => environment.CLAUDECODE === "1",
  command: ({ promptFile, selection }) => ["claude", ...modelArguments("claude", selection), "--", `@${promptFile}`],
} satisfies AgentModule;
