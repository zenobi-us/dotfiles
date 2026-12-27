// Uses disposable Git repositories; inspection itself must not write workflow or source state.
import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inspectTicket } from "./inspect";
import { loadExplorerSnapshot, loadTicketWorkflow } from "./workflow";
import { recoveryDecision } from "./recovery";
import { inspectWorkflow } from "./inspection";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { TicketRecord } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";
import type { TicketWorkflow } from "./model";
import { prepareIntegration } from "./integration";
import { captureSquashMapping, squashPlanHash } from "./squash-recovery";
import type { SquashRecoveryPlan } from "./squash-recovery";
import { artifactMetadata } from "./phase-evidence";
import { capturePreintegration, closedPrepareFinishes } from "./preintegration";

const directories: string[] = [];
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))); });
const exec: Exec = async (command, args, cwd) => {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout: code ? `${stdout}\n${stderr}` : stdout, code };
};
async function run(command: string, args: string[]): Promise<string> {
  const result = await exec(command, args);
  if (result.code) throw new Error(result.stdout);
  return result.stdout.trim();
}
async function put(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}
async function fixture(seedDate?: string) {
  const root = await mkdtemp(join(tmpdir(), "worktree-inspect-"));
  directories.push(root);
  const repositoryRoot = join(root, "repo");
  await run("git", ["init", "--quiet", "-b", "main", repositoryRoot]);
  await run("git", ["-C", repositoryRoot, "config", "user.name", "Fixture"]);
  await run("git", ["-C", repositoryRoot, "config", "user.email", "fixture@example.invalid"]);
  await put(join(repositoryRoot, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\n---\n");
  await put(join(repositoryRoot, "tracker/tickets/T-1.md"), "---\nid: T-1\ntitle: Recover ticket\nwork_status: open\nblocked_by: []\n---\n");
  await run("git", ["-C", repositoryRoot, "add", "."]);
  await run(seedDate ? "env" : "git", seedDate
    ? [`GIT_COMMITTER_DATE=${seedDate}`, "git", "-C", repositoryRoot, "commit", "-m", "Initial tracker"]
    : ["-C", repositoryRoot, "commit", "-m", "Initial tracker"]);
  const context: SharedAgentContext = {
    repositoryRoot, origin: "https://github.com/example/inspection-fixture.git", canonicalOrigin: "github.com/example/inspection-fixture", slug: "inspection-fixture", root: repositoryRoot, sharedRoot: repositoryRoot, candidateSharedRoot: join(root, "shared"), alignmentRoot: repositoryRoot, storage: "repository", mode: "repository",
    layout: { tracker: "tracker", tickets: "tracker/tickets", initiatives: "tracker/initiatives", sources: "sources" },
    routes: { alignment: { adapter: "markdown", store: "repository" }, tickets: { adapter: "local-markdown", store: "repository" }, initiatives: { adapter: "markdown", store: "repository" }, workflows: { adapter: "files", store: "repository" }, evidence: { adapter: "files", inherits: "workflows" }, sources: { adapter: "files", inherits: "alignment" } },
  };
  const ticket: TicketRecord = { id: "T-1", title: "Recover ticket", ref: "tracker/tickets/T-1.md", backend: "local-markdown", status: "open", blockedBy: [], body: "" };
  return { root, context, ticket };
}

async function prepareOnlyFixture() {
  const { context, ticket } = await fixture("2026-09-30T00:00:00Z");
  const root = context.repositoryRoot, workflowRef = "workflows/T-1";
  await run("git", ["-C", root, "remote", "add", "origin", "https://github.com/example/inspection-fixture.git"]);
  const base = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  await run("env", ["GIT_COMMITTER_DATE=2026-09-30T00:00:00Z", "git", "-C", root, "update-ref", "--create-reflog", "refs/remotes/origin/main", base]);
  await run("git", ["-C", root, "switch", "-c", "feature/T-1"]);
  await put(join(root, "product.ts"), "export const product = true;\n");
  await run("git", ["-C", root, "add", "product.ts"]);
  await run("git", ["-C", root, "commit", "-m", "T-1 product"]);
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  await writeFile(join(root, ".git/info/exclude"), "\nworkflows/\n", { flag: "a" });
  const runId = "00000000-0000-4000-8000-000000000001", operation = "closed-prepare-operation";
  const artifact = async (name: string, value: unknown) => {
    const ref = `${workflowRef}/artifacts/snapshots/${name}.json`, bytes = Buffer.from(JSON.stringify(value));
    await put(join(root, ref), bytes.toString());
    return artifactMetadata(ref, bytes);
  };
  const policy = await artifact("prepare-policy", {
    schemaVersion: "worktree-launch-policy/v1", workflow_id: ticket.id, phase: "finish", phase_start: "prepare-start", captured_at: "2026-10-01T00:00:00Z",
    config: { ref: "docs/agents/worktree.toml", present: false, sha256: null },
    caller: { agent: "omp", version: "19.4.9", session: "parent", instance: "parent-instance" },
    requested_selector: "inherit", selected_agent: "omp", native_target: { model: "selected" },
    expected_model: { model: "selected", provider: "fixture" }, instructions: "",
  });
  const model = await artifact("prepare-model", {
    schemaVersion: "muxer-model-check/v1", runId, stage: "released", status: "accepted",
    state: {
      schemaVersion: "agent-model-state/v1", agent: "omp", version: "19.4.9", session: "worker", instance: "worker-instance", revision: 1,
      capturedAt: Date.parse("2026-10-01T00:00:02Z"), channel: "live-extension", observed: { model: "selected", provider: "fixture" }
    },
  });
  const resources = {
    schemaVersion: "muxer-resources/v2", runId, observedAt: "2026-10-01T00:00:04Z", shutdown: "confirmed",
    processes: [{ pid: 123, bootId: "00000000-0000-4000-8000-000000000002", startTicks: "42", command: "fixture", state: "stopped" }],
  };
  const shutdown = await artifact("prepare-shutdown", resources);
  const modelCheck: Record<string, unknown> = JSON.parse(await readFile(join(root, model.ref), "utf8"));
  const common = {
    schemaVersion: "worktree-receipt/v4", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_branch: "feature/T-1", base_branch: "main", source_commit: commit, source_tree: tree, muxer: "tern", agent: "omp", pane_id: "pane", session_id: "parent",
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref, workflow: { store: "repository", root, ref: workflowRef }, inputs: [], outputs: [],
  };
  const outcome = { failure_step: "prepare", merged_commit: null, pushed: false, ticket_completed: false, worktree_removed: false, workspace_closed: false };
  const entries: Record<string, unknown>[] = [
    { ...common, receipt_id: "start", phase: "start", event: "phase-start", status: "started", parent_receipt: null, created_at: "2026-09-30T01:00:00Z" },
    {
      ...common, receipt_id: "prepare-start", phase: "finish", event: "phase-start", status: "started", parent_receipt: "start", created_at: "2026-10-01T00:00:01Z",
      authorized_operation_id: operation, integration_resolution_authorization: "Prepare a separate candidate only; no integration.", launch_policy_ref: policy.ref, inputs: [policy]
    },
    {
      ...common, ...outcome, receipt_id: "prepare-result", phase: "finish", event: "phase-result", status: "blocked", parent_receipt: "prepare-start", created_at: "2026-10-01T00:00:03Z",
      session_id: "worker", run_id: runId, operation_id: operation, delegation_contract: "worktree-delegated-phase/v1", launch_policy_ref: policy.ref, worker_model_ref: model.ref, inputs: [policy, model]
    },
    {
      ...common, ...outcome, receipt_id: "prepare-complete", phase: "finish", event: "phase-complete", status: "blocked", parent_receipt: "prepare-result", created_at: "2026-10-01T00:00:05Z",
      worker_shutdown_ref: shutdown.ref, inputs: [shutdown]
    },
    {
      ...common, receipt_id: "candidate-approval", phase: "finish", event: "operator-approval", status: "approved", attempt: 0, parent_receipt: "prepare-complete", created_at: "2026-10-01T00:00:06Z",
      authorization: "Review this exact candidate.", source_candidate: { worktree: root, branch: "feature/T-1", base_branch: "main", commit, tree }
    },
  ];
  const save = async () => { for (const entry of entries) await put(join(root, workflowRef, "events", `${entry.receipt_id}.json`), JSON.stringify(entry)); };
  await save();
  let active = false, remoteChanged = false, canonicalMismatch = "";
  const observe: Exec = async (command, args, cwd) => {
    if (command === "wt") return { code: 0, stdout: JSON.stringify([{ branch: "feature/T-1", path: root }]) };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) {
      const released = structuredClone(modelCheck), state = released.state as Record<string, unknown>;
      if (canonicalMismatch === "revision") state.revision = 2;
      if (canonicalMismatch === "session") state.session = "different";
      if (canonicalMismatch === "status") released.status = "rejected";
      if (canonicalMismatch === "model" || canonicalMismatch === "provider") (state.observed as Record<string, unknown>)[canonicalMismatch] = "different";
      const stopped = canonicalMismatch === "shutdown-time" ? { ...resources, observedAt: "2026-10-01T00:00:06Z" }
        : canonicalMismatch === "shutdown-process" ? { ...resources, processes: [{ ...resources.processes[0], startTicks: "99" }] } : resources;
      return {
        code: 0, stdout: JSON.stringify({
          manifest: { runId, operationId: operation, agent: "omp" }, signal: { state: active ? "running" : "completed" },
          resources: active ? { ...resources, shutdown: "pending", processes: [{ ...resources.processes[0], state: "running" }] } : stopped,
          modelChecks: [released],
        })
      };
    }
    if (args.includes("ls-remote")) return { code: 0, stdout: `${remoteChanged ? commit : base}\trefs/heads/main\n` };
    return exec(command, args, cwd);
  };
  return {
    context, ticket, entries, save, observe, artifact, resources, base, commit, tree,
    setActive: () => { active = true; }, setRemoteChanged: () => { remoteChanged = true; },
    setCanonicalMismatch: (edge: string) => { canonicalMismatch = edge; }
  };
}

test("closed prepare-only resolution uses canonical artifacts and independent effects observations", async () => {
  const f = await prepareOnlyFixture();
  const state = await loadTicketWorkflow(f.context, f.ticket, f.observe);
  expect(state.error).toBeUndefined();
  expect(state.inspection).toMatchObject({ historyValid: true, ownership: "inactive", finishState: "preintegration" });
  expect(state.inspection?.preintegration).toMatchObject([{ runId: f.resources.runId, baseAtStart: f.base, baseAtShutdown: f.base, remoteBefore: f.base, remoteCurrent: f.base }]);
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state)).toMatchObject({ action: "review", mode: "begin" });
  state.inspection!.finishState = "integration_uncertain";
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state)).toMatchObject({ action: "finish", mode: "reconcile" });
});

test.each(["missing-start", "nondelegated", "unconfirmed-shutdown", "wrong-operation", "wrong-session", "changed-model"] as const)("closed prepare-only resolution rejects %s through canonical validators", async edge => {
  const f = await prepareOnlyFixture();
  if (edge === "missing-start") {
    await rm(join(f.context.repositoryRoot, "workflows/T-1/events/prepare-start.json"));
    f.entries.splice(1, 1);
  } else if (edge === "nondelegated") {
    for (const entry of f.entries.slice(1, 4)) for (const key of ["authorized_operation_id", "delegation_contract", "run_id", "operation_id", "launch_policy_ref", "worker_model_ref"]) delete entry[key];
  } else if (edge === "unconfirmed-shutdown") {
    const artifact = await f.artifact("pending-shutdown", { ...f.resources, shutdown: "pending", processes: [{ ...f.resources.processes[0], state: "running" }] });
    f.entries[3]!.worker_shutdown_ref = artifact.ref; f.entries[3]!.inputs = [artifact];
  } else if (edge === "wrong-operation") f.entries[2]!.operation_id = "different";
  else if (edge === "wrong-session") f.entries[2]!.session_id = "different";
  else await put(join(f.context.repositoryRoot, "workflows/T-1/artifacts/snapshots/prepare-model.json"), "{}");
  await f.save();
  const state = await loadTicketWorkflow(f.context, f.ticket, f.observe);
  expect(state.inspection?.preintegration).toBeUndefined();
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state).action).not.toBe("review");
});

test.each(["provider", "model", "revision", "status", "session", "shutdown-time", "shutdown-process"])("prepare-only proof binds exact canonical released and shutdown observations: %s", async edge => {
  const f = await prepareOnlyFixture();
  f.setCanonicalMismatch(edge);
  const state = await loadTicketWorkflow(f.context, f.ticket, f.observe);
  expect(state.inspection?.preintegration).toBeUndefined();
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state).action).not.toBe("review");
});

test("candidate approval cannot shadow an active prepare-only owner", async () => {
  const f = await prepareOnlyFixture();
  f.setActive();
  const state = await loadTicketWorkflow(f.context, f.ticket, f.observe);
  expect(state.inspection?.worker?.state).toBe("active");
  expect(state.inspection?.finishState).toBe("integration_uncertain");
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state).mode).toBe("observe");
});

test.each(["remote-changed", "local-changed", "missing-reflog"] as const)("prepare-only effects remain uncertain: %s", async edge => {
  const f = await prepareOnlyFixture();
  if (edge === "remote-changed") f.setRemoteChanged();
  else if (edge === "local-changed") await run("env", ["GIT_COMMITTER_DATE=2026-10-01T00:00:02Z", "git", "-C", f.context.repositoryRoot, "update-ref", "refs/heads/main", f.commit]);
  else await run("git", ["-C", f.context.repositoryRoot, "reflog", "expire", "--expire=all", "refs/heads/main"]);
  const state = await loadTicketWorkflow(f.context, f.ticket, f.observe);
  expect(state.inspection?.finishState).toBe("integration_uncertain");
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state)).toMatchObject({ action: "finish", mode: "reconcile" });
});

