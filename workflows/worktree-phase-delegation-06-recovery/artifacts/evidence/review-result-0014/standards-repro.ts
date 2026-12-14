import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { loadTicketWorkflow } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts";
import { recoveryDecision } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts";
import { artifactMetadata } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts";
type MutationData = { policy?: { expected_model: { provider: string | null }; schema?: string }; model?: { state: { observed: { provider: string | null } } }; entries?: Record<string, unknown>[] };
const root = await mkdtemp(join(tmpdir(), "standards-recovery-"));
const exec = async (command: string, args: string[], cwd?: string) => {
  const p = Bun.spawnSync([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  return { code: p.exitCode, stdout: new TextDecoder().decode(p.exitCode ? p.stderr : p.stdout) };
};
async function git(args: string[], input?: string) {
  const p = Bun.spawnSync(["git", "-C", root, ...args], { stdin: input == null ? undefined : Buffer.from(input), stdout: "pipe", stderr: "pipe" });
  if (p.exitCode) throw new Error(new TextDecoder().decode(p.stderr));
  return new TextDecoder().decode(p.stdout).trim();
}
try {
  await git(["init", "--quiet", "-b", "main"]);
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
    if (command === "wt") return { code: 0, stdout: "[]" };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) return { code: 1, stdout: "Fixture worker not live" };
    if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
    return exec(command, args, cwd);
  };
  const runId = "00000000-0000-4000-8000-000000000001";
  async function artifact(name: string, value: unknown) {
    const bytes = Buffer.from(JSON.stringify(value));
    const ref = `${workflowRef}/artifacts/snapshots/${name}.json`;
    await writeFile(join(root, ref), bytes);
    return artifactMetadata(ref, bytes);
  }
  async function scenario(name: string, phase: string, mutate: (data: MutationData) => void) {
    const policy = { schemaVersion: "worktree-launch-policy/v1", workflow_id: "T-1", phase, phase_start: "phase-start", captured_at: "2026-10-01T00:00:00Z", config: { ref: "docs/agents/worktree.toml", present: false, sha256: null }, caller: { agent: "omp", version: "19.4.9", session: "parent", instance: "parent-instance" }, requested_selector: "inherit", selected_agent: "omp", native_target: { model: "selected" }, expected_model: { model: "selected", provider: "fixture" }, instructions: "" };
    const model = { schemaVersion: "muxer-model-check/v1", runId, stage: "released", status: "accepted", state: { schemaVersion: "agent-model-state/v1", agent: "omp", version: "19.4.9", session: "worker", instance: "worker-instance", revision: 1, capturedAt: Date.now(), channel: "fixture", observed: { model: "selected", provider: "fixture" } } };
    mutate({ policy, model });
    const policyRef = await artifact("policy", policy);
    const modelRef = await artifact("model", model);
    const sourcePath = phase === "finish" ? join(root, "removed-source") : root;
    const common = { schemaVersion: "worktree-receipt/v4", workflow_id: "T-1", attempt: 1, repository: root, worktree: sourcePath, workspace_path: sourcePath, source_branch: phase === "finish" ? "feature/T-1" : "main", base_branch: "main", source_commit: commit, source_tree: tree, muxer: "tern", agent: "omp", pane_id: "pane", session_id: "parent", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref, workflow: { store: "repository", root, ref: workflowRef }, inputs: [], outputs: [] };
    const entries: Record<string, unknown>[] = [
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
    console.log(JSON.stringify({ name, historyValid: history.inspection?.historyValid, diagnostics: history.diagnostics, decision: { action: decision.action, mode: decision.mode }, error: history.error }));
    assert.equal(history.inspection?.historyValid, true, name);
  }
  await scenario("valid delegated submit", "submit", () => {});
  await scenario("removed finish without authorization or checkpoint", "finish", ({ entries }) => { if (entries) entries[2].source_removed = true; });
  await scenario("declared delegation missing run operation and all result evidence", "submit", ({ entries }) => { if (entries) for (const key of ["run_id", "operation_id", "launch_policy_ref", "worker_model_ref"]) delete entries[2][key]; });
  await scenario("providerless worker accepted", "submit", ({ policy, model }) => { if (policy) policy.expected_model.provider = null; if (model) model.state.observed.provider = null; });
  await scenario("mixed policy identities accepted", "submit", ({ policy }) => { if (policy) policy.schema = "unexpected/v999"; });
} finally { await rm(root, { recursive: true, force: true }); }
