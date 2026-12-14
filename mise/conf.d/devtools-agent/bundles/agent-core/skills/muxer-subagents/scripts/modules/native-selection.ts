import { fileURLToPath } from "node:url";
import type { AgentId } from "./types.ts";
import type { NativeSelection } from "../runtime/model-state.ts";

export function modelArguments(agent: AgentId, selection?: NativeSelection): string[] {
  if (!selection) return [];
  if (agent === "claude") {
    if (selection.provider) throw new Error("Claude does not expose a native provider selector");
    return ["--model", selection.model];
  }
  if (agent === "codex") return ["--model", selection.model, ...(selection.provider ? ["-c", `model_provider=${JSON.stringify(selection.provider)}`] : [])];
  return [...(selection.provider ? ["--provider", selection.provider] : []), "--model", selection.model];
}
export function workerExtension(agent: "omp" | "pi", selected: boolean): string[] {
  return selected ? ["--extension", fileURLToPath(new URL(`../runtime/worker-${agent}.ts`, import.meta.url))] : [];
}