test.each(["exact", "wrong-tree", "wrong-parent", "wrong-paths", "wrong-run", "unknown-intermediate", "missing-approval"] as const)("prepare-only shutdown interval reconciles only exact approved base advances: %s", async edge => {
  const f = await prepareOnlyFixture(), root = f.context.repositoryRoot;
  const advance = await run("env", ["GIT_COMMITTER_DATE=2026-10-01T00:00:03Z", "git", "-C", root, "commit-tree", f.tree, "-p", f.base, "-m", "Separate reviewed base input"]);
  await run("env", ["GIT_COMMITTER_DATE=2026-10-01T00:00:03Z", "git", "-C", root, "update-ref", "refs/heads/main", advance]);
  const approval: Record<string, unknown> = {
    schemaVersion: "worktree-preintegration-base-advance-approval/v1", workflow_id: f.ticket.id, finish_start: "prepare-start", run_id: f.resources.runId,
    operation_id: "closed-prepare-operation", authorization: "Approve this exact independently reviewed base commit; verify actual effects.",
    base_ref: "refs/heads/main", base_before: f.base, remote: "origin", remote_ref: "refs/heads/main", remote_before: f.base,
    allowed_advances: [{ commit: advance, tree: f.tree, parents: [f.base], paths: ["product.ts"] }],
  };
  const allowed = (approval.allowed_advances as Record<string, unknown>[])[0]!;
  if (edge === "wrong-tree") allowed.tree = "f".repeat(40);
  if (edge === "wrong-parent") allowed.parents = [f.commit];
  if (edge === "wrong-paths") allowed.paths = ["unrelated.ts"];
  if (edge === "wrong-run") approval.run_id = "00000000-0000-4000-8000-000000000099";
  if (edge === "unknown-intermediate") {
    const unknown = await run("git", ["-C", root, "commit-tree", f.tree, "-p", advance, "-m", "Unknown advance"]);
    await run("env", ["GIT_COMMITTER_DATE=2026-10-01T00:00:04Z", "git", "-C", root, "update-ref", "refs/heads/main", unknown]);
  }
  if (edge !== "missing-approval") {
    const metadata = await f.artifact("base-advance-approval", approval);
    f.entries[4]!.preintegration_base_advance_approval_ref = metadata.ref;
    f.entries[4]!.inputs = [metadata];
    await f.save();
  }
  const state = await loadTicketWorkflow(f.context, f.ticket, f.observe);
  expect(state.inspection?.finishState).toBe(edge === "exact" ? "preintegration" : "integration_uncertain");
  expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state)).toMatchObject({ action: edge === "exact" ? "review" : "finish" });
});

test.each(["valid", "raw-capture", "raw-replay", "integrated", "unknown-ancestry", "ancestry-diagnostic", "object-output", "invalid-transition", "corrupt-proof", "later-finish"] as const)("retained prepare-only proof survives later base/remote changes and removed historical source: %s", async edge => {
  const f = await prepareOnlyFixture(), root = f.context.repositoryRoot;
  const config = join(root, "wt.toml");
  await writeFile(config, "");
  await run("wt", ["--config", config, "-C", root, "switch", "--create", "retained/T-1", "--base", "feature/T-1", "--no-cd", "--no-hooks"]);
  const inventory = JSON.parse(await run("wt", ["--config", config, "-C", root, "list", "--format=json"]));
  const rows = Array.isArray(inventory) ? inventory : inventory.items;
  const oldPath = rows.find((row: { branch: string }) => row.branch === "retained/T-1").worktree.path;
  for (const entry of f.entries) Object.assign(entry, { worktree: oldPath, workspace_path: oldPath, source_branch: "retained/T-1" });
  await f.save();
  const attempt = closedPrepareFinishes(f.entries.filter(entry => entry.phase === "finish" && entry.event !== "operator-approval"))![0]!;
  const target = { path: join(root, "workflows/T-1"), ref: "workflows/T-1" };
  const capture: Exec = async (command, args, cwd) => {
    const value = await f.observe(command, args, cwd);
    return command === "git" && args[2] === "merge-base" && args[3] === "--is-ancestor" && value.code === 1 && edge !== "raw-replay"
      ? { ...value, stdout: "" } : value;
  };
  const replay: Exec = async (command, args, cwd) => {
    const value = await f.observe(command, args, cwd);
    if (command === "git" && args[2] === "merge-base" && args[3] === "--is-ancestor") {
      if (edge === "integrated") return { code: 0, stdout: "" };
      if (edge === "unknown-ancestry") return { code: 2, stdout: "" };
      if (edge === "ancestry-diagnostic") return { ...value, stdout: "unverified ancestry" };
      if (edge === "raw-replay") return { ...value, stdout: "" };
    }
    return command === "git" && args[2] === "cat-file" && edge === "object-output" ? { ...value, stdout: "different object output" } : value;
  };
  const proof = await capturePreintegration(attempt, f.entries, target, root, capture);
  if (edge === "corrupt-proof") proof.commands[0]!.stdout = "{}";
  const metadata = await f.artifact("retained-prepare-observation", proof);
  const source = { worktree: root, workspace_path: root, source_branch: "feature/T-1" };
  const transition = {
    ...f.entries[4], ...source, receipt_id: "transition", parent_receipt: "candidate-approval", phase: "review", event: "phase-start", status: "started", attempt: 1,
    source_transition: edge === "invalid-transition" ? "wrong" : "candidate-approval", created_at: "2026-10-01T00:00:07Z", inputs: [], outputs: [],
  };
  const start = { ...transition, receipt_id: "fix-start", parent_receipt: "transition", phase: "fix", source_transition: undefined, created_at: new Date().toISOString() };
  const result = {
    ...start, receipt_id: "fix-result", parent_receipt: "fix-start", event: "phase-result", status: "completed", created_at: new Date(Date.now() + 1).toISOString(),
    preintegration_observation_ref: metadata.ref, inputs: [metadata],
  };
  f.entries.push(transition, start, result);
  if (edge === "later-finish") f.entries.push({
    ...result, receipt_id: "later-finish", parent_receipt: "fix-result", phase: "finish", event: "phase-start", status: "started",
    created_at: new Date(Date.now() + 2).toISOString(), preintegration_observation_ref: undefined, inputs: [],
  });
  await f.save();
  await run("wt", ["--config", config, "-C", root, "remove", "retained/T-1", "--foreground", "--no-delete-branch", "--no-hooks"]);
  f.setRemoteChanged();
  await run("git", ["-C", root, "update-ref", "refs/heads/main", f.commit]);
  const state = await loadTicketWorkflow(f.context, f.ticket, replay);
  if (edge === "valid" || edge === "raw-capture" || edge === "raw-replay") {
    expect(state.diagnostics?.filter(row => row.severity === "error")).toEqual([]);
    expect(state.inspection?.historyValid).toBe(true);
    expect(state.inspection?.finishState).toBe("preintegration");
    expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state)).toMatchObject({ action: "fix", mode: "reconcile" });
  } else if (edge === "later-finish") {
    expect(state.diagnostics?.filter(row => row.severity === "error")).toEqual([]);
    expect(state.inspection?.historyValid).toBe(true);
    expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state)).toMatchObject({ action: "finish", mode: "reconcile" });
  } else {
    expect(state.inspection?.historyValid).toBe(false);
    expect(recoveryDecision(f.ticket, { tickets: [f.ticket] }, state).mode).toBe("blocked");
  }
});

test("tracker planning with research evidence permits start but mixed source commits require recovery", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await put(join(root, "docs/research/planning.md"), "# Research\n\nPlanning evidence.\n");
  await put(join(root, ticket.ref), "---\nid: T-1\ntitle: Recover ticket\nwork_status: unclaimed\nblocked_by: []\n---\n");
  await run("git", ["-C", root, "add", "."]);
  await run("git", ["-C", root, "commit", "-m", "docs(tracker): plan initiative"]);
  const planningCommit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const inventory: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [] }) }
    : exec(command, args, cwd);
  let workflow = await loadTicketWorkflow(context, { ...ticket, status: "unclaimed" }, inventory);
  expect(workflow.inspection?.commits.find(item => item.commit === planningCommit)).toMatchObject({ kind: "tracker-evidence-only", relatedBy: "ticket-path" });
  expect(recoveryDecision({ ...ticket, status: "unclaimed" }, { tickets: [ticket] }, workflow)).toMatchObject({ action: "start", mode: "begin", requiredApproval: false });

  for (const path of ["src/product.ts", "docs/guide.md", "docs/research/tool.ts"]) {
    await put(join(root, path), "implementation\n");
    await run("git", ["-C", root, "add", "."]);
    await run("git", ["-C", root, "commit", "-m", "T-1 implement product"]);
    const sourceCommit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
    workflow = await loadTicketWorkflow(context, { ...ticket, status: "unclaimed" }, inventory);
    expect(workflow.inspection?.commits.find(item => item.commit === sourceCommit)?.kind).toBe("source");
    expect(recoveryDecision({ ...ticket, status: "unclaimed" }, { tickets: [ticket] }, workflow)).toMatchObject({ action: "start", mode: "takeover", requiredApproval: true });
  }
});

test("active receipts retain their base-checkout identity when inspected from a linked checkout", async () => {
  const { context, ticket, root } = await fixture();
  const base = context.repositoryRoot;
  const source = join(root, "source");
  await run("git", ["-C", base, "worktree", "add", "-b", "feature/T-1", source]);
  const linked = { ...context, repositoryRoot: source, root: source, sharedRoot: source, alignmentRoot: source };
  const commit = await run("git", ["-C", source, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", source, "rev-parse", "HEAD^{tree}"]);
  const event = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, receipt_id: "start-1",
    phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null,
    repository: base, worktree: source, workspace_path: source, source_branch: "feature/T-1", base_branch: "main",
    source_commit: commit, source_tree: tree, muxer: "herdr", pane_id: "1", agent: "omp", session_id: "parent",
    created_at: "2026-10-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root: base, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  const path = join(source, "workflows/T-1/events/start.json");
  const original = JSON.stringify(event);
  await put(path, original);
  const inventory: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "feature/T-1", worktree: { path: source } }] }) }
    : exec(command, args, cwd);
  let workflow = await loadTicketWorkflow(linked, ticket, inventory);
  expect(workflow.events?.find(item => item.ref.endsWith("/start.json"))?.error).toBeUndefined();
  expect(workflow.receipts.map(item => item.id)).toContain("start-1");
  expect(await readFile(path, "utf8")).toBe(original);

  const completionPath = join(source, "workflows/T-1/events/complete.json");
  const completion = {
    ...event, receipt_id: "complete-2", parent_receipt: "start-1", event: "phase-complete",
    status: "blocked", pane_id: null, created_at: "2026-10-02T00:00:00Z"
  };
  await put(completionPath, JSON.stringify(completion));
  workflow = await loadTicketWorkflow(linked, ticket, inventory);
  expect(workflow.receipts.map(item => item.id)).toContain("complete-2");
  await put(completionPath, JSON.stringify({ ...completion, session_id: null }));
  workflow = await loadTicketWorkflow(linked, ticket, inventory);
  expect(workflow.events?.find(item => item.ref.endsWith("/complete.json"))?.error).toContain("pane_id");
  await put(completionPath, JSON.stringify({
    ...completion, phase: "implementation", event: "phase-result",
    evidence: { store: "repository", ref: "workflows/T-1/artifacts/evidence/run" }
  }));
  workflow = await loadTicketWorkflow(linked, ticket, inventory);
  expect(workflow.events?.find(item => item.ref.endsWith("/complete.json"))?.error).toContain("pane_id");
  await rm(completionPath);

  const baseRecord = join(base, "workflows/T-1/events/start.json");
  await put(baseRecord, original);
  workflow = await loadTicketWorkflow(context, ticket, inventory);
  expect(workflow.receipts.map(item => item.id)).toContain("start-1");
  expect(await readFile(baseRecord, "utf8")).toBe(original);
  await put(baseRecord, JSON.stringify({ ...event, workflow: { ...event.workflow, root: source } }));
  workflow = await loadTicketWorkflow(context, ticket, inventory);
  expect(workflow.receipts.map(item => item.id)).toContain("start-1");

  const other = join(root, "unrelated");
  await run("git", ["init", "--quiet", other]);
  await put(path, JSON.stringify({ ...event, repository: other, workflow: { ...event.workflow, root: source } }));
  workflow = await loadTicketWorkflow(linked, ticket, inventory);
  expect(workflow.events?.find(item => item.ref.endsWith("/start.json"))?.error).toContain("Receipt repository does not match");
  expect(workflow.inspection?.historyValid).toBe(false);
  await put(baseRecord, JSON.stringify({ ...event, worktree: other, workspace_path: other, workflow: { ...event.workflow, root: other } }));
  workflow = await loadTicketWorkflow(context, ticket, inventory);
  expect(workflow.events?.find(item => item.ref.endsWith("/start.json"))?.error).toContain("workflow.root");
});

