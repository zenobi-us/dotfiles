#!/usr/bin/env -S mise x -- bun --install=fallback
import { Crust } from "@crustjs/core@^0.0.19";
import { helpPlugin } from "@crustjs/plugins@^0.1.2";
import { writeFile } from "node:fs/promises";
import { acceptPhase, authorizeWorker, launchPhase, prepareStart, validateHandoff } from "./phase-dispatch";
import { loadDeliveryContext } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";
import { POLICY_PHASES, type PolicyPhase } from "./policy";
import type { SessionIdentity } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/model-state";
import { parseSelection } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import type { SpawnAgent, SpawnMuxer } from "../../../../../agent-core/skills/muxer-subagents/scripts/spawn";

function runtime(value: string): SessionIdentity {
  const owner = JSON.parse(value);
  // The muxer parser owns the runtime identity and version contract.
  return parseSelection({ requested: "inherit", source: "caller", caller: owner, native: { model: "identity-validation" }, expected: { model: "identity-validation", provider: "identity-validation" }, workerVersion: owner.version }).caller;
}
async function report(action: () => Promise<unknown>): Promise<void> {
  try { console.log(JSON.stringify(await action(), null, 2)); }
  catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
}
const app = new Crust("worktree-dispatch");
const prepareCmd = new Crust("prepare-start").flags({
  repository: { type: "string", required: true }, "phase-context": { type: "string", required: true }, caller: { type: "string", required: true },
}).run(async ({ flags }) => report(async () => prepareStart({ repository: flags.repository, context: await Bun.file(flags["phase-context"]).json(), caller: runtime(flags.caller) })));
const launchCmd = new Crust("launch").flags({
  repository: { type: "string", required: true },
  "phase-context": { type: "string", required: true },
  input: { type: "string", required: true },
  handoff: { type: "string", required: true },
  caller: { type: "string", required: true },
  muxer: { type: "string", required: true },
  agent: { type: "string", required: true },
  "worker-version": { type: "string", required: true },
  confirmation: { type: "string" },
}).run(async ({ flags }) => report(async () => {
  if (!["tern", "herdr-app", "herdr", "tmux", "zellij"].includes(flags.muxer) || !["omp", "pi", "claude", "codex", "zot"].includes(flags.agent)) throw new Error("Unsupported muxer or agent");
  return launchPhase({ repository: flags.repository, context: await Bun.file(flags["phase-context"]).json(), outcome: await Bun.file(flags.input).json(), handoff: await Bun.file(flags.handoff).text(), caller: runtime(flags.caller), muxer: flags.muxer as SpawnMuxer, agent: flags.agent as SpawnAgent, workerVersion: flags["worker-version"], ...(flags.confirmation ? { confirmation: await Bun.file(flags.confirmation).json() } : {}) });
}));
const workerCmd = new Crust("worker").flags({
  repository: { type: "string", required: true }, id: { type: "string", required: true }, start: { type: "string", required: true }, phase: { type: "string", required: true }, runtime: { type: "string", required: true },
  "phase-context": { type: "string", required: true }, input: { type: "string", required: true },
}).run(async ({ flags }) => report(async () => {
  if (!POLICY_PHASES.includes(flags.phase as PolicyPhase)) throw new Error("Unknown phase");
  const authorized = await authorizeWorker(flags.repository, flags.id, flags.start, flags.phase as PolicyPhase, runtime(flags.runtime));
  await writeFile(flags["phase-context"], JSON.stringify(authorized.context, null, 2) + "\n", { flag: "wx" });
  await writeFile(flags.input, JSON.stringify(authorized.outcome, null, 2) + "\n", { flag: "wx" });
  return authorized.context;
}));
const validateCmd = new Crust("validate").flags({ repository: { type: "string", required: true }, "delivery-context": { type: "string", required: true } }).run(async ({ flags }) => report(async () => (await validateHandoff(flags.repository, await loadDeliveryContext(flags["delivery-context"]))).reference));
const acceptCmd = new Crust("accept").flags({
  repository: { type: "string", required: true }, "delivery-context": { type: "string", required: true }, "phase-context": { type: "string", required: true }, input: { type: "string", required: true },
}).run(async ({ flags }) => report(async () => acceptPhase(flags.repository, flags["delivery-context"], await Bun.file(flags["phase-context"]).json(), await Bun.file(flags.input).json())));
app.use(helpPlugin()).command(prepareCmd).command(launchCmd).command(workerCmd).command(validateCmd).command(acceptCmd).execute();
