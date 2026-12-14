// Owns omp detection and invocation arguments.
import { fileURLToPath } from "node:url";
import type { AgentModule } from "./types.ts";
import { modelArguments, workerExtension } from "./native-selection.ts";

export const agent = {
  id: "omp",
  contract: "references/agents/omp.md",
  detect: (environment) => environment.OMPCODE === "1",
  command: ({ muxer, promptFile, selection }) => [
    "omp",
    ...modelArguments("omp", selection),
    ...workerExtension("omp", Boolean(selection)),
    ...(muxer === "tern" ? ["--extension", fileURLToPath(new URL("../omp-completion.ts", import.meta.url))] : []),
    "--", `@${promptFile}`,
  ],
} satisfies AgentModule;
