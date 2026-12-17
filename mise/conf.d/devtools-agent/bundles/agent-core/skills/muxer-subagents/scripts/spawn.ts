import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseDeliveryContext, type DeliveryContext } from "../../result-delivery/scripts/delivery.ts";
import type { Agent, Muxer } from "./types.ts";
import {
  createRun,
  removeRun,
  runPromptPath,
  updateRunTarget,
  writeRunSignal,
} from "./signals.ts";
import { sessionMetadata } from "./session-context.ts";
import { agents, muxers } from "./modules/index.ts";
import type { AgentModule, MuxerModule } from "./modules/types.ts";
import { observeResources } from "./resources.ts";
import { validateManifest } from "./records.ts";
import { preflightSelection, releaseWorker, saveCheck, saveSelection, selectionPath, type LaunchSelection } from "./runtime/selection.ts";

export type SpawnMuxer = Exclude<Muxer, "unknown-muxer">;
export type SpawnAgent = Exclude<Agent, "unknown-agent">;

export interface SpawnOptions {
  muxer: SpawnMuxer;
  agent: SpawnAgent;
  prompt: string;
  cwd: string;
  depth: number;
  resultSchema: string;
  resultTarget?: string;
  resultRef?: string;
  operationId?: string;
  title?: string;
  selection?: LaunchSelection;
  // Agents that the launch policy opted in to lifecycle verification. See
  // runtime/lifecycle.ts.
  lifecycle?: readonly SpawnAgent[];
}

export interface SpawnResult {
  schemaVersion: "muxer-spawn/v2";
  runId: string;
  target: string;
  parentRunId?: string;
  operationId: string;
  contextFile: string;
  deliveryContext: DeliveryContext;
  resultTarget: NonNullable<DeliveryContext["target"]>;
  selectionEvidence?: string;
}