test("parent operator approvals without a child pane retain the review parent chain", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const approval = {
    schema: "worktree-receipt/v2", workflow_id: ticket.id, receipt_id: "approval-1",
    phase: "review", event: "operator-approval", status: "approved", attempt: 0, parent_receipt: null,
    repository: root, worktree: root, workspace_path: root, source_branch: "main", base_branch: "main",
    source_commit: commit, source_tree: tree, muxer: "herdr-app", pane_id: null, agent: "omp", session_id: "parent",
    created_at: "2026-10-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  const approvalPath = join(root, "workflows/T-1/events/approval.yaml");
  const original = Bun.YAML.stringify(approval);
  await put(approvalPath, original);
  await put(join(root, "workflows/T-1/events/start.json"), JSON.stringify({
    ...approval, receipt_id: "review-start-2", parent_receipt: "approval-1",
    event: "phase-start", status: "started", attempt: 1, created_at: "2026-10-02T00:00:00Z",
  }));
  const inventory: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) }
    : exec(command, args, cwd);
  const workflow = await loadTicketWorkflow(context, ticket, inventory);
  expect(workflow.error).toBeUndefined();
  expect(workflow.inspection?.historyValid).toBe(true);
  expect(workflow.receipts.find(item => item.id === "review-start-2")?.parentReceipt).toBe("approval-1");
  expect(await readFile(approvalPath, "utf8")).toBe(original);

  await put(approvalPath, Bun.YAML.stringify({ ...approval, session_id: null }));
  const anonymous = await loadTicketWorkflow(context, ticket, inventory);
  expect(anonymous.events?.find(item => item.ref.endsWith("/approval.yaml"))?.error).toContain("pane_id");
  expect(anonymous.inspection?.historyValid).toBe(false);
}, 60_000);

test("canonical CLI inspection resolves the current adapter and prints real JSON without editing tracked state", async () => {
  const { context, root, ticket } = await fixture();
  await run("git", ["-C", context.repositoryRoot, "remote", "add", "origin", `https://github.com/example/${root.split("/").at(-1)}.git`]);
  const inventory: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [] }) } : exec(command, args, cwd);
  const result = await inspectTicket(ticket.ref, inventory, context.repositoryRoot);
  expect(result.ticket.ref).toBe(ticket.ref);
  expect(result.workflow.inspection?.historyValid).toBe(true);
  expect(result.decision.action).toBe("start");
  await expect(inspectTicket("T-1", inventory, context.repositoryRoot)).rejects.toThrow("canonical reference");
  const status = await run("git", ["-C", context.repositoryRoot, "status", "--porcelain=v1"]);
  for (const script of ["inspect.ts", "router.ts"]) {
    const path = fileURLToPath(new URL(script, import.meta.url));
    const args = script === "router.ts" ? ["inspect", ticket.ref, "--json"] : [ticket.ref, "--json"];
    const child = Bun.spawn([process.execPath, path, ...args], { cwd: context.repositoryRoot, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code) throw new Error(stderr || stdout);
    const json = JSON.parse(stdout);
    expect(json.ticket.ref).toBe(ticket.ref);
    expect(json.decision).toMatchObject({ action: "start" });
    expect(await run("git", ["-C", context.repositoryRoot, "status", "--porcelain=v1"])).toBe(status);
  }
}, 60_000);

const JIRA_SITE = "https://example.atlassian.net";
function mirrorIssue(id: string, fields: { type?: string; status?: string; category?: string | null; parent?: string | null; blockedBy?: string[]; mirrorStatus?: string; schema?: string; ref?: string; body?: string } = {}): string {
  const lines = [
    `schema: ${JSON.stringify(fields.schema ?? "tracker-mirror/v1")}`, `id: "${id}"`, `title: "Title ${id}"`, `type: "${fields.type ?? "Story"}"`,
    `status: "${fields.status ?? "To Do"}"`, ...(fields.category === null ? [] : [`status_category: "${fields.category ?? "new"}"`]), `parent: ${JSON.stringify(fields.parent ?? null)}`,
    `blocked_by: ${JSON.stringify(fields.blockedBy ?? [])}`, `queries: ["epics"]`, `jira_updated: "2026-09-21T17:25:25.526+1000"`, `synced_at: "2026-11-12T11:19:39.356Z"`,
    `ref: "${fields.ref ?? `${JIRA_SITE}/browse/${id}`}"`, ...(fields.mirrorStatus ? [`mirror_status: ${JSON.stringify(fields.mirrorStatus)}`] : []),
  ];
  return `---\n${lines.join("\n")}\n---\n${fields.body ? `\n${fields.body}\n` : ""}`;
}
async function jiraFixture(issues: Record<string, string> | null, definition = `---\nbackend: jira\nsite: ${JIRA_SITE}\nmirror:\n  root: tracker/jira\n  queries:\n    epics: 'issuetype = Epic'\n---\n`) {
  const { context } = await fixture();
  await put(join(context.repositoryRoot, "docs/agents/issue-tracker.md"), definition);
  if (issues) {
    await mkdir(join(context.repositoryRoot, "tracker/jira"), { recursive: true });
    for (const [id, content] of Object.entries(issues)) await put(join(context.repositoryRoot, "tracker/jira", `${id}.md`), content);
  }
  const jiraContext: SharedAgentContext = { ...context, routes: { ...context.routes, tickets: { adapter: "jira" } } };
  const execute: Exec = async (command, args, cwd) => {
    if (command === "wt") return { code: 0, stdout: JSON.stringify({ schema: 2, items: [] }) };
    if (command === "twg") throw new Error("Unit tests must not call twg.");
    return exec(command, args, cwd);
  };
  return { context: jiraContext, execute };
}

test("jira snapshot reads every mirror file without a scope", async () => {
  const { context, execute } = await jiraFixture({
    "ABC-1": mirrorIssue("ABC-1", { type: "Epic", status: "In Progress", category: "indeterminate", body: "Epic body" }),
    "ABC-2": mirrorIssue("ABC-2", { parent: "ABC-1", blockedBy: ["ABC-3"] }),
    "ABC-3": mirrorIssue("ABC-3", { parent: "ABC-1", status: "Done", category: "done", mirrorStatus: "stale" }),
    "ABC-4": mirrorIssue("ABC-4", { type: "Sub-task", parent: "ABC-2" }),
    "ABC-5": mirrorIssue("ABC-5", { parent: "ABC-99" }),
    "ABC-6": mirrorIssue("ABC-6"),
  });
  const snapshot = await loadExplorerSnapshot(context, execute);
  expect(snapshot.backend).toBe("jira");
  expect(snapshot.tickets.map(item => item.id).sort()).toEqual(["ABC-1", "ABC-2", "ABC-3", "ABC-4", "ABC-5", "ABC-6"]);
  const epic = snapshot.initiatives.find(item => item.id === "ABC-1")!;
  expect(epic).toMatchObject({ title: "Title ABC-1", ref: `${JIRA_SITE}/browse/ABC-1`, body: "Epic body", rootTicketIds: ["ABC-2", "ABC-3"] });
  expect(epic.ticketIds.sort()).toEqual(["ABC-2", "ABC-3", "ABC-4"]);
  const ungrouped = snapshot.initiatives.find(item => item.group)!;
  expect(ungrouped).toMatchObject({ title: "Ungrouped", ref: `${JIRA_SITE}/issues` });
  expect(ungrouped.ticketIds.sort()).toEqual(["ABC-5", "ABC-6"]);
  expect(snapshot.tickets.find(item => item.id === "ABC-1")).toMatchObject({ documentType: "epic", status: "in_progress", backend: "jira" });
  expect(snapshot.tickets.find(item => item.id === "ABC-2")).toMatchObject({ documentType: "issue", status: "todo", blockedBy: ["ABC-3"], fields: { issueType: "Story", status: "To Do", parent: "ABC-1" } });
  expect(snapshot.tickets.find(item => item.id === "ABC-3")).toMatchObject({ status: "done", fields: { stale: true } });
  expect(snapshot.tickets.find(item => item.id === "ABC-2")!.fields!.stale).toBeUndefined();
}, 60_000);

test("jira scoped load reads one ticket and its blockers from the mirror", async () => {
  const issues = (category: string) => ({ "ABC-3": mirrorIssue("ABC-3", { status: "Code Review", category }), "ABC-7": mirrorIssue("ABC-7", { type: "Dev bug", blockedBy: ["ABC-3"], body: "Body" }), "ABC-8": mirrorIssue("ABC-8") });
  const { context, execute } = await jiraFixture(issues("indeterminate"));
  const jira = `${JIRA_SITE}/browse/ABC-7`;
  const decide = async () => {
    const snapshot = await loadExplorerSnapshot(context, execute, { ref: jira });
    expect(snapshot.tickets.map(item => item.id).sort()).toEqual(["ABC-3", "ABC-7"]);
    const ticket = snapshot.tickets.find(item => item.ref === jira)!;
    return { ticket, decision: recoveryDecision(ticket, snapshot, await loadTicketWorkflow(context, ticket, execute)) };
  };
  const blocked = await decide();
  expect(blocked.ticket).toMatchObject({ id: "ABC-7", backend: "jira", status: "todo", fields: { issueType: "Dev bug", status: "To Do" }, documentType: "issue", blockedBy: ["ABC-3"], body: "Body" });
  expect(blocked.decision).toMatchObject({ mode: "blocked", reason: "Unresolved prerequisites: ABC-3." });
  await put(join(context.repositoryRoot, "tracker/jira/ABC-3.md"), issues("done")["ABC-3"]);
  expect((await decide()).decision).toMatchObject({ action: "start", mode: "begin" });
  await put(join(context.repositoryRoot, "tracker/jira/ABC-3.md"), issues("archived")["ABC-3"]);
  await expect(loadExplorerSnapshot(context, execute, { ref: jira })).rejects.toThrow("category archived");
}, 60_000);

test("jira snapshot rejects blocker cycles", async () => {
  const cycle = await jiraFixture({ "ABC-1": mirrorIssue("ABC-1", { blockedBy: ["ABC-2", "ABC-404"] }), "ABC-2": mirrorIssue("ABC-2", { blockedBy: ["ABC-1"] }) });
  await expect(loadExplorerSnapshot(cycle.context, cycle.execute)).rejects.toThrow("Cycle in ticket blocker graph: ABC-1 -> ABC-2 -> ABC-1");
  await expect(loadExplorerSnapshot(cycle.context, cycle.execute, undefined, [])).resolves.toBeDefined();
  const diagnostics: { ref: string; error: string }[] = [];
  await loadExplorerSnapshot(cycle.context, cycle.execute, undefined, diagnostics);
  expect(diagnostics.some(item => item.error.includes("Cycle in ticket blocker graph"))).toBe(true);
}, 60_000);

test("jira scoped load checks cycles only in the scoped blocker closure", async () => {
  const { context, execute } = await jiraFixture({
    "ABC-1": mirrorIssue("ABC-1", { blockedBy: ["ABC-2"] }), "ABC-2": mirrorIssue("ABC-2", { blockedBy: ["ABC-1"] }),
    "ABC-5": mirrorIssue("ABC-5", { blockedBy: ["ABC-6"] }), "ABC-6": mirrorIssue("ABC-6", { status: "Done", category: "done" }),
    "ABC-7": mirrorIssue("ABC-7", { blockedBy: ["ABC-1"] }),
  });
  const independent = await loadExplorerSnapshot(context, execute, { ref: `${JIRA_SITE}/browse/ABC-5` });
  expect(independent.tickets.map(item => item.id).sort()).toEqual(["ABC-5", "ABC-6"]);
  await expect(loadExplorerSnapshot(context, execute, { ref: `${JIRA_SITE}/browse/ABC-7` })).rejects.toThrow("Cycle in ticket blocker graph: ABC-1 -> ABC-2 -> ABC-1");
}, 60_000);

test("jira snapshot warns about a blocker that is not in the mirror and keeps the ticket blocked", async () => {
  const { context, execute } = await jiraFixture({ "ABC-1": mirrorIssue("ABC-1", { blockedBy: ["ABC-404", "ABC-2"] }), "ABC-2": mirrorIssue("ABC-2", { status: "Done", category: "done" }) });
  const strict = await loadExplorerSnapshot(context, execute);
  expect(strict.tickets.find(item => item.id === "ABC-1")!.blockedBy).toEqual(["ABC-404", "ABC-2"]);
  const diagnostics: { ref: string; error: string }[] = [];
  const snapshot = await loadExplorerSnapshot(context, execute, undefined, diagnostics);
  expect(diagnostics).toEqual([{ ref: `${JIRA_SITE}/browse/ABC-1`, error: "Blocker not in the mirror: ABC-404. Jira issue ABC-1 is blocked by ABC-404. Add blockers to mirror.closure, then run jira-mirror.ts sync." }]);
  const ticket = snapshot.tickets.find(item => item.id === "ABC-1")!;
  expect(recoveryDecision(ticket, snapshot, await loadTicketWorkflow(context, ticket, execute))).toMatchObject({ mode: "blocked", reason: "Unresolved prerequisites: ABC-404." });
}, 60_000);

test("jira scoped load succeeds while another mirror file has a blocker that is not in the mirror", async () => {
  const { context, execute } = await jiraFixture({ "ABC-1": mirrorIssue("ABC-1", { blockedBy: ["POR-6673"] }), "ABC-7": mirrorIssue("ABC-7") });
  const jira = `${JIRA_SITE}/browse/ABC-7`;
  expect((await loadExplorerSnapshot(context, execute, { ref: jira })).tickets.map(item => item.id)).toEqual(["ABC-7"]);
  const diagnostics: { ref: string; error: string }[] = [];
  expect((await loadExplorerSnapshot(context, execute, { ref: jira }, diagnostics)).tickets.map(item => item.id)).toEqual(["ABC-7"]);
  expect(diagnostics).toEqual([]);
  const blocked: { ref: string; error: string }[] = [];
  await loadExplorerSnapshot(context, execute, { ref: `${JIRA_SITE}/browse/ABC-1` }, blocked);
  expect(blocked.map(item => item.error)).toEqual([expect.stringContaining("Blocker not in the mirror: POR-6673.")]);
}, 60_000);

