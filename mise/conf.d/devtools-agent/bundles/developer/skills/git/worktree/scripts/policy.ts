import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolveContextRecord, resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { readContextResolution } from "./context-resolution";

export const POLICY_PHASES = ["start", "review", "fix", "submit", "finish"] as const;
export type PolicyPhase = typeof POLICY_PHASES[number];
export interface NativeSelection { model: string; provider?: string }
type Selection = string | NativeSelection;
interface PhasePolicy { model?: Selection; instructions?: string }
export interface WorktreeConfig {
  schemaVersion: "worktree-config/v1";
  defaults?: PhasePolicy;
  phases?: Partial<Record<PolicyPhase, PhasePolicy>>;
  aliases?: Record<string, Record<string, NativeSelection>>;
  verification?: Record<string, ModelVerification>;
}
// `live` needs a probe that the host answers and a guard at every tool call.
// `lifecycle` accepts the model that the host last reported to its lifecycle
// hooks. It is an explicit opt-in for each agent; the default is `live`.
export const MODEL_VERIFICATIONS = ["live", "lifecycle"] as const;
export type ModelVerification = typeof MODEL_VERIFICATIONS[number];
export interface ResolvedPhasePolicy {
  phase: PolicyPhase;
  agent: string;
  provenance: "phase" | "defaults" | "caller";
  requested: Selection;
  selection: NativeSelection | null;
  runtime_identity_required: boolean;
  instructions: string;
}
export interface PolicyInspection {
  config: { ref: string; root: string; path: string; store: "repository" | "shared"; present: boolean; sha256: string | null };
  phases: ResolvedPhasePolicy[];
  verification: Record<string, ModelVerification>;
}

export function modelVerification(config: Pick<WorktreeConfig, "verification">, agent: string): ModelVerification {
  return config.verification?.[agent] ?? "live";
}

function table(value: unknown, at: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new Error(`${at} must be a table.`);
  return value as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, allowed: readonly string[], at: string): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error(`Unknown ${at} key: ${key}`);
}
function nonempty(value: unknown, at: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${at} must be a non-empty string.`);
}
function native(value: unknown, at: string): NativeSelection {
  const fields = table(value, at);
  keys(fields, ["model", "provider"], at);
  nonempty(fields.model, `${at}.model`);
  if (fields.provider !== undefined) nonempty(fields.provider, `${at}.provider`);
  return fields as unknown as NativeSelection;
}

export function parsePolicy(text: string): WorktreeConfig {
  const config = table(Bun.TOML.parse(text), "config");
  keys(config, ["schemaVersion", "defaults", "phases", "aliases", "verification"], "config");
  if (config.schemaVersion !== "worktree-config/v1") throw new Error("Unsupported worktree configuration version.");
  const aliases = config.aliases === undefined ? {} : table(config.aliases, "aliases");
  if (config.verification !== undefined) {
    for (const [agent, level] of Object.entries(table(config.verification, "verification"))) {
      nonempty(agent, "agent name");
      if (!MODEL_VERIFICATIONS.includes(level as ModelVerification)) throw new Error(`verification.${agent} must be live or lifecycle.`);
    }
  }
  for (const [name, value] of Object.entries(aliases)) {
    if (name === "inherit") throw new Error("The alias name inherit is reserved.");
    nonempty(name, "alias name");
    const targets = table(value, `aliases.${name}`);
    if (!Object.keys(targets).length) throw new Error(`Alias ${name} requires agent mappings.`);
    for (const [agent, target] of Object.entries(targets)) {
      nonempty(agent, "agent name");
      native(target, `aliases.${name}.${agent}`);
    }
  }
  function phase(value: unknown, at: string): void {
    const fields = table(value, at);
    keys(fields, ["model", "instructions"], at);
    if (fields.instructions !== undefined && typeof fields.instructions !== "string") throw new Error(`${at}.instructions must be a string.`);
    if (fields.model !== undefined) {
      if (typeof fields.model === "string") {
        if (fields.model !== "inherit" && !Object.hasOwn(aliases, fields.model)) throw new Error(`Unknown model alias: ${fields.model}`);
      } else native(fields.model, `${at}.model`);
    }
  }
  if (config.defaults !== undefined) phase(config.defaults, "defaults");
  if (config.phases !== undefined) {
    const phases = table(config.phases, "phases");
    keys(phases, POLICY_PHASES, "phases");
    for (const [name, value] of Object.entries(phases)) phase(value, `phases.${name}`);
  }
  return config as unknown as WorktreeConfig;
}

export function resolvePhasePolicy(config: WorktreeConfig, phase: PolicyPhase, agent: string, caller?: NativeSelection): ResolvedPhasePolicy {
  if (!POLICY_PHASES.includes(phase)) throw new Error(`Unknown policy phase: ${phase}`);
  nonempty(agent, "agent");
  const override = config.phases?.[phase];
  const provenance = override?.model !== undefined ? "phase" : config.defaults?.model !== undefined ? "defaults" : "caller";
  const requested = override?.model ?? config.defaults?.model ?? "inherit";
  let selection: NativeSelection | null;
  if (requested === "inherit") selection = caller ? native(caller, "caller") : null;
  else if (typeof requested === "string") {
    const targets = config.aliases?.[requested];
    if (!targets || !Object.hasOwn(targets, agent)) throw new Error(`Alias ${requested} has no mapping for agent ${agent}.`);
    selection = targets[agent]!;
  } else selection = requested;
  const instructions = [config.defaults?.instructions, override?.instructions].filter(value => value !== undefined && value !== "").join("\n\n");
  return { phase, agent, provenance, requested, selection, runtime_identity_required: selection === null, instructions };
}

export function appendPolicyInstructions(handoff: string, instructions: string): string {
  return instructions ? `${handoff}\n\n${instructions}` : handoff;
}

export async function inspectPolicy(repository: string, agent: string, exec: Exec, caller?: NativeSelection): Promise<PolicyInspection> {
  const context = await resolveSharedContext(exec, repository);
  if (!context || context.error) throw new Error(context?.error ?? "Policy inspection requires a repository with a canonical origin.");
  const location = await readContextResolution(await resolveContextRecord(context, { kind: "worktree-config" }));
  let bytes: Buffer | undefined;
  try { bytes = await readFile(location.path); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const config = bytes === undefined ? { schemaVersion: "worktree-config/v1" as const } : parsePolicy(bytes.toString("utf8"));
  return {
    config: { ref: location.ref, root: location.root, path: location.path, store: location.store, present: bytes !== undefined, sha256: bytes === undefined ? null : createHash("sha256").update(bytes).digest("hex") },
    phases: POLICY_PHASES.map(phase => resolvePhasePolicy(config, phase, agent, caller)),
    verification: { ...config.verification },
  };
}
