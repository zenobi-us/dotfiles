// Owns zot detection and invocation arguments.
import type { AgentModule } from "./types.ts";
import { modelArguments } from "./native-selection.ts";

export const agent = {
  id: "zot",
  contract: "references/agents/zot.md",
  detect: (environment) => environment.AGENT === "zot",
  command: ({ promptFile, selection }) => ["zot", ...modelArguments("zot", selection), "--", `@${promptFile}`],
} satisfies AgentModule;