test("jira snapshot tells the user to sync when the mirror is missing or empty", async () => {
  const missing = await jiraFixture(null);
  await expect(loadExplorerSnapshot(missing.context, missing.execute)).rejects.toThrow(/Jira mirror .*tracker\/jira has no issue files\. Run jira-mirror\.ts sync/);
  const empty = await jiraFixture({});
  await expect(loadExplorerSnapshot(empty.context, empty.execute)).rejects.toThrow(/has no issue files\. Run jira-mirror\.ts sync/);
  const unconfigured = await jiraFixture(null, `---\nbackend: jira\nsite: ${JIRA_SITE}\n---\n`);
  await expect(loadExplorerSnapshot(unconfigured.context, unconfigured.execute)).rejects.toThrow("has no mirror block");
}, 60_000);

test("jira snapshot rejects mirror files that break the file contract", async () => {
  const cases: [Record<string, string>, string][] = [
    [{ "ABC-1": mirrorIssue("ABC-1", { schema: "tracker-mirror/v9" }) }, "schema tracker-mirror/v9 is not tracker-mirror/v1"],
    [{ "ABC-1": mirrorIssue("ABC-2") }, "id ABC-2 does not match its file name ABC-1.md"],
    [{ "ABC-1": mirrorIssue("ABC-1", { ref: "https://other.atlassian.net/browse/ABC-1" }) }, `ref must be ${JIRA_SITE}/browse/ABC-1`],
    [{ "ABC-1": mirrorIssue("ABC-1", { parent: "ABC-2", type: "Epic" }), "ABC-2": mirrorIssue("ABC-2", { parent: "ABC-1", type: "Epic" }) }, "Cycle in Jira parent graph"],
    [{ "ABC-1": mirrorIssue("ABC-1", { mirrorStatus: "gone" }) }, "mirror_status gone is not stale"],
    [{ "ABC-1": mirrorIssue("ABC-1", { category: null }) }, "status_category"],
  ];
  for (const [issues, message] of cases) {
    const { context, execute } = await jiraFixture(issues);
    await expect(loadExplorerSnapshot(context, execute)).rejects.toThrow(message);
  }
}, 60_000);

test("removed source permits finish recovery only after exact squash mapping and remote reachability", async () => {
  const { context, ticket, root } = await fixture();
  const git = (...args: string[]) => run("git", ["-C", context.repositoryRoot, ...args]);
  const base = await git("rev-parse", "HEAD");
  const source = join(root, "source");
  await git("worktree", "add", "-b", "feature/T-1", source, "main");
  await put(join(source, "product.ts"), "export const product = 1;\n");
  await run("git", ["-C", source, "add", "product.ts"]);
  await run("git", ["-C", source, "commit", "-m", "T-1 implement product"]);
  const sourceCommit = await run("git", ["-C", source, "rev-parse", "HEAD"]);
  const sourceTree = await run("git", ["-C", source, "rev-parse", "HEAD^{tree}"]);
  await git("merge", "--squash", "feature/T-1");
  await git("commit", "-m", "T-1 integrate reviewed product");
  const merged = await git("rev-parse", "HEAD");
  const mergedTree = await git("rev-parse", "HEAD^{tree}");
  const remote = join(root, "remote.git");
  await run("git", ["init", "--quiet", "--bare", remote]);
  await git("remote", "add", "origin", remote);
  await git("push", "origin", "main");
  await git("worktree", "remove", source);
  ticket.status = "completed";
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, attempt: 1, repository: context.repositoryRoot, worktree: source, workspace_path: source,
    source_commit: sourceCommit, source_tree: sourceTree, source_branch: "feature/T-1", base_branch: "main", muxer: "herdr-app", pane_id: "1", agent: "pi", session_id: null,
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root: context.repositoryRoot, store: "repository", ref: "workflows/T-1" }, evidence: { store: "repository", ref: "workflows/T-1/artifacts/evidence/run-1" }, inputs: [], outputs: [],
  };
  const lifecycle = [
    { event: "phase-start", phase: "finish", status: "RUNNING", attempt: 2 },
    { event: "phase-input-ready", phase: "review", status: "started", attempt: 1 },
    { event: "phase-checkpoint", phase: "review", status: "started", attempt: 1 },
    { event: "operator-decision-required", phase: "review", status: "blocked", attempt: 0 },
    { event: "operator-approval", phase: "review", status: "approved", attempt: 0 },
    { event: "source-once-inputs-prepared", phase: "review", status: "prepared", attempt: 1 },
    { event: "bounded-review-inputs-prepared", phase: "review", status: "prepared", attempt: 1 },
  ];
  for (const [index, fields] of lifecycle.entries()) {
    await put(join(context.repositoryRoot, `workflows/T-1/events/lifecycle-${index}.json`), JSON.stringify({
      ...common, ...fields, receipt_id: `lifecycle-${index}`, parent_receipt: index ? `lifecycle-${index - 1}` : null,
      created_at: `2026-09-0${index + 1}T00:00:00Z`,
    }));
  }
  const review = { ...common, receipt_id: "review-2", parent_receipt: "lifecycle-6", phase: "review", status: "completed", verdict: "SUCCESS", created_at: "2026-10-01T00:00:00Z", outputs: [{ kind: "review-artifact", ref: "workflows/T-1/artifacts/reviews/review-2.md" }] };
  const finish = { ...common, receipt_id: "finish-3", parent_receipt: "review-2", phase: "finish", status: "FINISHED", pane_id: null, created_at: "2026-10-02T00:00:00Z", merged_commit: merged, merged_tree: mergedTree, base_before: base, expected_merge_tree: mergedTree, reviewed_source_commit: sourceCommit, reviewed_source_tree: sourceTree, review_receipt: "review-2", remote: "origin", remote_ref: "refs/heads/main", pushed: true, ticket_completed: true, worktree_removed: true, workspace_closed: true };
  await put(join(context.repositoryRoot, "workflows/T-1/events/review.json"), JSON.stringify(review));
  await put(join(context.repositoryRoot, "workflows/T-1/events/finish.json"), JSON.stringify(finish));
  await put(join(context.repositoryRoot, "workflows/T-1/artifacts/reviews/review-2.md"), `# Review\n\nReviewed ${sourceCommit}. SUCCESS.\n`);
  const readOnly: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: context.repositoryRoot } }] }) } : exec(command, args, cwd);
  let workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.error).toBeUndefined();
  expect(workflow.sourceCommit).toBeUndefined();
  expect(workflow.inspection).toMatchObject({ historyValid: true, source: { state: "missing" }, finishIntegrated: true, finishVerified: true });
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ mode: "complete" });
  await put(join(context.repositoryRoot, "workflows/T-1/events/finish.json"), JSON.stringify({ ...finish, expected_merge_tree: "f".repeat(40) }));
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.finishVerified).not.toBe(true);
  expect(workflow.inspection?.finishError).toContain("base parent and expected merge tree");
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ action: "finish", mode: "reconcile", requiredApproval: true });
});

test.each(["direct", "pull-request"] as const)("%s finish remains complete after independent remote advancement and reports missing verification objects without merging", async (via) => {
  const { context, ticket, root } = await fixture();
  const repo = context.repositoryRoot;
  const git = (...args: string[]) => run("git", ["-C", repo, ...args]);
  await git("remote", "add", "origin", context.origin);
  await git("switch", "-c", "feature/T-1");
  await put(join(repo, "product.ts"), "export const product = 1;\n");
  await git("add", "product.ts"); await git("commit", "-m", "T-1 source");
  const sourceCommit = await git("rev-parse", "HEAD");
  const sourceTree = await git("rev-parse", "HEAD^{tree}");
  await git("switch", "main");
  await put(join(repo, "other.ts"), "export const independent = 2;\n");
  await git("add", "other.ts"); await git("commit", "-m", "Other initiative");
  const plan = await prepareIntegration(repo, sourceCommit, "main", "merge", exec);
  const merged = await git("commit-tree", plan.expected_merge_tree, "-p", plan.base_before, "-p", sourceCommit, "-m", "T-1 integration");
  if (via === "direct") await git("merge", "--ff-only", merged);
  const remote = join(root, "remote.git");
  await run("git", ["init", "--bare", "--quiet", "-b", "main", remote]);
  await git("remote", "set-url", "origin", remote); await git("push", "origin", `${merged}:refs/heads/main`);
  ticket.status = "completed";
  const common = {
    schema: "worktree-receipt/v2", workflow_id: ticket.id, attempt: 1, repository: repo,
    worktree: join(root, "removed-source"), workspace_path: join(root, "removed-source"),
    source_commit: sourceCommit, source_tree: sourceTree, source_branch: "feature/T-1", base_branch: "main",
    muxer: "herdr-app", pane_id: null, agent: "omp", session_id: "parent",
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root: repo, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  await put(join(repo, "workflows/T-1/events/review.json"), JSON.stringify({
    ...common, pane_id: "reviewer", receipt_id: "review-1", parent_receipt: null, phase: "review", status: "completed",
    verdict: "SUCCESS", created_at: "2026-10-01T00:00:00Z",
    review_base_commit: plan.base_before, changed_scope: ["product.ts"], affected_contracts: [],
    integration_checks: [{ argv: ["bun", "test"] }],
    outputs: [{ kind: "review-artifact", ref: "workflows/T-1/artifacts/reviews/review-1.md" }],
  }));
  await put(join(repo, "workflows/T-1/artifacts/reviews/review-1.md"), `# Review\nReviewed ${sourceCommit}. SUCCESS.\n`);
  await put(join(repo, "workflows/T-1/events/failed-attempt.json"), JSON.stringify({
    ...common, receipt_id: "finish-failed", parent_receipt: "review-1", phase: "finish", status: "FINISH_FAILED",
    created_at: "2026-10-01T12:00:00Z", candidate_branch: "integration/failed", candidate_workspace: join(root, "earlier-candidate"),
    failure_step: "validation", failure_reason: "Candidate check failed before integration.",
  }));
  await put(join(repo, "workflows/T-1/events/finish.json"), JSON.stringify({
    ...common, ...plan, schema: "worktree-receipt/v2", receipt_id: "finish-2", parent_receipt: "finish-failed",
    phase: "finish", status: "FINISHED", created_at: "2026-10-02T00:00:00Z", review_receipt: "review-1",
    merged_commit: merged, merged_tree: plan.expected_merge_tree, merged_parents: [plan.base_before, sourceCommit],
    candidate_branch: "integration/T-1", candidate_workspace: join(root, "removed-candidate"),
    remote: "origin", remote_ref: "refs/heads/main", pushed: true, ticket_completed: true, worktree_removed: true, workspace_closed: true,
    ...(via === "pull-request" ? {
      integration_via: via, pull_request_url: "https://github.com/example/repo/pull/1", pull_request_number: 1,
      pull_request_head: sourceCommit, pull_request_base: "main", pull_request_state: "merged", pull_request_merge_commit: merged,
    } : {}),
    validation_results: [{ argv: ["bun", "test"], cwd: repo, exit_code: 0, source_commit: merged, source_tree: plan.expected_merge_tree }],
  }));
  const readOnly: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: repo } }] }) } : exec(command, args, cwd);
  let workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("complete");
  await mkdir(join(root, "removed-candidate"));
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.finishVerified).toBe(false);
  expect(workflow.inspection?.finishIntegrated).toBe(true);
  await rm(join(root, "removed-candidate"), { recursive: true });
  await mkdir(join(root, "earlier-candidate"));
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.finishVerified).toBe(false);
  expect(workflow.inspection?.finishIntegrated).toBe(true);
  await rm(join(root, "earlier-candidate"), { recursive: true });
  let retainedPath: string | undefined;
  const retainedInventory: Exec = async (command, args, cwd) => command === "wt"
    ? {
      code: 0, stdout: JSON.stringify({
        schema: 2, items: [
          { branch: "main", worktree: { path: repo } },
          { branch: "feature/T-1", ...(retainedPath ? { worktree: { path: retainedPath } } : {}) },
        ]
      })
    } : exec(command, args, cwd);
  workflow = await loadTicketWorkflow(context, ticket, retainedInventory);
  expect(workflow.inspection?.finishState).toBe("cleanup_pending");
  expect(workflow.inspection?.finishVerified).toBe(false);
  const finishRecord = JSON.parse(await readFile(join(repo, "workflows/T-1/events/finish.json"), "utf8"));
  const authorizationRef = "workflows/T-1/artifacts/snapshots/finish-authorization.json";
  const authorization = JSON.stringify({
    schemaVersion: "worktree-finish-authorization/v1", workflow_id: "T-1", phase_start: "finish-start",
    source: { worktree: common.worktree, branch: common.source_branch, base_branch: common.base_branch, commit: sourceCommit, tree: sourceTree },
    repository_common_dir: join(repo, ".git"), allow_source_removal: true,
    authorization: "The operator approves removal of the clean source worktree while preserving its branch.",
  });
  await put(join(repo, authorizationRef), authorization);
  const retention = {
    ...finishRecord, source_branch_retained: true, source_branch_retained_commit: sourceCommit,
    cleanup_policy_exception: "Explicit operator approval retains the frozen source branch.",
    finish_authorization_ref: authorizationRef,
    inputs: [{ kind: "snapshot", ref: authorizationRef, sha256: createHash("sha256").update(authorization).digest("hex"), bytes: Buffer.byteLength(authorization), media_type: "application/json" }],
  };
  await put(join(repo, "workflows/T-1/events/finish.json"), JSON.stringify(retention));
  workflow = await loadTicketWorkflow(context, ticket, retainedInventory);
  expect(workflow.inspection?.finishVerified).toBe(true);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("complete");
  await git("update-ref", "refs/heads/feature/T-1", plan.base_before);
  workflow = await loadTicketWorkflow(context, ticket, retainedInventory);
  expect(workflow.inspection?.finishVerified).toBe(false);
  await git("update-ref", "refs/heads/feature/T-1", sourceCommit);
  retainedPath = join(root, "another-source-checkout");
  workflow = await loadTicketWorkflow(context, ticket, retainedInventory);
  expect(workflow.inspection?.finishVerified).toBe(false);
  retainedPath = undefined;
  await put(join(repo, "workflows/T-1/events/finish.json"), JSON.stringify({ ...retention, finish_authorization_ref: undefined }));
  workflow = await loadTicketWorkflow(context, ticket, retainedInventory);
  expect(workflow.inspection?.finishVerified).toBe(false);
  await put(join(repo, "workflows/T-1/events/finish.json"), JSON.stringify(retention));
  const other = join(root, "remote-writer");
  await run("git", ["clone", "--quiet", remote, other]);
  await run("git", ["-C", other, "config", "user.name", "Other"]);
  await run("git", ["-C", other, "config", "user.email", "other@example.invalid"]);
  await put(join(other, "later.ts"), "export const later = 3;\n");
  await run("git", ["-C", other, "add", "."]); await run("git", ["-C", other, "commit", "-m", "Later independent initiative"]);
  await run("git", ["-C", other, "push", "origin", "main"]);
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ mode: "blocked", label: "Fetch remote verification objects" });
  expect(workflow.inspection?.finishIntegrated).toBe(true);
  await git("fetch", "origin", "refs/heads/main");
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("complete");
  expect(await git("rev-parse", "main")).toBe(via === "direct" ? merged : plan.base_before);
}, 60_000);

