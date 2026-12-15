import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { inspectTicket } from "./inspect";
import { execute, launchPhase, prepareStart, workflowTarget, writePhaseEvent, type Fields, type LaunchServices } from "./phase-dispatch";
import type { LiveRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import { parseDeliveryContext } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";

export async function checkStartPreparation(directory: string, caller: LiveRuntime, services: LaunchServices): Promise<void> {
  const repository = join(directory, "initial"), source = join(directory, "initial-source");
  await mkdir(repository);
  async function git(...args: string[]): Promise<string> {
    const result = await execute("git", ["-C", repository, ...args]);
    assert.equal(result.code, 0, result.stdout); return result.stdout.trim();
  }
  await git("init", "--quiet", "-b", "main");
  await git("remote", "add", "origin", `https://github.com/example/${randomUUID()}.git`);
  const tree = await git("hash-object", "-w", "-t", "tree", "/dev/null");
  const commit = await git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", tree, "-m", "Initial tracker");
  await git("update-ref", "refs/heads/main", commit);
  await mkdir(join(repository, "docs/agents"), { recursive: true });
  await mkdir(join(repository, "tracker/tickets"), { recursive: true });
  await writeFile(join(repository, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\n---\n");
  const ticket = { id: "T-1", ref: "tracker/tickets/T-1.md", backend: "local-markdown" };
  const ticketFile = join(repository, ticket.ref);
  const ticketText = (status: string) => `---\nid: T-1\ntitle: Initial start\nwork_status: ${status}\nblocked_by: []\n---\n`;
  await writeFile(ticketFile, ticketText("unclaimed"));
  let created = false, spawns = 0, policyReads = 0;
  const inspect: LaunchServices["inspect"] = (ref, _exec, cwd) => inspectTicket(ref, async (command, args, working) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: created ? [{ branch: "feature/T-1", path: source }] : [] }) }
    : execute(command, args, working), cwd);
  const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: ticket.id, ticket, receipt_id: "initial-start", event: "phase-start", phase: "start", attempt: 1, parent_receipt: null,
    source: { worktree: source, branch: "feature/T-1", base_branch: "main", commit, tree }, session: { muxer: "tern", agent: "omp", pane_id: "parent", session_id: caller.owner().session } };
  const local: LaunchServices = { ...services, inspect, target: workflowTarget, write: writePhaseEvent,
    policy: async (...args) => { policyReads++; return services.policy(...args); },
    spawn: async options => {
      spawns++;
      const target = join(directory, "initial-result.json"), runId = randomUUID();
      const deliveryContext = parseDeliveryContext({ schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId, operationId: options.operationId,
        target: { path: target, ref: pathToFileURL(target).href, schema: "worktree-receipt/v4" } });
      return { schemaVersion: "muxer-spawn/v2", runId, operationId: options.operationId!, target: "initial-pane", contextFile: join(directory, "initial-context.json"), deliveryContext, resultTarget: deliveryContext.target! };
    } };
  const options = { repository, context, caller: caller.owner(), outcome: {} as Fields, handoff: "Initial start requirements.", muxer: "tern" as const, agent: "omp" as const, workerVersion: "19.4.9" };
  assert.equal((await inspect(ticket.ref, execute, repository)).decision.mode, "begin");
  const artifact = await prepareStart(options, local);
  options.outcome = { initial_preparation_ref: artifact.ref, inputs: [artifact], outputs: [{ kind: "receipt", ref: context.receipt_id }] };
  // Normal preparation claims the ticket and creates a new source at the pinned base.
  await writeFile(ticketFile, ticketText("claimed"));
  await mkdir(source);
  await writeFile(join(source, ".git"), `gitdir: ${join(repository, ".git")}\n`);
  await git("update-ref", "refs/heads/feature/T-1", commit);
  await git("symbolic-ref", "HEAD", "refs/heads/feature/T-1");
  created = true;
  assert.equal((await inspect(ticket.ref, execute, repository)).decision.requiredApproval, true);
  await assert.rejects(prepareStart(options, local), /without existing source/);
  await assert.rejects(launchPhase({ ...options, outcome: {} }, local), /scoped recovery approval/);
  const wrongCaller = { ...caller.owner(), instance: randomUUID() };
  await assert.rejects(launchPhase({ ...options, caller: wrongCaller }, local), /differs from caller-owned source/);
  assert.equal(spawns, 0);
  await launchPhase(options, local);
  assert.equal(spawns, 1); assert.equal(policyReads, 1);
  const workflow = await workflowTarget(repository, ticket.id);
  assert.deepEqual((await readdir(join(String(workflow.path), "events"))).filter(name => name.endsWith(".yaml")), ["initial-start.yaml"]);
  assert.equal((await readdir(join(String(workflow.path), "artifacts/snapshots"))).filter(name => name.startsWith("launch-policy-")).length, 1);
  const start = Bun.YAML.parse(await readFile(join(String(workflow.path), "events/initial-start.yaml"), "utf8")) as Fields;
  assert.equal(start.initial_preparation_ref, artifact.ref);
  await assert.rejects(launchPhase(options, local), /differs from caller-owned source/);
  assert.equal(spawns, 1);
  console.log("Real inspector: caller-owned initial start launches once; unknown prior source stays blocked; one policy snapshot and one start");
}