export async function spawnAgent(options: SpawnOptions): Promise<SpawnResult> {
  await validateManifest();
  if (!options.resultSchema?.trim()) throw new Error("A non-empty result schema is required.");
  if ((options.resultTarget !== undefined) !== (options.resultRef !== undefined)) {
    throw new Error("Provide result target and result reference together.");
  }
  if (options.resultTarget !== undefined) {
    if (!isAbsolute(options.resultTarget) || !statSync(dirname(options.resultTarget)).isDirectory()) {
      throw new Error("Result target must be absolute and its parent directory must exist.");
    }
  }
  const muxer: MuxerModule = muxers[options.muxer];
  const agent: AgentModule = agents[options.agent];
  if (!muxer.supports(agent.id)) {
    throw new Error(`${muxer.id} does not support ${agent.id}.`);
  }
  if (options.title !== undefined) {
    if (!options.title.trim()) throw new Error("A non-empty title is required.");
    if (muxer.id !== "herdr-app" && muxer.id !== "tern") throw new Error(`${muxer.id} does not support custom titles.`);
  }
  if (!Number.isSafeInteger(options.depth) || options.depth < 1 || options.depth > 2) throw new Error("Invalid child depth");
  const selected = options.selection === undefined ? undefined : await preflightSelection(options.selection, agent.id, { lifecycle: options.lifecycle });
  const parentRunId = sessionMetadata().runId;
  const run = await createRun(options.muxer, options.agent, {
    cwd: resolve(options.cwd), operationId: options.operationId, parentRunId,
  });
  let directory: string | undefined;
  let launchAttempted = false;
  try {
    const selectionRecord = selected ? { schemaVersion: "muxer-selection/v1" as const, runId: run.runId, agent: agent.id, ...selected } : undefined;
    if (selectionRecord) await saveSelection(selectionRecord);
    const stateRoot = process.env.XDG_STATE_HOME || join(homedir(), ".local", "state");
    const allocatedDirectory = resolve(stateRoot, "result-delivery", "runs", run.runId);
    mkdirSync(allocatedDirectory, { recursive: true, mode: 0o700 });
    // Canonicalize our spool before assignment; delivery rejects symlinked parents.
    const deliveryDirectory = realpathSync(allocatedDirectory);
    const operationId = options.operationId ?? run.runId;
    const resultPath = options.resultTarget ?? join(deliveryDirectory, "result.json");
    const deliveryContext = parseDeliveryContext({
      schemaVersion: "result-delivery/v2",
      kind: "context",
      audience: "agent",
      mode: "artifact-reference",
      runId: run.runId,
      operationId,
      target: {
        path: resultPath,
        ref: options.resultRef ?? pathToFileURL(resultPath).href,
        schema: options.resultSchema,
      },
    });
    const contextFile = join(deliveryDirectory, "context.json");
    writeFileSync(contextFile, `${JSON.stringify(deliveryContext)}\n`, { mode: 0o600, flag: "wx" });
    const environment: Record<string, string> = {
      XDG_STATE_HOME: resolve(stateRoot),
      RESULT_DELIVERY_CONTEXT: contextFile,
      MUXER_SUBAGENT_RUN_ID: run.runId,
      MUXER_SUBAGENT_ROLE: "child",
      ...(parentRunId ? { MUXER_SUBAGENT_PARENT_RUN_ID: parentRunId } : {}),
      // Empty selects the caller's home-state namespace, not the muxer daemon's runtime directory.
      ...(selected ? { XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR ?? "" } : {}),
    };
    // Native-state muxers retain the prompt until the reported turn ends.
    // Shell-launch muxers remove it when the process exits.
    let handoffFile: string;
    if (muxer.promptLifetime === "turn") {
      handoffFile = runPromptPath(run.runId);
    } else {
      directory = mkdtempSync(join(tmpdir(), "muxer-subagents-"));
      handoffFile = join(directory, "prompt.md");
    }
    const handoff = `${options.prompt}\n\nResult handoff: Read the result-delivery skill. Use the operation CLI or shared delivery library with RESULT_DELIVERY_CONTEXT=${JSON.stringify(contextFile)}. Deliver the required ${JSON.stringify(options.resultSchema)} domain result to ${JSON.stringify(resultPath)}. Do not replace artifact delivery with a chat summary. Completion signals remain separate from domain success.\n`;
    if (selected) writeFileSync(join(dirname(selectionPath(run.runId)), "phase.txt"), handoff, { encoding: "utf8", mode: 0o600, flag: "wx" });
    writeFileSync(handoffFile, selected ? "Wait for the verified launch extension to provide the phase handoff. Without that handoff, do not use tools or perform phase work. Report a blocked launch instead.\\n" : handoff, { encoding: "utf8", mode: 0o600 });
    launchAttempted = true;
    const { target, agentName } = await muxer.launch({
      runId: run.runId,
      cwd: options.cwd,
      depth: options.depth,
      promptFile: handoffFile,
      environment,
      title: options.title,
      agent: {
        id: agent.id,
        argv: agent.command({ muxer: muxer.id, promptFile: handoffFile, selection: selected?.selection.native }),
      },
    });
    await updateRunTarget(run.runId, target, agentName);
    await observeResources(run.runId);
    if (selectionRecord) await releaseWorker(selectionRecord);
    return { schemaVersion: "muxer-spawn/v2", runId: run.runId, target, parentRunId, operationId, contextFile, deliveryContext, resultTarget: deliveryContext.target!, ...(selected ? { selectionEvidence: selectionPath(run.runId) } : {}) };
  } catch (error) {
    if (selected) await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: run.runId, stage: "failed", status: "recovery_required", reason: String(error) });
    if (!launchAttempted) {
      if (directory) rmSync(directory, { recursive: true, force: true });
      await removeRun(run.runId);
      throw error;
    }
    // A muxer can fail after opening a pane. Keep identities and prompts until
    // the caller confirms closure instead of losing a possibly live child.
    await writeRunSignal(run.runId, "failed", "launcher", { detail: "Launch did not confirm a target; resource cleanup is pending." });
    await observeResources(run.runId);
    throw new Error(`Child launch failed; retained run ${run.runId}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