test("lifecycle statuses cannot replace review results or authorize a zero-attempt result", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, receipt_id: "review-1", parent_receipt: null,
    repository: root, worktree: root, workspace_path: root, source_branch: "main", base_branch: "main",
    source_commit: commit, source_tree: tree, muxer: "herdr", pane_id: "1", agent: "omp", session_id: "parent",
    created_at: "2026-10-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
    phase: "review", event: "phase-result", status: "completed", attempt: 1, verdict: "SUCCESS",
  };
  const inventory: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [] }) } : exec(command, args, cwd);
  const invalid = [
    ...["RUNNING", "approved", "prepared", "started"].map(status => ({ status })),
    { attempt: 0 },
    { event: "operator-approval", status: "approved", attempt: 0 },
    { event: "phase-input-ready", status: "started" },
    { event: "bounded-review-inputs-prepared", status: "prepared" },
  ];
  for (const fields of invalid) {
    await put(join(root, "workflows/T-1/events/review.json"), JSON.stringify({ ...common, ...fields }));
    const workflow = await loadTicketWorkflow(context, ticket, inventory);
    expect(workflow.events?.find(event => event.ref.endsWith("/review.json"))?.error).toBeDefined();
    expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("blocked");
  }
});

test("branch-only and ambiguous inventory remain explicit recovery inputs", async () => {
  const { context, ticket } = await fixture();
  for (const items of [[{ branch: "feature/T-1" }], [{ branch: "feature/T-1-a" }, { branch: "fix/T-1-b" }]]) {
    const inventory: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items }) } : exec(command, args, cwd);
    const workflow = await loadTicketWorkflow(context, ticket, inventory);
    expect(workflow.inspection?.source.candidates).toBe(items.length);
    expect(workflow.inspection?.source.error).toBeDefined();
    const decision = recoveryDecision(ticket, { tickets: [ticket] }, workflow);
    if (items.length === 1) expect(decision).toMatchObject({ action: "start", mode: "takeover", requiredApproval: true });
    else {
      expect(decision).toMatchObject({ mode: "blocked", label: "Resolve source workspace" });
      expect(decision.action).toBeUndefined();
    }
  }
});

test("submission verification requires the exact PR head, base and non-closed publication", async () => {
  const { context, ticket } = await fixture();
  const commit = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD^{tree}"]);
  const workflow: TicketWorkflow = {
    ticketId: ticket.id, receipts: [{
      id: "submit-1", ref: "workflows/T-1/events/submit-1.json", workflowId: ticket.id,
      phase: "submit", status: "completed", sourceCommit: commit, sourceTree: tree,
      sourceBranch: "main", baseBranch: "release", workspacePath: context.repositoryRoot,
      createdAt: "2026-10-01T00:00:00Z", outputs: [], fields: {}, body: "",
    }]
  };
  let pullRequest = { url: "https://github.com/example/inspection-fixture/pull/1", headRefOid: commit, headRefName: "main", baseRefName: "other", state: "OPEN" };
  const observed: Exec = async (command, args, cwd) => {
    if (command === "wt") return { code: 0, stdout: JSON.stringify({ schema: 2, items: [] }) };
    if (command === "gh") return { code: 0, stdout: JSON.stringify([pullRequest]) };
    if (command === "git" && args.includes("ls-remote")) return { code: 0, stdout: `${commit}\trefs/heads/main\n` };
    return exec(command, args, cwd);
  };
  expect((await inspectWorkflow(context, ticket, workflow, observed)).submission?.verified).toBe(false);
  pullRequest = { ...pullRequest, baseRefName: "release", state: "CLOSED" };
  expect((await inspectWorkflow(context, ticket, workflow, observed)).submission?.verified).toBe(false);
  pullRequest = { ...pullRequest, state: "OPEN", headRefName: "other" };
  expect((await inspectWorkflow(context, ticket, workflow, observed)).submission?.verified).toBe(false);
  pullRequest = { ...pullRequest, headRefName: "main" };
  expect((await inspectWorkflow(context, ticket, workflow, observed)).submission?.verified).toBe(true);
});

test("a start written before its pane opens and a result with no evidence run stay valid history", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await put(join(root, ".git/info/exclude"), "/workflows/\n");
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const workflowRoot = "workflows/T-1";
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_commit: commit, source_tree: tree, source_branch: "main", base_branch: "main", muxer: "herdr-app", agent: "pi", session_id: null,
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root, store: "repository", ref: workflowRoot }, inputs: [], outputs: [],
  };
  const start = { ...common, receipt_id: "start-1", parent_receipt: null, phase: "start", event: "phase-start", status: "started", pane_id: null, created_at: "2026-10-01T00:00:00Z" };
  const result = { ...common, receipt_id: "implementation-2", parent_receipt: "start-1", phase: "implementation", event: "phase-result", status: "completed", pane_id: "1", created_at: "2026-10-02T00:00:00Z" };
  await put(join(root, workflowRoot, "events/start-1.json"), JSON.stringify(start));
  await put(join(root, workflowRoot, "events/implementation-2.json"), JSON.stringify(result));
  const readOnly: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) } : exec(command, args, cwd);
  let workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.error).toBeUndefined();
  expect(workflow.inspection?.historyValid).toBe(true);
  await put(join(root, workflowRoot, "events/implementation-2.json"), JSON.stringify({ ...result, pane_id: null }));
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.error).toContain("Receipt pane_id is required.");
  await put(join(root, workflowRoot, "events/implementation-2.json"), JSON.stringify({ ...result, evidence: { store: "repository" } }));
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.error).toContain("receipt evidence ref");
});

test("a review artifact ref relative to the workflow folder resolves inside it", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await put(join(root, ".git/info/exclude"), "/workflows/\n");
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const workflowRoot = "workflows/T-1";
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_commit: commit, source_tree: tree, source_branch: "main", base_branch: "main", muxer: "herdr-app", agent: "pi", pane_id: "1", session_id: null,
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root, store: "repository", ref: workflowRoot }, inputs: [],
  };
  const review = { ...common, receipt_id: "review-1", parent_receipt: null, phase: "review", event: "phase-result", status: "completed", verdict: "FAILURE", created_at: "2026-10-01T00:00:00Z", outputs: [{ kind: "review-artifact", ref: "artifacts/reviews/review-review-1.md" }] };
  await put(join(root, workflowRoot, "events/review-1.json"), JSON.stringify(review));
  await put(join(root, workflowRoot, "artifacts/reviews/review-review-1.md"), `# Review\n\nReviewed ${commit}. FAILURE.\n`);
  const readOnly: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) } : exec(command, args, cwd);
  const workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.artifacts).toMatchObject([{ receiptId: "review-1", state: "readable", matchesSource: true }]);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ action: "review", mode: "reconcile" });
});

test("checksum-bound history supplements repair envelopes without rewriting receipts or losing parents", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await put(join(root, ".git/info/exclude"), "/workflows/\n");
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const workflowRoot = "workflows/T-1";
  const evidence = { store: "repository", ref: `${workflowRoot}/artifacts/evidence/recorded.json` };
  await put(join(root, evidence.ref), '{"observed":true}\n');
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_commit: commit, source_tree: tree, source_branch: "main", base_branch: "main", muxer: "herdr-app", pane_id: "1", agent: "pi", session_id: null,
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root, store: "repository", ref: workflowRoot }, inputs: [], outputs: [],
  };
  const historicalRoot = join(root, "old-worktree");
  const original = JSON.stringify({ ...common, worktree: historicalRoot, workspace_path: historicalRoot, workflow: { ...common.workflow, root: historicalRoot }, receipt_id: "implementation-1", parent_receipt: null, phase: "implementation", event: "phase-result", status: "completed", created_at: "2026-10-01T00:00:00Z" });
  const target = `${workflowRoot}/events/implementation-1.json`;
  await put(join(root, target), original);
  const readOnly: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) } : exec(command, args, cwd);
  expect((await loadTicketWorkflow(context, ticket, readOnly)).inspection?.historyValid).toBe(false);
  const supplement = { ref: target, sha256: createHash("sha256").update(original).digest("hex"), evidence, normalize_workflow_root: true };
  const repair = {
    ...common, receipt_id: "repair-2", parent_receipt: "implementation-1", phase: "fix", event: "history-reconciled", status: "completed",
    created_at: "2026-10-02T00:00:00Z", evidence, inputs: [{ kind: "receipt", ref: target }],
    history_supplements: [supplement],
    history_repair_reason: "Recover missing historical evidence from its retained record.",
    history_repair_authorization: "Explicit fixture repair request.",
  };
  const repairPath = join(root, workflowRoot, "events/repair-2.json");
  await put(repairPath, JSON.stringify(repair));
  let workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.historyValid).toBe(true);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ mode: "begin", action: "review" });
  expect(await readFile(join(root, target), "utf8")).toBe(original);
  expect(workflow.events?.find(event => event.ref === target)?.fields?.evidence).toBeUndefined();
  for (const invalid of [
    { ...supplement, sha256: "0".repeat(64) },
    { ...supplement, source_commit: "f".repeat(40) },
    { ...supplement, parent_receipt: null },
    { ...supplement, evidence: { store: "repository", ref: "../outside" } },
    { ...supplement, evidence: { store: "repository", ref: `${workflowRoot}/artifacts/evidence/missing.json` } },
  ]) {
    await put(repairPath, JSON.stringify({ ...repair, history_supplements: [invalid] }));
    workflow = await loadTicketWorkflow(context, ticket, readOnly);
    expect(workflow.inspection?.historyValid).toBe(false);
    expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("blocked");
  }
  await put(repairPath, JSON.stringify({ ...repair, parent_receipt: "missing-parent" }));
  workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.historyValid).toBe(false);
  expect(workflow.error).toContain("Missing receipt parent");
});

