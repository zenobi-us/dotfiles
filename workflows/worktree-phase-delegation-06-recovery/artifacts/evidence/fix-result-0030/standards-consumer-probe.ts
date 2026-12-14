import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { loadTicketWorkflow } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts";
import { recoveryDecision } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts";
import { artifactMetadata } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts";
const spool = import.meta.dir;
type Fields = Record<string, unknown>;
type Model = Fields & { state: Fields };
type Mutation = { policy?: Fields; model?: Model; entries?: Fields[] };
const root = join(spool, "standards-fixture");
await mkdir(root, { recursive: true });
const exec = async (command: string, args: string[], cwd?: string) => {
  const p = Bun.spawnSync([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  return { code: p.exitCode, stdout: new TextDecoder().decode(p.exitCode ? p.stderr : p.stdout) };
};
async function git(args: string[], input?: string) {
  const p = Bun.spawnSync(["git", "-C", root, ...args], { stdin: input == null ? undefined : Buffer.from(input), stdout: "pipe", stderr: "pipe" });
  assert.equal(p.exitCode, 0, new TextDecoder().decode(p.stderr));
  return new TextDecoder().decode(p.stdout).trim();
}
try {
  await git(["init", "--quiet", "-b", "main"]);
  await git(["remote", "add", "origin", "https://github.com/example/fixture.git"]);
  const tree = await git(["mktree"], "");
  const commit = await git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", tree, "-m", "Fixture"]);
  await git(["update-ref", "refs/heads/main", commit]);
  const workflowRef = "workflows/T-1";
  const path = join(root, workflowRef);
  await mkdir(join(path, "events"), { recursive: true });
  await mkdir(join(path, "artifacts/snapshots"), { recursive: true });
  const context = {
    repositoryRoot: root, origin: "https://github.com/example/fixture.git", canonicalOrigin: "github.com/example/fixture", slug: "fixture", root, sharedRoot: root, candidateSharedRoot: join(root, "shared"), alignmentRoot: root, storage: "repository", mode: "repository",
    layout: { tracker: "tracker", tickets: "tracker/tickets", initiatives: "tracker/initiatives", sources: "sources" },
    routes: { alignment: { adapter: "markdown", store: "repository" }, tickets: { adapter: "local-markdown", store: "repository" }, initiatives: { adapter: "markdown", store: "repository" }, workflows: { adapter: "files", store: "repository" }, evidence: { adapter: "files", inherits: "workflows" }, sources: { adapter: "files", inherits: "alignment" } },
  };
  const ticket = { id: "T-1", title: "Fixture", ref: "tracker/tickets/T-1.md", backend: "local-markdown", status: "open", blockedBy: [], body: "" };
  const observe = async (command: string, args: string[], cwd?: string) => {
    assert.ok(!args.some(arg => ["push", "merge", "create", "remove"].includes(arg)), "No external mutation");
    if (command === "wt") return { code: 0, stdout: "[]" };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) return { code: 1, stdout: "Fixture worker not live" };
    if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
    return exec(command, args, cwd);
  };
  const runId = "00000000-0000-4000-8000-000000000001";
  let seq = 0;
  async function artifact(name: string, value: unknown) {
    const bytes = Buffer.from(JSON.stringify(value));
    const ref = `${workflowRef}/artifacts/snapshots/${name}-${seq}.json`;
    await writeFile(join(root, ref), bytes);
    return artifactMetadata(ref, bytes);
  }
  async function scenario(name: string, phase: string, expectedValid: boolean, mutate: (data: Mutation) => void, publication = false) {
    seq++;
    const policy: Fields = { schemaVersion: "worktree-launch-policy/v1", workflow_id: "T-1", phase, phase_start: "phase-start", captured_at: "2026-10-01T00:00:00Z", config: { ref: "docs/agents/worktree.toml", present: false, sha256: null }, caller: { agent: "omp", version: "19.4.9", session: "parent", instance: "parent-instance" }, requested_selector: "inherit", selected_agent: "omp", native_target: { model: "selected" }, expected_model: { model: "selected", provider: "fixture" }, instructions: "" };
    const model: Model = { schemaVersion: "muxer-model-check/v1", runId, stage: "released", status: "accepted", state: { schemaVersion: "agent-model-state/v1", agent: "omp", version: "19.4.9", session: "worker", instance: "worker-instance", revision: 1, capturedAt: Date.parse("2026-10-01T00:00:01Z"), channel: "live-extension", observed: { model: "selected", provider: "fixture" } } };
    mutate({ policy, model });
    const policyRef = await artifact("policy", policy), modelRef = await artifact("model", model);
    const sourcePath = phase === "finish" ? join(root, "removed-source") : root;
    const common = { schemaVersion: "worktree-receipt/v4", workflow_id: "T-1", attempt: 1, repository: root, worktree: sourcePath, workspace_path: sourcePath, source_branch: phase === "finish" ? "feature/T-1" : "main", base_branch: "main", source_commit: commit, source_tree: tree, muxer: "tern", agent: "omp", pane_id: "pane", session_id: "parent", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref, workflow: { store: "repository", root, ref: workflowRef }, inputs: [], outputs: [] };
    const entries: Fields[] = [
      { ...common, receipt_id: "start", phase: "start", event: "phase-start", status: "started", parent_receipt: null, created_at: "2026-10-01T00:00:00Z" },
      { ...common, receipt_id: "phase-start", phase, event: "phase-start", status: "started", parent_receipt: "start", created_at: "2026-10-01T00:00:01Z", launch_policy_ref: policyRef.ref, inputs: [policyRef] },
      { ...common, receipt_id: "result", phase, event: "phase-result", status: "blocked", parent_receipt: "phase-start", created_at: "2026-10-01T00:00:02Z", session_id: "worker", run_id: runId, operation_id: "operation", delegation_contract: "worktree-delegated-phase/v1", launch_policy_ref: policyRef.ref, worker_model_ref: modelRef.ref, inputs: [policyRef, modelRef] },
    ];
    mutate({ entries });
    const before = entries.map(entry => JSON.stringify(entry));
    for (let i = 0; i < entries.length; i++) await writeFile(join(path, "events", `${entries[i].receipt_id}.json`), before[i]);
    const history = await loadTicketWorkflow(context, ticket, observe);
    const decision = recoveryDecision(ticket, { tickets: [ticket] }, history);
    for (let i = 0; i < entries.length; i++) assert.equal(await readFile(join(path, "events", `${entries[i].receipt_id}.json`), "utf8"), before[i]);
    const output: Fields = { name, historyValid: history.inspection?.historyValid, diagnostics: history.diagnostics, decision: { action: decision.action, mode: decision.mode }, preserved: true };
    assert.equal(history.inspection?.historyValid, expectedValid, name);
    assert.equal(decision.mode, expectedValid ? "reconcile" : "blocked", name);
    if (publication) {
      const pc = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: "T-1", ticket: common.ticket, receipt_id: "next-finish", event: "phase-complete", phase: "finish", attempt: 1, parent_receipt: "result", source: { worktree: sourcePath, branch: common.source_branch, base_branch: "main", commit, tree }, session: { muxer: "tern", agent: "omp", pane_id: null, session_id: "parent" } };
      const phaseFile = join(root, "next-phase.json"), outcomeFile = join(root, "next-outcome.json");
      const stopped = await artifact("shutdown", { schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "confirmed", processes: [{ pid: 123, bootId: "00000000-0000-4000-8000-000000000002", startTicks: "42", command: "fixture", state: "stopped" }] });
      await writeFile(phaseFile, JSON.stringify(pc)); await writeFile(outcomeFile, JSON.stringify({ status: "blocked", worker_shutdown_ref: stopped.ref, inputs: [stopped], outputs: [] }));
      const p = Bun.spawnSync(["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts", "--parent-event", "--repository", root, "--phase-context", phaseFile, "--input", outcomeFile], { cwd: root, env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined, MUXER_SUBAGENT_ROLE: undefined }, stdout: "pipe", stderr: "pipe" });
      const published = { exit_code: p.exitCode, stdout: new TextDecoder().decode(p.stdout), stderr: new TextDecoder().decode(p.stderr), eventExists: await Bun.file(join(path, "events/next-finish.yaml")).exists() };
      output.publication = published;
      assert.equal(published.exit_code === 0, expectedValid, name + " publication");
      assert.equal(published.eventExists, expectedValid, name + " event creation");
      if (published.eventExists) await rm(join(path, "events/next-finish.yaml"));
      for (let i = 0; i < entries.length; i++) assert.equal(await readFile(join(path, "events", `${entries[i].receipt_id}.json`), "utf8"), before[i]);
    }
    console.log(JSON.stringify(output));
  }
  await scenario("valid prelaunch control", "submit", true, () => {});
  for (const target of ["policy", "model", "state"]) for (const kind of ["mixed", "unknown", "missing"]) {
    await scenario(`${target} ${kind} rejected`, "submit", false, ({ policy, model }) => { if (!policy || !model) return; const value = target === "policy" ? policy : target === "model" ? model : model.state; if (kind === "mixed") value.schema = "unknown/v999"; else if (kind === "unknown") value.schemaVersion = "unknown/v999"; else delete value.schemaVersion; });
  }
  for (const capture of [undefined, "bad", "2026-02-30T00:00:00Z", "2026-10-01T00:00:01.001Z", "2099-01-01T00:00:00Z"]) await scenario(`invalid capture ${capture} rejected`, "submit", false, ({ policy }) => { if (policy) policy.captured_at = capture; });
  await scenario("capture after worker rejected", "submit", false, ({ model }) => { if (model) model.state.capturedAt = Date.parse("2026-09-30T23:59:59Z"); });
  await scenario("marked removed finish without authorization rejected", "finish", false, ({ entries }) => { if (entries) Object.assign(entries[2], { source_removed: true, worktree_removed: true }); }, true);
  await scenario("missing source_removed rejected", "finish", false, ({ entries }) => { if (entries) entries[2].worktree_removed = true; }, true);
  await scenario("false source_removed rejected", "finish", false, ({ entries }) => { if (entries) Object.assign(entries[2], { source_removed: false, worktree_removed: true }); }, true);
} finally { await rm(root, { recursive: true, force: true }); }