test("missing input refs can be supplemented without changing original bytes or existing provenance", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await put(join(root, ".git/info/exclude"), "/workflows/\n");
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const workflowRoot = "workflows/T-1";
  const artifact = `${workflowRoot}/artifacts/evidence/intent.json`;
  await put(join(root, artifact), '{"scope":"read-only"}\n');
  await put(join(root, "outside.json"), '{"outside":true}\n');
  const escaped = `${workflowRoot}/artifacts/evidence/escape.json`;
  await symlink(join(root, "outside.json"), join(root, escaped));
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_commit: commit, source_tree: tree, source_branch: "main", base_branch: "main", muxer: "herdr-app", pane_id: "1", agent: "pi", session_id: null,
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root, store: "repository", ref: workflowRoot }, outputs: [],
  };
  const originalInputs = [{ kind: "approval", description: "Explicit read-only scope." }, { kind: "evidence", ref: artifact }];
  const original = JSON.stringify({
    ...common, receipt_id: "start-1", parent_receipt: null, phase: "start", event: "phase-complete", status: "blocked",
    created_at: "2026-10-01T00:00:00Z", inputs: originalInputs,
  });
  const target = `${workflowRoot}/events/start-1.json`;
  await put(join(root, target), original);
  const readOnly: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) } : exec(command, args, cwd);
  const supplement = { ref: target, sha256: createHash("sha256").update(original).digest("hex"), input_refs: [{ index: 0, ref: artifact }] };
  const repair = {
    ...common, receipt_id: "repair-2", parent_receipt: "start-1", phase: "start", event: "history-reconciled", status: "blocked",
    created_at: "2026-10-02T00:00:00Z", inputs: [{ kind: "receipt", ref: target }, { kind: "evidence", ref: artifact }],
    history_supplements: [supplement], history_repair_reason: "Supply the absent approval artifact reference.",
    history_repair_authorization: "Explicit fixture envelope-only repair request.",
  };
  const repairPath = join(root, workflowRoot, "events/repair-2.json");
  await put(repairPath, JSON.stringify(repair));
  let workflow = await loadTicketWorkflow(context, ticket, readOnly);
  expect(workflow.inspection?.historyValid).toBe(true);
  expect(workflow.receipts.find(receipt => receipt.fields.receipt_id === "start-1")?.fields.inputs).toEqual([
    { ...originalInputs[0], ref: artifact }, originalInputs[1],
  ]);
  expect(workflow.events?.find(event => event.ref === target)?.fields?.inputs).toEqual(originalInputs);
  expect(await readFile(join(root, target), "utf8")).toBe(original);
  for (const invalid of [
    { ...supplement, sha256: "0".repeat(64) },
    { ...supplement, input_refs: [] },
    { ...supplement, input_refs: [{ index: -1, ref: artifact }] },
    { ...supplement, input_refs: [{ index: 0.5, ref: artifact }] },
    { ...supplement, input_refs: [{ index: 2, ref: artifact }] },
    { ...supplement, input_refs: [{ index: 1, ref: artifact }] },
    { ...supplement, input_refs: [{ index: 0, ref: artifact }, { index: 0, ref: artifact }] },
    { ...supplement, input_refs: [{ index: 0, ref: artifact, status: "completed" }] },
    { ...supplement, input_refs: [{ index: 0, ref: join(root, artifact) }] },
    { ...supplement, input_refs: [{ index: 0, ref: "outside.json" }] },
    { ...supplement, input_refs: [{ index: 0, ref: escaped }] },
    { ...supplement, input_refs: [{ index: 0, ref: target }] },
    { ...supplement, input_refs: [{ index: 0, ref: `${workflowRoot}/artifacts/evidence/missing.json` }] },
    { ...supplement, input_refs: [{ index: 0, ref: `${workflowRoot}/artifacts/evidence` }] },
    { ...supplement, inputs: [{ kind: "approval", ref: artifact }] },
  ]) {
    const supplied = invalid.input_refs?.map(value => ({ kind: "evidence", ref: value.ref })) ?? [];
    await put(repairPath, JSON.stringify({ ...repair, inputs: [...repair.inputs, ...supplied], history_supplements: [invalid] }));
    workflow = await loadTicketWorkflow(context, ticket, readOnly);
    expect(workflow.inspection?.historyValid).toBe(false);
    expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("blocked");
  }
  await put(repairPath, JSON.stringify({ ...repair, inputs: [{ kind: "receipt", ref: target }] }));
  expect((await loadTicketWorkflow(context, ticket, readOnly)).error).toContain("listed in the repair inputs");
  expect(await readFile(join(root, target), "utf8")).toBe(original);
});

test("historical v1 finish workspace repairs preserve source identity and reject unrelated envelopes", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await put(join(root, ".git/info/exclude"), "/workflows/\n");
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const workflowRoot = "workflows/T-1";
  const source = join(root, "removed-source");
  const common = {
    schema: "worktree-receipt/v1", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_commit: commit, source_tree: tree, source_branch: "main", base_branch: "main", muxer: "herdr-app", pane_id: null, agent: "pi", session_id: "parent",
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root, store: "repository", ref: workflowRoot }, inputs: [], outputs: [],
  };
  const historical = {
    ...common, worktree: source, source_workspace_path: source, receipt_id: "finish-1", parent_receipt: null,
    phase: "finish", event: "phase-complete", status: "FINISHED", pushed: true, ticket_completed: true,
    merged_commit: commit, created_at: "2026-10-01T00:00:00Z",
  };
  const target = `${workflowRoot}/events/finish-1.json`;
  const repairPath = join(root, workflowRoot, "events/repair-2.json");
  const readOnly: Exec = async (command, args, cwd) => command === "wt" ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) } : exec(command, args, cwd);
  const original = JSON.stringify(historical);
  await put(join(root, target), original);
  expect((await loadTicketWorkflow(context, ticket, readOnly)).error).toContain("worktree and workspace_path");
  const repair = {
    ...common, receipt_id: "repair-2", parent_receipt: "finish-1", phase: "finish", event: "phase-complete", status: "FINISHED",
    pushed: true, ticket_completed: true, merged_commit: commit, created_at: "2026-10-02T00:00:00Z",
    inputs: [{ kind: "receipt", ref: target }], history_repair_reason: "Normalize the recorded parent checkout to the retained source identity.",
    history_repair_authorization: "Explicit fixture history repair request.",
  };
  const supplement = { ref: target, sha256: createHash("sha256").update(original).digest("hex"), normalize_finish_workspace: true };
  await put(repairPath, JSON.stringify({ ...repair, history_supplements: [supplement] }));
  let workflow = await loadTicketWorkflow(context, { ...ticket, status: "completed" }, readOnly);
  expect(workflow.inspection?.historyValid).toBe(true);
  const effective = workflow.receipts.find(receipt => receipt.id === "finish-1")!;
  expect(effective.fields.workspace_path).toBe(source);
  expect(effective.sourceCommit).toBe(commit);
  expect(effective.parentReceipt).toBeUndefined();
  expect(workflow.events?.find(event => event.ref === target)?.fields?.workspace_path).toBe(root);
  expect(await readFile(join(root, target), "utf8")).toBe(original);
  for (const changes of [
    { schema: "worktree-receipt/v2" }, { phase: "implementation" },
    { workspace_path: source }, { workspace_path: join(root, "unrelated") },
    { source_workspace_path: undefined }, { source_workspace_path: root },
    { worktree: "relative", source_workspace_path: "relative" },
  ]) {
    const bytes = JSON.stringify({ ...historical, ...changes });
    await put(join(root, target), bytes);
    await put(repairPath, JSON.stringify({ ...repair, history_supplements: [{ ...supplement, sha256: createHash("sha256").update(bytes).digest("hex") }] }));
    workflow = await loadTicketWorkflow(context, ticket, readOnly);
    expect(workflow.inspection?.historyValid).toBe(false);
  }
});

test("inspection reports independent root, source and chronology defects on the same receipt", async () => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const start = {
    schema: "worktree-receipt/v2", workflow_id: ticket.id, receipt_id: "start-1",
    phase: "fix", event: "phase-start", status: "started", attempt: 1, parent_receipt: null,
    repository: root, worktree: root, workspace_path: root, source_branch: "main", base_branch: "main",
    source_commit: commit, source_tree: tree, muxer: "herdr", pane_id: null, agent: "omp", session_id: "parent",
    created_at: "2026-11-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  const result = { ...start, receipt_id: "result-2", event: "phase-result", status: "completed", parent_receipt: start.receipt_id, pane_id: "child", created_at: "2026-11-01T00:02:00Z" };
  const completion = {
    ...result, receipt_id: "complete-3", event: "phase-complete", parent_receipt: result.receipt_id,
    source_commit: "f".repeat(40), created_at: "2026-11-01T00:01:00Z",
    workflow: { ...start.workflow, root: join(root, "removed-checkout") },
  };
  await put(join(root, "workflows/T-1/events/start.json"), JSON.stringify(start));
  await put(join(root, "workflows/T-1/events/result.json"), JSON.stringify(result));
  const file = join(root, "workflows/T-1/events/complete.json");
  const original = JSON.stringify(completion);
  await put(file, original);
  const inventory: Exec = (command, args, cwd) => command === "wt" ? Promise.resolve({ code: 0, stdout: JSON.stringify({ schema: 2, items: [] }) }) : exec(command, args, cwd);
  const workflow = await loadTicketWorkflow(context, ticket, inventory);
  const codes = workflow.diagnostics?.filter(issue => issue.ref.endsWith("/complete.json")).map(issue => issue.code);
  expect(codes).toEqual(expect.arrayContaining(["historical_root_unavailable", "source_object_unavailable", "parent_after_child", "completion_source_mismatch"]));
  expect(workflow.inspection?.historyValid).toBe(false);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow).mode).toBe("blocked");
  expect(await readFile(file, "utf8")).toBe(original);
}, 60_000);

test("blocked CLI workflows report evidence and preserve receipts, source, and index", async () => {
  const { context, ticket, root } = await fixture();
  const repo = context.repositoryRoot;
  await run("git", ["-C", repo, "remote", "add", "origin", `https://github.com/example/${root.split("/").at(-1)}.git`]);
  const commit = await run("git", ["-C", repo, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", repo, "rev-parse", "HEAD^{tree}"]);
  const start = {
    schema: "worktree-receipt/v1", receipt_id: "start-1", workflow_id: ticket.id,
    phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null,
    repository: repo, worktree: repo, workspace_path: repo, source_branch: "main", base_branch: "main",
    source_commit: commit, source_tree: tree, muxer: "herdr-app", pane_id: "fixture", agent: "omp", session_id: "fixture",
    created_at: "2026-10-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root: repo, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  const eventRoot = join(repo, "workflows/T-1/events");
  const eventPath = join(eventRoot, "start.json");
  const resultPath = join(eventRoot, "result.json");
  const script = fileURLToPath(new URL("inspect.ts", import.meta.url));
  for (const scenario of ["path_inconsistency", "source_unavailable", "missing_parent_completion", "unusable_review_evidence", "unknown_ownership"]) {
    await rm(resultPath, { force: true });
    await put(eventPath, JSON.stringify({
      ...start,
      ...(scenario === "path_inconsistency" ? { workspace_path: join(repo, "subdirectory") } : {}),
      ...(scenario === "source_unavailable" ? { phase: "implementation", event: "phase-complete", worktree: join(root, "missing"), workspace_path: join(root, "missing"), status: "completed" } : {}),
    }));
    if (["missing_parent_completion", "unusable_review_evidence"].includes(scenario)) {
      await put(eventPath, JSON.stringify({ ...start, ...(scenario === "unusable_review_evidence" ? { phase: "review" } : {}) }));
      await put(resultPath, JSON.stringify({
        ...start, receipt_id: "result-2", parent_receipt: "start-1", event: "phase-result",
        phase: scenario === "unusable_review_evidence" ? "review" : "implementation", status: "completed",
        created_at: "2026-10-02T00:00:00Z", ...(scenario === "unusable_review_evidence" ? { verdict: "SUCCESS" } : {}),
      }));
    }
    const files = await readdir(eventRoot);
    const bytes = await Promise.all(files.map(file => readFile(join(eventRoot, file), "utf8")));
    const index = await readFile(join(repo, ".git/index"));
    const status = await run("git", ["--no-optional-locks", "-C", repo, "status", "--porcelain=v1", "--untracked-files=all"]);
    const machine = await exec(process.execPath, [script, ticket.ref, "--json"], repo);
    if (machine.code) throw new Error(machine.stdout);
    const json = JSON.parse(machine.stdout);
    const blocker = json.blockers.find((item: { code: string }) => item.code === scenario);
    expect(blocker).toBeDefined();
    expect(blocker.missingEvidence[0]).toBeDefined();
    expect(blocker.requiredApproval).toBe(json.decision.requiredApproval);
    if (json.decision.mode === "blocked") expect(blocker.recoveryActions).toEqual([]);
    else if (json.decision.action) expect(blocker.recoveryActions.map((item: { action: string }) => item.action)).toContain(json.decision.action);
    const humanResult = await exec(process.execPath, [script, ticket.ref], repo);
    if (humanResult.code) throw new Error(humanResult.stdout);
    const human = humanResult.stdout;
    expect(human).toContain(`Blocker: ${scenario}`);
    expect(human).toContain(`Mode: ${json.decision.mode}`);
    expect(await readdir(eventRoot)).toEqual(files);
    expect(await Promise.all(files.map(file => readFile(join(eventRoot, file), "utf8")))).toEqual(bytes);
    expect(await readFile(join(repo, ".git/index"))).toEqual(index);
    expect(await run("git", ["--no-optional-locks", "-C", repo, "status", "--porcelain=v1", "--untracked-files=all"])).toBe(status);
  }
}, 120_000);

test("approved relocation supplements recover a moved base without rewriting history or changing the blocked result", async () => {
  const { context, ticket, root } = await fixture();
  const base = context.repositoryRoot;
  const source = join(root, "source");
  await run("git", ["-C", base, "worktree", "add", "-b", "feature/T-1", source]);
  await put(join(base, ".git/info/exclude"), "/workflows/\n");
  const commit = await run("git", ["-C", source, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", source, "rev-parse", "HEAD^{tree}"]);
  const old = join(root, "missing-base");
  const ref = "workflows/T-1/events/start.json";
  const historical = {
    schemaVersion: "worktree-receipt/v3", workflow_id: ticket.id, receipt_id: "start-1",
    phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null,
    repository: old, worktree: source, workspace_path: source, source_branch: "feature/T-1", base_branch: "main",
    source_commit: commit, source_tree: tree, muxer: "herdr-app", pane_id: null, agent: "omp", session_id: "original",
    created_at: "2026-10-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root: old, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  const original = JSON.stringify(historical);
  await put(join(base, ref), original);
  const completionRef = "workflows/T-1/events/complete.json";
  const completionBytes = JSON.stringify({
    ...historical, receipt_id: "complete-2", parent_receipt: "start-1",
    event: "phase-complete", status: "blocked", result_missing: true, created_at: "2026-10-02T00:00:00Z"
  });
  await put(join(base, completionRef), completionBytes);
  const inventory: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "feature/T-1", worktree: { path: source } }] }) }
    : exec(command, args, cwd);
  expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
  const supplements = [[ref, original], [completionRef, completionBytes]].map(([ref, bytes]) => ({
    ref, sha256: createHash("sha256").update(bytes!).digest("hex"), relocate_repository: { from: old, to: base },
  }));
  const repair = {
    ...historical, repository: base, workflow: { ...historical.workflow, root: base },
    receipt_id: "repair-3", parent_receipt: "complete-2", event: "operator-approval", status: "approved", attempt: 0,
    session_id: "repair-owner", created_at: "2026-10-03T00:00:00Z",
    inputs: supplements.map(item => ({ kind: "receipt", ref: item.ref })), history_supplements: supplements,
    history_repair_reason: "The base checkout moved; the source worktree still proves Git identity.",
    history_repair_authorization: "Explicit operator approval for append-only relocation repair.",
  };
  const repairFile = join(base, "workflows/T-1/events/repair.json");
  await put(repairFile, JSON.stringify(repair));
  const workflow = await loadTicketWorkflow(context, ticket, inventory);
  expect(workflow.inspection?.historyValid).toBe(true);
  expect(workflow.receipts.find(item => item.id === "complete-2")?.fields.status).toBe("blocked");
  expect(workflow.events?.find(item => item.ref === ref)?.fields?.repository).toBe(old);
  expect(await readFile(join(base, ref), "utf8")).toBe(original);
  for (const invalid of [
    { ...repair, event: "phase-checkpoint", status: "started" },
    { ...repair, history_supplements: [{ ...supplements[0], sha256: "0".repeat(64) }, supplements[1]] },
    { ...repair, history_supplements: [{ ...supplements[0], relocate_repository: { from: old, to: source } }, supplements[1]] },
  ]) {
    await put(repairFile, JSON.stringify(invalid));
    expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
  }
  const unrelated = join(root, "clone");
  await run("git", ["clone", "--quiet", base, unrelated]);
  for (const changed of [
    { ...historical, worktree: unrelated, workspace_path: unrelated },
    { ...historical, source_tree: "0".repeat(40) },
  ]) {
    const bytes = JSON.stringify(changed);
    await put(join(base, ref), bytes);
    await put(repairFile, JSON.stringify({
      ...repair, history_supplements: [
        { ...supplements[0], sha256: createHash("sha256").update(bytes).digest("hex") }, supplements[1],
      ]
    }));
    expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
  }
  await put(join(base, ref), original);
  await put(repairFile, JSON.stringify(repair));
  await mkdir(old);
  expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
});

test("squash continuation inspection uses the approval workspace and retires old review evidence", async () => {
  const { context, ticket, root } = await fixture();
  const commit = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD^{tree}"]);
  const oldPath = join(root, "retired-source");
  const historical = {
    id: "old-review", ref: "workflows/T-1/events/old-review.json", workflowId: ticket.id,
    phase: "review", status: "completed", verdict: "SUCCESS", sourceCommit: commit, sourceTree: tree,
    sourceBranch: "feature/T-1", baseBranch: "main", workspacePath: oldPath,
    createdAt: "2026-10-01T00:00:00Z", outputs: ["workflows/T-1/artifacts/reviews/old-review.md"],
    fields: { event: "phase-result" }, body: "",
  };
  const approval = {
    ...historical, id: "squash-approval", ref: "workflows/T-1/events/squash-approval.json",
    phase: "start", status: "approved", verdict: undefined, sourceBranch: "main",
    workspacePath: context.repositoryRoot, parentReceipt: historical.id, outputs: [],
    createdAt: "2026-10-02T00:00:00Z",
    fields: {
      schemaVersion: "worktree-receipt/v4", event: "operator-approval", status: "approved",
      squash_recovery: { plan_ref: "artifacts/snapshots/squash-plan.json", plan_sha256: "a".repeat(64) },
    },
  };
  const workflow: TicketWorkflow = { ticketId: ticket.id, receipts: [approval, historical] };
  const observedPaths: string[] = [];
  const inventory: Exec = async (command, args, cwd) => {
    if (command === "wt") return {
      code: 0, stdout: JSON.stringify({
        schema: 2, items: [
          { branch: "main", path: context.repositoryRoot },
          { branch: "feature/T-1", path: oldPath, marker: "working" },
        ]
      })
    };
    if (command === "git" && args.includes("--show-toplevel")) observedPaths.push(args[args.indexOf("-C") + 1]!);
    return exec(command, args, cwd);
  };
  workflow.inspection = await inspectWorkflow(context, ticket, workflow, inventory);
  expect(workflow.inspection.source).toMatchObject({ state: "available", path: context.repositoryRoot, branch: "main", commit, tree, dirty: false, candidates: 1 });
  expect(observedPaths).toEqual([context.repositoryRoot]);
  expect(workflow.inspection.ownership).toBe("unknown");
  expect(workflow.inspection.artifacts).toEqual([]);
  expect(workflow.inspection.finishVerified).toBeUndefined();
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ action: "start", mode: "begin", parentReceipt: approval.ref });
  await run("git", ["-C", context.repositoryRoot, "commit", "--allow-empty", "-m", "Advance continuation"]);
  workflow.inspection = await inspectWorkflow(context, ticket, workflow, inventory);
  expect(workflow.inspection.historyValid).toBe(true);
  expect(workflow.inspection.source.commit).not.toBe(commit);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ mode: "blocked", label: "Resolve continuation source" });
}, 60_000);

test("history loading validates squash proofs before retiring paths and preserves raw identities", async () => {
  const { context, ticket, root } = await fixture();
  const repository = context.repositoryRoot;
  await put(join(repository, ".git/info/exclude"), "/workflows/\n");
  await run("git", ["-C", repository, "checkout", "-b", "historical/T-1"]);
  await put(join(repository, "product.txt"), "Historical implementation\n");
  await run("git", ["-C", repository, "add", "product.txt"]);
  await run("git", ["-C", repository, "commit", "-m", "Historical implementation"]);
  const sourceCommit = await run("git", ["-C", repository, "rev-parse", "HEAD"]);
  const sourceTree = await run("git", ["-C", repository, "rev-parse", "HEAD^{tree}"]);
  await run("git", ["-C", repository, "checkout", "main"]);
  await run("git", ["-C", repository, "merge", "--squash", "historical/T-1"]);
  await run("git", ["-C", repository, "commit", "-m", "Squash historical implementation"]);
  const integration = await run("git", ["-C", repository, "rev-parse", "HEAD"]);
  const continuation = join(root, "continuation");
  await run("git", ["-C", repository, "worktree", "add", "-b", "continuation/T-1", continuation]);
  const retiredRepository = join(root, "retired-publication");
  const retiredSource = join(root, "retired-source");
  await mkdir(retiredRepository);
  await mkdir(retiredSource);
  const historicalRef = "workflows/T-1/events/historical.json";
  const original = {
    schemaVersion: "worktree-receipt/v3", receipt_id: "historical", workflow_id: ticket.id,
    phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null,
    repository: retiredRepository, worktree: retiredSource, workspace_path: retiredSource,
    source_branch: "historical/T-1", base_branch: "main", source_commit: sourceCommit, source_tree: sourceTree,
    muxer: "herdr-app", pane_id: null, agent: "omp", session_id: "historical",
    created_at: "2026-10-01T00:00:00Z", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend },
    ticket_ref: ticket.ref, workflow: { root: retiredRepository, store: "repository", ref: "workflows/T-1" },
    inputs: [], outputs: [],
  };
  const historicalBytes = JSON.stringify(original);
  const sha256 = (content: string): string => createHash("sha256").update(content).digest("hex");
  const target = { ref: historicalRef, sha256: sha256(historicalBytes) };
  await put(join(repository, historicalRef), historicalBytes);
  const request = {
    schemaVersion: "worktree-squash-recovery-request/v1" as const,
    ticket_ref: ticket.ref, targets: [historicalRef], source_commit: sourceCommit,
    integration_commit: integration, target_branch: "main", continuation_worktree: continuation,
    liveness: { ownership: "inactive" as const, observed_at: new Date().toISOString(), operator: "Fixture operator", evidence: "Fixture has no running phase sessions or reservations." },
  };
  const mapping = await captureSquashMapping(request, context, exec);
  const plan: SquashRecoveryPlan = {
    schemaVersion: "worktree-squash-recovery-plan/v1", request,
    workflow: { root: repository, ref: "workflows/T-1", path: join(repository, "workflows/T-1"), store: "repository" },
    inventory: [target], targets: [target], tip: original.receipt_id, ...mapping, blockers: [],
    coordination: { sha256: sha256("Isolated fixture ownership observation"), ownership: "inactive", reservation_refs: [], blockers: [] },
  };
  const planRef = "workflows/T-1/artifacts/snapshots/squash-plan.json";
  const planBytes = JSON.stringify(plan);
  await put(join(repository, planRef), planBytes);
  const approval = {
    ...original, schemaVersion: "worktree-receipt/v4", receipt_id: "squash-approval",
    parent_receipt: original.receipt_id, event: "operator-approval", status: "approved", attempt: 0,
    repository, workflow: { ...original.workflow, root: repository },
    worktree: continuation, workspace_path: continuation, source_branch: mapping.continuation.branch,
    source_commit: mapping.continuation.commit, source_tree: mapping.continuation.tree,
    session_id: "recovery", created_at: new Date(Date.now() + 1000).toISOString(),
    history_repair_authorization: "Operator approves this exact squash mapping and fresh implementation boundary.",
    squash_recovery: { plan_ref: planRef, plan_sha256: squashPlanHash(plan), difference_sha256: mapping.integration.difference.sha256 },
    inputs: [
      { kind: "receipt", ...target, bytes: Buffer.byteLength(historicalBytes), media_type: "application/json" },
      { kind: "artifact", ref: planRef, sha256: sha256(planBytes), bytes: Buffer.byteLength(planBytes), media_type: "application/json" },
    ],
  };
  const approvalFile = join(repository, "workflows/T-1/events/squash-approval.json");
  await put(approvalFile, JSON.stringify(approval));
  const inventory: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: mapping.continuation.branch, path: continuation }] }) }
    : exec(command, args, cwd);
  const workflow = await loadTicketWorkflow(context, ticket, inventory);
  expect(workflow.error).toBeUndefined();
  expect(workflow.inspection?.historyValid).toBe(true);
  expect(workflow.receipts.find(receipt => receipt.id === original.receipt_id)?.fields).toEqual(original);
  expect(workflow.events?.find(event => event.ref === historicalRef)?.fields).toEqual(original);
  expect(workflow.inspection?.source.path).toBe(continuation);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ action: "start", mode: "begin" });
  const observation = await loadTicketWorkflow(context, ticket, inventory, { mode: "coordination" });
  expect(observation.inspection?.historyValid).toBe(false);
  expect(observation.inventory?.envelopesValid).not.toBe(true);
  expect(observation.error).toContain("Git proof is unverified");
  await put(join(repository, historicalRef), JSON.stringify({ ...original, status: "blocked" }));
  expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
  await put(join(repository, historicalRef), historicalBytes);
  await put(approvalFile, JSON.stringify({ ...approval, source_commit: sourceCommit, source_tree: sourceTree }));
  expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
  await put(approvalFile, JSON.stringify(approval));
  await run("git", ["init", "--quiet", retiredSource]);
  expect((await loadTicketWorkflow(context, ticket, inventory)).inspection?.historyValid).toBe(false);
  expect(await readFile(join(repository, historicalRef), "utf8")).toBe(historicalBytes);
}, 60_000);

test.each(["submit", "finish"])("observes an active %s worker outside the source cwd by run identity", async phase => {
  const { context, ticket } = await fixture();
  const commit = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD^{tree}"]);
  const receipt = {
    id: "worker", ref: "workflows/T-1/events/worker.yaml", workflowId: ticket.id, phase, status: "started", sourceCommit: commit, sourceTree: tree, sourceBranch: "feature/T-1", baseBranch: "main", workspacePath: join(context.repositoryRoot, "removed-source"), createdAt: new Date().toISOString(), sessionId: "worker-session", outputs: [], body: "",
    fields: { phase, event: "phase-checkpoint", attempt: 1, run_id: "worker-run", operation_id: "operation", agent: "omp", integration_via: "pull-request", pull_request_state: "open" }
  };
  const workflow: TicketWorkflow = { ticketId: ticket.id, receipts: [receipt] };
  const calls: string[][] = [];
  const observe: Exec = async (command, args, cwd) => {
    calls.push([command, ...args]);
    if (command === "wt") return { code: 0, stdout: "[]" };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) return {
      code: 0, stdout: JSON.stringify({
        manifest: { runId: "worker-run", operationId: "operation", agent: "omp", cwd: context.repositoryRoot }, signal: { state: "running" },
        modelChecks: [{ state: { session: "worker-session" } }]
      })
    };
    if (command === "gh") return { code: 0, stdout: "[]" };
    if (args.includes("ls-remote")) return { code: 0, stdout: "" };
    return exec(command, args, cwd);
  };
  const inspection = await inspectWorkflow(context, ticket, workflow, observe);
  expect(inspection.worker).toMatchObject({ runId: "worker-run", sessionId: "worker-session", state: "active" });
  expect(inspection.ownership).toBe("active");
  expect(recoveryDecision(ticket, { tickets: [ticket] }, { ...workflow, inspection }).mode).toBe("observe");
  expect(calls.some(call => call.includes("push") || call.includes("merge") || call.includes("create"))).toBe(false);
  if (phase === "finish") expect(inspection.finishState).toBe("pending_pr");
}, 60_000);

test.each(["submit", "finish"])("history rejects missing or changed delegated %s evidence without rewriting receipts", async phase => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  const commit = await run("git", ["-C", root, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", root, "rev-parse", "HEAD^{tree}"]);
  const workflowRef = "workflows/T-1";
  const runId = "00000000-0000-4000-8000-000000000001";
  const artifact = async (name: string, value: unknown) => {
    const ref = `${workflowRef}/artifacts/snapshots/${name}.json`;
    const bytes = Buffer.from(JSON.stringify(value));
    await put(join(root, ref), bytes.toString());
    return artifactMetadata(ref, bytes);
  };
  const policy = await artifact("policy", {
    schemaVersion: "worktree-launch-policy/v1", workflow_id: ticket.id, phase, phase_start: "phase-start",
    captured_at: "2026-10-01T00:00:00Z",
    config: { ref: "docs/agents/worktree.toml", present: false, sha256: null },
    caller: { agent: "omp", version: "19.4.9", session: "parent", instance: "parent-instance" },
    requested_selector: "inherit", selected_agent: "omp", native_target: { model: "selected" },
    expected_model: { model: "selected", provider: "fixture" }, instructions: "",
  });
  const model = await artifact("model", {
    schemaVersion: "muxer-model-check/v1", runId, stage: "released", status: "accepted",
    state: {
      schemaVersion: "agent-model-state/v1", agent: "omp", version: "19.4.9", session: "worker", instance: "worker-instance",
      revision: 1, capturedAt: Date.parse("2026-10-01T00:00:01Z"), channel: "live-extension", observed: { model: "selected", provider: "fixture" }
    },
  });
  const shutdown = await artifact("shutdown", {
    schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "confirmed",
    processes: [{ pid: 123, bootId: "00000000-0000-4000-8000-000000000002", startTicks: "42", command: "fixture", state: "stopped" }],
  });
  const common = {
    schemaVersion: "worktree-receipt/v4", workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_branch: "main", base_branch: "main", source_commit: commit, source_tree: tree, muxer: "tern", agent: "omp", pane_id: "pane", session_id: "parent",
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref, workflow: { store: "repository", root, ref: workflowRef },
    inputs: [], outputs: [],
  };
  const entries: Record<string, unknown>[] = [
    { ...common, receipt_id: "start", phase: "start", event: "phase-start", status: "started", parent_receipt: null, created_at: "2026-10-01T00:00:00Z" },
    {
      ...common, receipt_id: "phase-start", phase, event: "phase-start", status: "started", parent_receipt: "start", created_at: "2026-10-01T00:00:01Z",
      launch_policy_ref: policy.ref, inputs: [policy]
    },
    {
      ...common, receipt_id: "result", phase, event: "phase-result", status: "blocked", parent_receipt: "phase-start", created_at: "2026-10-01T00:00:02Z",
      session_id: "worker", run_id: runId, operation_id: "operation", delegation_contract: "worktree-delegated-phase/v1",
      launch_policy_ref: policy.ref, worker_model_ref: model.ref, inputs: [policy, model]
    },
    {
      ...common, receipt_id: "complete", phase, event: "phase-complete", status: "blocked", parent_receipt: "result", created_at: "2026-10-01T00:00:03Z",
      worker_shutdown_ref: shutdown.ref, inputs: [shutdown]
    },
  ];
  const paths = entries.map(entry => join(root, workflowRef, "events", `${entry.receipt_id}.json`));
  const originals = entries.map(entry => JSON.stringify(entry));
  for (let i = 0; i < entries.length; i++) await put(paths[i], originals[i]);
  const observe: Exec = async (command, args, cwd) => {
    if (command === "wt") return { code: 0, stdout: "[]" };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) return { code: 1, stdout: "No live fixture worker" };
    if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
    return exec(command, args, cwd);
  };
  const valid = await loadTicketWorkflow(context, ticket, observe);
  expect(valid.error).toBeUndefined();
  expect(valid.inspection?.historyValid).toBe(true);
  const required = ["run_id", "operation_id", "launch_policy_ref", "worker_model_ref"];
  const mutations: [number, Record<string, unknown>][] = [[1, { launch_policy_ref: undefined }], [3, { worker_shutdown_ref: undefined }]];
  for (let mask = 1; mask < 1 << required.length; mask++) {
    mutations.push([2, Object.fromEntries(required.filter((_, index) => mask & (1 << index)).map(key => [key, undefined]))]);
  }
  for (const key of required) for (const value of ["", " "]) mutations.push([2, { [key]: value }]);
  mutations.push([2, Object.fromEntries(["delegation_contract", ...required].map(key => [key, undefined]))]);
  for (const [index, patch] of mutations) {
    const invalid = { ...entries[index], ...patch };
    const bytes = JSON.stringify(invalid);
    await put(paths[index], bytes);
    const history = await loadTicketWorkflow(context, ticket, observe);
    expect(history.inspection?.historyValid).toBe(false);
    expect(history.diagnostics).toContainEqual(expect.objectContaining({ code: "invalid_phase_evidence", severity: "error" }));
    expect(recoveryDecision(ticket, { tickets: [ticket] }, history).mode).toBe("blocked");
    expect(await readFile(paths[index], "utf8")).toBe(bytes);
    await put(paths[index], originals[index]);
  }
  for (const metadata of [policy, model, shutdown]) {
    const path = join(root, metadata.ref);
    const original = await readFile(path, "utf8");
    for (const changed of [undefined, original + " "]) {
      if (changed === undefined) await rm(path);
      else await put(path, changed);
      const history = await loadTicketWorkflow(context, ticket, observe);
      expect(history.inspection?.historyValid).toBe(false);
      expect(recoveryDecision(ticket, { tickets: [ticket] }, history).mode).toBe("blocked");
      for (let i = 0; i < paths.length; i++) expect(await readFile(paths[i], "utf8")).toBe(originals[i]);
    }
    await put(path, original);
  }
  expect((await loadTicketWorkflow(context, ticket, observe)).inspection?.historyValid).toBe(true);
}, 30_000);

test.each(["submit", "finish"])("stopped prior %s worker cannot clear a different active workspace owner", async phase => {
  const { context, ticket } = await fixture();
  const commit = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD"]);
  const tree = await run("git", ["-C", context.repositoryRoot, "rev-parse", "HEAD^{tree}"]);
  const receipt = {
    id: "prior-result", ref: "workflows/T-1/events/prior-result.yaml", workflowId: ticket.id, phase, status: "completed",
    sourceCommit: commit, sourceTree: tree, sourceBranch: "main", baseBranch: "main", workspacePath: context.repositoryRoot,
    createdAt: new Date().toISOString(), sessionId: "prior-worker", outputs: [], body: "",
    fields: { phase, event: "phase-result", attempt: 1, run_id: "prior-run", operation_id: "prior-operation", agent: "omp" },
  };
  const workflow: TicketWorkflow = { ticketId: ticket.id, receipts: [receipt] };
  const mutations: string[][] = [];
  const observe: Exec = async (command, args, cwd) => {
    if (args.some(arg => ["push", "merge", "create", "remove"].includes(arg))) mutations.push([command, ...args]);
    if (command === "wt") return { code: 0, stdout: JSON.stringify([{ branch: "main", path: context.repositoryRoot, marker: "working", session_id: "different-owner" }]) };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) return {
      code: 0, stdout: JSON.stringify({
        manifest: { runId: "prior-run", operationId: "prior-operation", agent: "omp", cwd: context.repositoryRoot },
        signal: { state: "completed" }, resources: { shutdown: "confirmed" }, modelChecks: [{ state: { session: "prior-worker" } }],
      })
    };
    if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
    return exec(command, args, cwd);
  };
  const inspection = await inspectWorkflow(context, ticket, workflow, observe);
  expect(inspection.worker).toMatchObject({ runId: "prior-run", sessionId: "prior-worker", state: "inactive" });
  expect(inspection.ownership).toBe("active");
  expect(recoveryDecision(ticket, { tickets: [ticket] }, { ...workflow, inspection }).mode).toBe("observe");
  expect(mutations).toEqual([]);
});

test.each(["valid", "wrong-source", "corrupt"] as const)("externalized optional finding inspection is source-bound and read-only: %s", async state => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  await writeFile(join(root, ".git/info/exclude"), "\nworkflows/\n", { flag: "a" });
  const [commit, tree] = (await run("git", ["-C", root, "rev-parse", "HEAD", "HEAD^{tree}"])).split("\n") as [string, string];
  const reviewRef = "workflows/T-1/artifacts/reviews/review.md";
  const findingsRef = "workflows/T-1/artifacts/snapshots/findings.json";
  const reviewBytes = Buffer.from(`# Review\n\nSUCCESS for ${commit}\n`);
  const findingBytes = Buffer.from(JSON.stringify({ source_commit: state === "wrong-source" ? "f".repeat(40) : commit, source_tree: tree, findings: [{ id: "N-1", severity: "non-blocking", file: "src/model.ts", line: 1 }] }));
  await put(join(root, reviewRef), reviewBytes.toString());
  await put(join(root, findingsRef), state === "corrupt" ? "{}" : findingBytes.toString());
  const common = {
    workflowId: ticket.id, sourceCommit: commit, sourceTree: tree, createdAt: "2026-10-01T00:00:00Z",
    workspacePath: root, sourceBranch: "main", baseBranch: "main", body: "",
  };
  const result = {
    ...common, id: "review-result", ref: "workflows/T-1/events/review-result.yaml", phase: "review", status: "completed", verdict: "SUCCESS", outputs: [reviewRef, findingsRef],
    fields: {
      event: "phase-result", findings_ref: findingsRef, workflow: { root, ref: "workflows/T-1", store: "repository" },
      outputs: [{ ...artifactMetadata(reviewRef, reviewBytes), kind: "review" }, { ...artifactMetadata(findingsRef, findingBytes), kind: "snapshot" }],
    },
  };
  const completion = { ...common, id: "review-complete", ref: "workflows/T-1/events/review-complete.yaml", parentReceipt: result.id, phase: "review", status: "completed", outputs: [], fields: { event: "phase-complete" } };
  const workflow: TicketWorkflow = { ticketId: ticket.id, receipts: [completion, result] };
  const observe: Exec = async (command, args, cwd) => command === "wt"
    ? { code: 0, stdout: JSON.stringify({ schema: 2, items: [{ branch: "main", worktree: { path: root } }] }) }
    : exec(command, args, cwd);
  const before = await Promise.all([reviewRef, findingsRef].map(ref => readFile(join(root, ref))));
  workflow.inspection = await inspectWorkflow(context, ticket, workflow, observe);
  const decision = recoveryDecision(ticket, { tickets: [ticket] }, workflow);
  if (state === "valid") {
    expect(decision.action).toBe("finish");
    expect(decision.alternatives).toContain("fix");
  } else {
    expect(decision.action).toBe("review");
    expect(decision.alternatives ?? []).not.toContain("fix");
  }
  expect(await Promise.all([reviewRef, findingsRef].map(ref => readFile(join(root, ref))))).toEqual(before);
});

test.each([1, 2, 3])("retained v%i phase evidence keeps its historical bytes and recovery semantics", async version => {
  const { context, ticket } = await fixture();
  const root = context.repositoryRoot;
  const [commit, tree] = (await run("git", ["-C", root, "rev-parse", "HEAD", "HEAD^{tree}"])).split("\n");
  const common = {
    ...(version === 3 ? { schemaVersion: "worktree-receipt/v3" } : { schema: `worktree-receipt/v${version}` }),
    workflow_id: ticket.id, attempt: 1, repository: root, worktree: root, workspace_path: root,
    source_commit: commit, source_tree: tree, source_branch: "main", base_branch: "main", muxer: "tern", agent: "omp", pane_id: "pane", session_id: "parent",
    ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref,
    workflow: { root, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [],
  };
  const entries = [
    { ...common, receipt_id: "start", parent_receipt: null, phase: "start", event: "phase-start", status: "started", created_at: "2026-10-01T00:00:00Z" },
    { ...common, receipt_id: "submit-start", parent_receipt: "start", phase: "submit", event: "phase-start", status: "started", created_at: "2026-10-01T00:00:01Z" },
    { ...common, receipt_id: "submit-result", parent_receipt: "submit-start", phase: "submit", event: "phase-result", status: "blocked", created_at: "2026-10-01T00:00:02Z" },
  ];
  const paths = entries.map(entry => join(root, "workflows/T-1/events", entry.receipt_id + ".json"));
  const bytes = entries.map(entry => JSON.stringify(entry, null, 2) + "\n");
  for (let i = 0; i < paths.length; i++) await put(paths[i], bytes[i]);
  const observe: Exec = async (command, args, cwd) => {
    if (command === "wt") return { code: 0, stdout: "[]" };
    if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
    return exec(command, args, cwd);
  };
  const workflow = await loadTicketWorkflow(context, ticket, observe);
  expect(workflow.error).toBeUndefined();
  expect(workflow.inspection?.historyValid).toBe(true);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, workflow)).toMatchObject({ action: "submit", mode: "reconcile" });
  expect(await Promise.all(paths.map(path => readFile(path, "utf8")))).toEqual(bytes);
});
