// Exercises actual operation CLIs, retained transport files and authoritative YAML in isolated repositories.
import { afterEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspectReceiptDiagnostics } from "./receipt-diagnostics";
import { generateReceipt } from "./phase-context";
import { loadTicketWorkflow } from "./workflow";
import { recoveryDecision } from "./recovery";
import type { SharedAgentContext, Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { TicketRecord } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";

import { LiveRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const records = join(root, "matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts");
const delivery = join(root, "agent-core/skills/result-delivery/scripts/router.ts");
const contextCli = join(root, "agent-core/skills/shared-context/scripts/shared-context/cli.ts");
const writer = fileURLToPath(new URL("./write-result.ts", import.meta.url));
const temporary: string[] = [];
const inspector = fileURLToPath(new URL("./inspect.ts", import.meta.url));
afterEach(async () => { await Promise.all(temporary.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))); });

async function run(command: string, args: string[], env: Record<string, string | undefined> = {}, cwd = tmpdir()) {
  const child = Bun.spawn([command, ...args], { cwd, env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined, MUXER_SUBAGENT_ROLE: undefined, MUXER_SUBAGENT_RUN_ID: undefined, MUXER_SUBAGENT_PARENT_RUN_ID: undefined, ...env }, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout, stderr, code };
}

// Existing publication scenarios now prepare phase context instead of copying an envelope to the writer.
async function publishPhase(receipt: Record<string, unknown>, input: string, repository: string, env: Record<string, string | undefined> = {}, parent = false, cwd = tmpdir()) {
  const { schema, schemaVersion, receipt_id, workflow_id, event, phase, attempt, parent_receipt, worktree, workspace_path: _workspace, source_branch, base_branch, source_commit, source_tree, repository: _repository, ticket, ticket_ref: _ticketRef, workflow: _workflow, muxer, agent, pane_id, session_id, ...outcome } = receipt;
  const context = {
    ...(schemaVersion ? { schemaVersion: "worktree-phase-context/v2" } : { schema: "worktree-phase-context/v1" }), receipt_schema: schemaVersion ?? schema, receipt_id, workflow_id, event, phase, attempt, parent_receipt, ticket,
    source: { worktree, branch: source_branch, base_branch, commit: source_commit, tree: source_tree },
    session: { muxer, agent, pane_id, session_id, ...(!parent ? { run_id: "integration-run" } : {}), operation_id: !parent && env.RESULT_DELIVERY_CONTEXT ? JSON.parse(await readFile(env.RESULT_DELIVERY_CONTEXT, "utf8")).operationId : undefined },
  };
  await writeFile(input + ".phase.json", JSON.stringify(context));
  await writeFile(input, JSON.stringify(outcome));
  return run(writer, [...(parent ? ["--parent-event"] : []), "--repository", repository, "--phase-context", input + ".phase.json", "--input", input], env, cwd);
}
async function fixture(retained = true) {
  const directory = await mkdtemp(join(tmpdir(), "delivery-workflow-"));
  temporary.push(directory);
  const repository = join(directory, "repository");
  await mkdir(repository);
  execFileSync("git", ["init", "--quiet", "--initial-branch=main", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", "https://github.com/result-delivery-tests/" + crypto.randomUUID() + ".git"]);
  execFileSync("git", ["-C", repository, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "--allow-empty", "-m", "test: seed isolated repository"]);
  async function markdown(relative: string, fields: Record<string, unknown>, body: string) {
    const destination = join(repository, relative);
    const query = 'import "github.com/harehare/okf.mq" | okf::okf_stringify(' + JSON.stringify({ frontmatter: fields, body }) + ')';
    const text = execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "null", "-F", "text", query], { encoding: "utf8" });
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, text);
  }
  await markdown("docs/agents/issue-tracker.md", { backend: "local-markdown", "issue-root": "tracker/tickets", "initiative-root": "tracker/initiatives" }, "# Tracker\n");
  await mkdir(join(repository, "tracker/tickets"), { recursive: true });
  await markdown("tracker/tickets/TASK-1.md", { schema: "tracker-ticket/v1", id: "TASK-1", title: "Validate receipt", work_status: "claimed", blocked_by: [] }, "# Validate receipt\n");
  await markdown("tracker/initiatives/check/index.md", { schema: "tracker-initiative/v1", id: "check", title: "Check delivery" }, "# Check delivery\n\n## Tickets\n");
  const resolved = await run(contextCli, ["resolve", "workflow", "--id", "TASK-1", "--json"], {}, repository);
  if (resolved.code !== 0) throw new Error(resolved.stderr);
  const workflow = JSON.parse(resolved.stdout);
  const commit = execFileSync("git", ["-C", repository, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const tree = execFileSync("git", ["-C", repository, "rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
  async function context(schema: string, operationId: string) {
    const file = join(directory, operationId + ".context.json");
    const target = join(directory, operationId + ".result.json");
    await writeFile(file, JSON.stringify({ schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId: "integration-run", operationId, target: { path: target, ref: pathToFileURL(target).href, schema } }));
    return { file, target };
  }
  const receipt: Record<string, unknown> = { schema: "worktree-receipt/v1", event: "phase-result", receipt_id: "implementation-0002", workflow_id: "TASK-1", phase: "implementation", attempt: 1, parent_receipt: "start-0001", repository, worktree: repository, source_branch: "main", base_branch: "main", source_commit: commit, source_tree: tree, created_at: new Date().toISOString(), muxer: "tmux", workspace_path: repository, pane_id: "test-pane", agent: "omp", session_id: "test-session", ticket: { backend: "local-markdown", id: "TASK-1", ref: "tracker/tickets/TASK-1.md" }, workflow: { store: workflow.store, root: workflow.root, ref: workflow.ref }, ticket_ref: "tracker/tickets/TASK-1.md", inputs: [{ kind: "receipt", ref: "start-0001" }], outputs: [{ kind: "receipt", ref: "implementation-0002" }], status: "completed", changed_files: [], validation: [{ command: "smoke", result: "passed" }], summary: "Checked the delivery workflow", open_questions: [] };
  if (retained) {
    await mkdir(join(workflow.path, "events"), { recursive: true });
    await writeFile(join(workflow.path, "events/start-0001.yaml"), Bun.YAML.stringify({ ...receipt, receipt_id: "start-0001", event: "phase-start", phase: "start", status: "started", parent_receipt: null }));
  }
  return { directory, repository, workflow, receipt, context };
}

test("ticket CLI keeps machine JSON and gives humans a summary without losing a required handoff", async () => {
  const f = await fixture();
  const flags = ["check", "--repository", f.repository, "--initiative", "check"];
  const machine = await run(records, flags);
  expect(machine.code).toBe(0);
  expect(JSON.parse(machine.stdout).initiatives[0].ref).toBe("tracker/initiatives/check/index.md");
  const human = await run(records, [...flags, "--format", "human"]);
  expect(human.code).toBe(0);
  expect(human.stdout).toContain("tracker/initiatives/check/index.md");
  expect(human.stdout.trim().startsWith("{")).toBe(false);
  const context = await f.context("tracker-result/v2", "ticket-check");
  const delegated = await run(records, [...flags, "--deliver", "--format", "human"], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(delegated.code).toBe(0);
  expect(JSON.parse(delegated.stdout).kind).toBe("reference");
  const reread = await run(delivery, ["read", "--context", context.file]);
  expect(reread.code).toBe(0);
  expect(JSON.parse(reread.stdout).validation.status).toBe("passed");
}, 120_000);

test("phase writer publishes authoritative YAML and a verifiable result in one operation", async () => {
  const f = await fixture();
  const context = await f.context("worktree-receipt/v1", "phase-result");
  const input = join(f.directory, "receipt.json");
  await writeFile(input, JSON.stringify(f.receipt));
  const parentPath = join(f.workflow.path, "events/start-0001.yaml");
  const retained = await readFile(parentPath, "utf8");
  await rm(parentPath);
  const unassigned = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(unassigned.code).not.toBe(0);
  expect(unassigned.stderr).toContain("requires --phase-context");
  expect(await Bun.file(context.target).exists()).toBe(false);
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
  await writeFile(parentPath, retained);
  await writeFile(input, JSON.stringify({ ...f.receipt, session_id: "invented-session" }));
  const wrongSession = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(wrongSession.code).not.toBe(0);
  expect(wrongSession.stderr).toContain("differs from retained phase identity");
  await writeFile(input, JSON.stringify(f.receipt));
  execFileSync("git", ["-C", f.repository, "switch", "--quiet", "-c", "wrong-branch"]);
  expect(execFileSync("git", ["-C", f.repository, "rev-parse", "HEAD", "HEAD^{tree}"], { encoding: "utf8" }).trim().split("\n")).toEqual([f.receipt.source_commit as string, f.receipt.source_tree as string]);
  const wrongBranch = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(wrongBranch.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
  expect(await Bun.file(context.target).exists()).toBe(false);
  expect(await readFile(parentPath, "utf8")).toBe(retained);
  execFileSync("git", ["-C", f.repository, "switch", "--quiet", "main"]);
  const result = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(result.code).toBe(0);
  const reference = JSON.parse(result.stdout);
  expect(reference.kind).toBe("reference");
  const event = join(f.workflow.path, "events/implementation-0002.yaml");
  const source = await readFile(event, "utf8");
  expect(Bun.YAML.parse(source)).toEqual(f.receipt);
  const reread = await run(delivery, ["read", "--context", context.file]);
  expect(reread.code).toBe(0);
  expect(JSON.parse(reread.stdout)).toEqual(f.receipt);
  const ack = await run(delivery, ["ack", "--context", context.file, "--sha256", reference.sha256]);
  expect(ack.code).toBe(0);
  expect(await readFile(event, "utf8")).toBe(source);
  const duplicate = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(duplicate.code).not.toBe(0);
  expect(await readFile(event, "utf8")).toBe(source);
  await writeFile(input, JSON.stringify({ ...f.receipt, receipt_id: "second-final-result" }));
  const second = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(second.code).not.toBe(0);
  expect(second.stderr).toContain("assigned final result already exists");
  expect(await Bun.file(join(f.workflow.path, "events/second-final-result.yaml")).exists()).toBe(false);
}, 120_000);

test("phase writer accepts a shared store alias without following event-directory symlinks", async () => {
  const f = await fixture(false);
  const home = join(f.directory, "home");
  const shared = join(f.directory, "shared");
  const alias = join(f.directory, "shared-alias");
  await mkdir(shared);
  await symlink(shared, alias);
  await mkdir(join(home, ".config/shared-agent-context"), { recursive: true });
  await writeFile(join(home, ".config/shared-agent-context/config.json"), JSON.stringify({ storage_path: alias }));
  const env = {
    HOME: home,
    MISE_DATA_DIR: process.env.MISE_DATA_DIR ?? join(process.env.HOME!, ".local/share/mise"),
    MISE_CONFIG_DIR: process.env.MISE_CONFIG_DIR ?? join(process.env.HOME!, ".config/mise"),
  };
  const routes = ["schema = 2"];
  for (const kind of ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"]) {
    const adapter = kind === "tickets" ? "local-markdown" : ["alignment", "initiatives"].includes(kind) ? "markdown" : "files";
    routes.push(`[records.${kind}]`, `adapter = "${adapter}"`, `store = "${kind === "workflows" ? "shared" : "repository"}"`);
  }
  await writeFile(join(f.repository, ".context-routes.toml"), routes.join("\n"));
  const resolved = await run(contextCli, ["resolve", "workflow", "--id", "TASK-1", "--json"], env, f.repository);
  expect(resolved.stderr).toBe("");
  expect(resolved.code).toBe(0);
  const workflow = JSON.parse(resolved.stdout);
  expect(workflow.store).toBe("shared");
  expect(workflow.root.startsWith(alias + "/")).toBe(true);
  const receipt = {
    ...f.receipt, schema: undefined, schemaVersion: "worktree-receipt/v4", receipt_id: "start-0001",
    phase: "start", event: "phase-start", status: "started", parent_receipt: null, pane_id: null,
    workflow: { store: workflow.store, root: workflow.root, ref: workflow.ref },
  };
  const input = join(f.directory, "aliased-receipt.json");
  await writeFile(input, JSON.stringify(receipt));
  const result = await publishPhase(receipt, input, f.repository, env, true);
  expect(result.stderr).toBe("");
  expect(result.code).toBe(0);
  const events = join(workflow.path, "events");
  const event = join(events, "start-0001.yaml");
  const bytes = await readFile(event, "utf8");
  expect(Bun.YAML.parse(bytes)).toEqual(receipt);
  const duplicate = await publishPhase(receipt, input, f.repository, env, true);
  expect(duplicate.code).not.toBe(0);
  expect(await readFile(event, "utf8")).toBe(bytes);

  const outside = join(f.directory, "outside");
  await mkdir(outside);
  await rename(events, join(workflow.path, "retained-events"));
  await symlink(outside, events);
  await writeFile(input, JSON.stringify({ ...receipt, receipt_id: "start-0002" }));
  const escaped = await publishPhase({ ...receipt, receipt_id: "start-0002" }, input, f.repository, env, true);
  expect(escaped.code).not.toBe(0);
  expect(await Bun.file(join(outside, "start-0002.yaml")).exists()).toBe(false);
}, 120_000);

test("v2 child delivery and parent checkpoints use separate immutable result boundaries", async () => {
  const f = await fixture(false);
  const context = await f.context("worktree-receipt/v2", "v2-result");
  const input = join(f.directory, "v2.json");
  const isolatedConfig = join(f.directory, "wt.toml");
  await writeFile(isolatedConfig, "");
  const created = await run("wt", ["--config", isolatedConfig, "-C", f.repository, "switch", "--create", "feature/TASK-1", "--base", "main", "--no-cd", "--no-hooks"]);
  expect(created.code).toBe(0);
  const listed = await run("wt", ["--config", isolatedConfig, "-C", f.repository, "list", "--format=json"]);
  const inventory = JSON.parse(listed.stdout);
  const row = (Array.isArray(inventory) ? inventory : inventory.items).find((item: { branch: string }) => item.branch === "feature/TASK-1");
  const source = row.worktree?.path ?? row.path;
  const child: Record<string, unknown> = { ...f.receipt, schema: "worktree-receipt/v2", worktree: source, workspace_path: source, source_branch: "feature/TASK-1" };
  const start = { ...child, receipt_id: "start-0001", parent_receipt: null, phase: "start", event: "phase-start", status: "started", pane_id: null };
  await mkdir(join(f.workflow.path, "events"), { recursive: true });
  await writeFile(join(f.workflow.path, "events/start-0001.yaml"), Bun.YAML.stringify(start));
  await writeFile(input, JSON.stringify({ ...child, worktree: f.repository, workspace_path: f.repository }));
  const dirtying = await publishPhase({ ...child, worktree: f.repository, workspace_path: f.repository }, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file });
  expect(dirtying.code).not.toBe(0);
  await writeFile(input, JSON.stringify({ ...child, source_branch: "feature/OTHER" }));
  const wrongBranch = await publishPhase({ ...child, source_branch: "feature/OTHER" }, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file });
  expect(wrongBranch.code).not.toBe(0);
  await writeFile(input, JSON.stringify(child));
  const orphan = await publishPhase({ ...child, parent_receipt: "absent" }, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file });
  expect(orphan.code).not.toBe(0);
  expect(await Bun.file(context.target).exists()).toBe(false);
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
  await writeFile(input, JSON.stringify(child));
  const result = await publishPhase(child, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file });
  expect(result.code).toBe(0);
  expect((await run("git", ["-C", source, "status", "--porcelain=v1"])).stdout).toBe("");
  const delivered = await readFile(context.target, "utf8");
  const parent = { ...child, receipt_id: "parent-complete-0003", event: "phase-complete", parent_receipt: child.receipt_id, pane_id: null };
  const alternate = await run("git", ["-C", f.repository, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "commit-tree", String(child.source_tree), "-p", String(child.source_commit), "-m", "Alternate source"]);
  expect(alternate.code).toBe(0);
  for (const invalid of [
    { ...parent, source_commit: alternate.stdout.trim() },
    { ...parent, created_at: new Date(Date.parse(String(child.created_at)) - 1_000).toISOString() },
    { ...parent, parent_receipt: start.receipt_id },
  ]) {
    await writeFile(input, JSON.stringify(invalid));
    expect((await publishPhase(invalid, input, f.repository, {}, true)).code).not.toBe(0);
    expect(await Bun.file(join(f.workflow.path, "events/parent-complete-0003.yaml")).exists()).toBe(false);
    expect(await readFile(context.target, "utf8")).toBe(delivered);
  }
  await writeFile(input, JSON.stringify(parent));
  const completed = await publishPhase(parent, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file }, true);
  expect(completed.code).toBe(0);
  expect(Bun.YAML.parse(await readFile(join(f.workflow.path, "events/parent-complete-0003.yaml"), "utf8"))).toEqual(parent);
  expect(await readFile(context.target, "utf8")).toBe(delivered);
  const duplicate = await publishPhase(parent, input, f.repository, {}, true);
  expect(duplicate.code).not.toBe(0);
  await writeFile(input, JSON.stringify({ ...parent, receipt_id: "missing-parent", parent_receipt: "absent" }));
  const missing = await publishPhase({ ...parent, receipt_id: "missing-parent", parent_receipt: "absent" }, input, f.repository, {}, true);
  expect(missing.code).not.toBe(0);
}, 120_000);

test.each(["mismatch", "relative", "subdirectory"])("writer and inspector reject %s source paths without changing prior events", async (invalid) => {
  const f = await fixture();
  const context = await f.context("worktree-receipt/v1", "invalid-source");
  const events = join(f.workflow.path, "events");
  await mkdir(events, { recursive: true });
  const start = { ...f.receipt, receipt_id: "start-0001", event: "phase-start", phase: "start", status: "started", parent_receipt: null };
  const prior = Bun.YAML.stringify(start);
  const startPath = join(events, "start-0001.yaml");
  await writeFile(startPath, prior);
  const nested = join(f.repository, "nested");
  await mkdir(nested);
  const receipt = { ...f.receipt, ...(invalid === "mismatch" ? { workspace_path: nested } : invalid === "relative" ? { worktree: ".", workspace_path: "." } : { worktree: nested, workspace_path: nested }) };
  const input = join(f.directory, "invalid.json");
  await writeFile(input, JSON.stringify(receipt));
  const rejected = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(rejected.code).not.toBe(0);
  expect(rejected.stderr).toContain(invalid === "subdirectory" ? "worktree root" : "same absolute worktree");
  expect(await Bun.file(join(events, "implementation-0002.yaml")).exists()).toBe(false);
  expect(await Bun.file(context.target).exists()).toBe(false);
  expect(await readFile(startPath, "utf8")).toBe(prior);
  const invalidPath = join(events, "implementation-0002.yaml");
  const invalidBytes = Bun.YAML.stringify(receipt);
  await writeFile(invalidPath, invalidBytes);
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  const workflow = JSON.parse(inspected.stdout).workflow;
  expect(workflow.inspection.historyValid).toBe(false);
  expect(workflow.events.find((event: { ref: string }) => event.ref.endsWith("implementation-0002.yaml")).error).toContain(invalid === "subdirectory" ? "worktree root" : "same absolute worktree");
  expect(await readFile(invalidPath, "utf8")).toBe(invalidBytes);
  expect(await readFile(startPath, "utf8")).toBe(prior);
}, 120_000);

test("a published valid receipt passes actual CLI inspection", async () => {
  const f = await fixture();
  const events = join(f.workflow.path, "events");
  await mkdir(events, { recursive: true });
  await writeFile(join(events, "start-0001.yaml"), Bun.YAML.stringify({ ...f.receipt, receipt_id: "start-0001", event: "phase-start", phase: "start", status: "started", parent_receipt: null }));
  const input = join(f.directory, "valid.json");
  await writeFile(input, JSON.stringify(f.receipt));
  const published = await run(writer, ["--repository", f.repository, "--input", input]);
  expect(published.code).toBe(0);
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  const workflow = JSON.parse(inspected.stdout).workflow;
  expect(workflow.inspection.historyValid).toBe(true);
  expect(workflow.receipts.find((receipt: { id: string }) => receipt.id === "implementation-0002")).toMatchObject({ workspacePath: f.repository, sourceCommit: f.receipt.source_commit });
}, 120_000);

test("generated v2 publication continues inspected retained source-root history and rejects foreign workflow identity", async () => {
  const f = await fixture(false);
  const source = join(f.directory, "source");
  execFileSync("git", ["-C", f.repository, "worktree", "add", "--quiet", "-b", "feature/TASK-1", source]);
  const child = { ...f.receipt, schema: "worktree-receipt/v2", worktree: source, workspace_path: source, source_branch: "feature/TASK-1" };
  const parent = {
    ...child, receipt_id: "start-0001", parent_receipt: null,
    phase: "start", event: "phase-start", status: "started",
    workflow: { store: "repository", root: source, ref: f.workflow.ref },
  };
  const parentPath = join(f.workflow.path, "events/start-0001.yaml");
  await mkdir(dirname(parentPath), { recursive: true });
  const retained = Bun.YAML.stringify(parent);
  await writeFile(parentPath, retained);
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  expect(JSON.parse(inspected.stdout).workflow.inspection.historyValid).toBe(true);
  const context = await f.context("worktree-receipt/v2", "retained-root");
  const input = join(f.directory, "retained-root.json");
  const event = join(f.workflow.path, "events/implementation-0002.yaml");
  const foreign = join(f.directory, "foreign");
  execFileSync("git", ["init", "--quiet", foreign]);
  // A matching origin cannot establish linked-checkout identity.
  execFileSync("git", ["-C", foreign, "remote", "add", "origin", execFileSync("git", ["-C", f.repository, "remote", "get-url", "origin"], { encoding: "utf8" }).trim()]);
  for (const invalid of [
    { ...parent, repository: foreign, workflow: { ...parent.workflow, root: foreign } },
    { ...parent, workflow: { ...parent.workflow, root: f.directory } },
    { ...parent, workflow: { ...parent.workflow, store: "shared" } },
    { ...parent, workflow: { ...parent.workflow, ref: "workflows/OTHER" } },
  ]) {
    const bytes = Bun.YAML.stringify(invalid);
    await writeFile(parentPath, bytes);
    const rejected = await publishPhase(child, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file });
    expect(rejected.code).toBe(1);
    expect(await Bun.file(event).exists()).toBe(false);
    expect(await Bun.file(context.target).exists()).toBe(false);
    expect(await readFile(parentPath, "utf8")).toBe(bytes);
  }
  await writeFile(parentPath, retained);
  const published = await publishPhase(child, input, f.repository, { RESULT_DELIVERY_CONTEXT: context.file });
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const receipt = Bun.YAML.parse(await readFile(event, "utf8")) as Record<string, unknown>;
  expect(receipt.workflow).toEqual({ store: "repository", root: f.repository, ref: f.workflow.ref });
  expect(receipt.worktree).toBe(source);
  expect(JSON.parse(await readFile(context.target, "utf8")).result).toEqual(receipt);
  expect(await readFile(parentPath, "utf8")).toBe(retained);
}, 120_000);

test.each(["blocked", "failed"])("phase writer delivers a %s review without inventing a verdict", async (status) => {
  const f = await fixture();
  const context = await f.context("worktree-receipt/v1", "review-" + status);
  const receipt = { ...f.receipt, phase: "review", status, receipt_id: "review-" + status };
  await writeFile(join(f.workflow.path, "events/start-0001.yaml"), Bun.YAML.stringify({ ...receipt, receipt_id: "start-0001", event: "phase-start", status: "started", parent_receipt: null }));
  const input = join(f.directory, "receipt.json");
  await writeFile(input, JSON.stringify(receipt));
  const published = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(published.code).toBe(0);
  const received = await run(delivery, ["read", "--context", context.file]);
  expect(received.code).toBe(0);
  const result = JSON.parse(received.stdout);
  expect(result.status).toBe(status);
  expect(Object.hasOwn(result, "verdict")).toBe(false);
  const event = Bun.YAML.parse(await readFile(join(f.workflow.path, "events", receipt.receipt_id + ".yaml"), "utf8"));
  expect(event).toMatchObject({ status });
  expect(event).not.toHaveProperty("verdict");
}, 120_000);

test.each([
  { name: "completed review without a verdict", status: "completed", verdict: undefined },
  { name: "blocked review with an invalid verdict", status: "blocked", verdict: "PARTIAL" },
])("phase writer rejects $name before publication", async ({ status, verdict }) => {
  const f = await fixture();
  const context = await f.context("worktree-receipt/v1", "invalid-review");
  const input = join(f.directory, "receipt.json");
  await writeFile(input, JSON.stringify({ ...f.receipt, phase: "review", status, verdict, receipt_id: "invalid-review" }));
  const rejected = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(rejected.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/invalid-review.yaml")).exists()).toBe(false);
  expect(await Bun.file(context.target).exists()).toBe(false);
}, 120_000);

test("phase writer records the current time when the result omits created_at", async () => {
  const f = await fixture();
  const { created_at: _omitted, ...receipt } = f.receipt;
  const input = join(f.directory, "receipt.json");
  await writeFile(input, JSON.stringify(receipt));
  const before = Date.now();
  const published = await run(writer, ["--repository", f.repository, "--input", input]);
  const after = Date.now();
  expect(published.code).toBe(0);
  const event = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8")) as Record<string, unknown>;
  const recorded = Date.parse(String(event.created_at));
  expect(recorded).toBeGreaterThanOrEqual(before);
  expect(recorded).toBeLessThanOrEqual(after);
}, 120_000);

test.each([
  { name: "a start phase", change: { phase: "start" }, message: "supported worker phase" },
  { name: "an unassigned finish phase", change: { phase: "finish" }, message: "assigned worker run" },
  { name: "a created_at one hour ahead", change: { created_at: new Date(Date.now() + 3_600_000).toISOString() }, message: "created_at" },
  { name: "a created_at one hour behind", change: { created_at: new Date(Date.now() - 3_600_000).toISOString() }, message: "created_at" },
  { name: "a created_at that is not a timestamp", change: { created_at: "today" }, message: "created_at" },
])("phase writer rejects $name before publication", async ({ change, message }) => {
  const f = await fixture();
  const input = join(f.directory, "receipt.json");
  await writeFile(input, JSON.stringify({ ...f.receipt, ...change }));
  const rejected = await run(writer, ["--repository", f.repository, "--input", input]);
  expect(rejected.code).not.toBe(0);
  expect(rejected.stderr).toContain(message);
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
}, 120_000);

test("phase writer rejects a changed source or target schema before creating an event", async () => {
  const f = await fixture();
  const context = await f.context("tracker-result/v1", "wrong-owner");
  const input = join(f.directory, "receipt.json");
  await writeFile(input, JSON.stringify(f.receipt));
  const wrongOwner = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(wrongOwner.code).not.toBe(0);
  await writeFile(input, JSON.stringify({ ...f.receipt, source_commit: "0".repeat(40) }));
  const changedSource = await run(writer, ["--repository", f.repository, "--input", input]);
  expect(changedSource.code).not.toBe(0);
  expect(changedSource.stderr).toContain("source commit or tree");
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
}, 120_000);

test("phase writer rejects another repository even when its source commit and tree match", async () => {
  const f = await fixture();
  const foreign = join(f.directory, "foreign");
  execFileSync("git", ["clone", "--quiet", "--local", f.repository, foreign]);
  const input = join(f.directory, "foreign-receipt.json");
  await writeFile(input, JSON.stringify({ ...f.receipt, worktree: foreign, workspace_path: foreign }));
  const rejected = await run(writer, ["--repository", f.repository, "--input", input]);
  expect(rejected.code).not.toBe(0);
  expect(rejected.stderr).toContain("same Git repository");
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
}, 120_000);

test("a failure after event publication preserves prepared recovery data without claiming success", async () => {
  const f = await fixture();
  const input = join(f.directory, "receipt.json");
  const preload = join(f.directory, "post-publication-fault.ts");
  await writeFile(input, JSON.stringify(f.receipt));
  await writeFile(preload, `import { mock } from "bun:test";
import * as filesystem from "node:fs/promises";
const realLink = filesystem.link;
mock.module("node:fs/promises", () => ({
  ...filesystem,
  link: async (source, destination) => {
    await realLink(source, destination);
    if (String(destination).endsWith("implementation-0002.yaml")) throw new Error("Injected failure after publication");
  }
}));`);
  const result = await run(process.execPath, ["--install=fallback", "--preload", preload, writer, "--repository", f.repository, "--input", input]);
  expect(result.code).not.toBe(0);
  expect(result.stderr).toContain("publication is unconfirmed");
  expect(JSON.parse(result.stdout)).toEqual(f.receipt);
  const event = await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8");
  expect(Bun.YAML.parse(event)).toEqual(f.receipt);
}, 120_000);

test("intermediate ticket checks do not consume a phase handoff", async () => {
  const f = await fixture();
  const context = await f.context("worktree-receipt/v1", "reserved-final-result");
  const flags = ["check", "--repository", f.repository, "--initiative", "check"];
  const intermediate = await run(records, flags, { RESULT_DELIVERY_CONTEXT: context.file });
  expect(intermediate.code).toBe(0);
  expect(JSON.parse(intermediate.stdout).schemaVersion).toBe("tracker-result/v2");
  expect(await Bun.file(context.target).exists()).toBe(false);
  const wrongBinding = await run(records, [...flags, "--deliver"], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(wrongBinding.code).not.toBe(0);
  expect(await Bun.file(context.target).exists()).toBe(false);
}, 120_000);

async function generatedFixture(version: 2 | 3 | 4 = 4) {
  const f = await fixture(false);
  const config = join(f.directory, "wt.toml");
  await writeFile(config, "");
  const created = await run("wt", ["--config", config, "-C", f.repository, "switch", "--create", "feature/TASK-1", "--base", "main", "--no-cd", "--no-hooks"]);
  if (created.code !== 0) throw new Error(created.stderr);
  const listed = await run("wt", ["--config", config, "-C", f.repository, "list", "--format=json"]);
  const rows = JSON.parse(listed.stdout);
  const row = (Array.isArray(rows) ? rows : rows.items).find((item: { branch: string }) => item.branch === "feature/TASK-1");
  const source: string = row.worktree?.path ?? row.path;
  const input = join(f.directory, "generated.json");
  const { schema: _retained, ...identity } = f.receipt;
  const start = { ...identity, ...(version >= 3 ? { schemaVersion: `worktree-receipt/v${version}` } : { schema: "worktree-receipt/v2" }), receipt_id: "start-0001", event: "phase-start", phase: "start", status: "started", parent_receipt: null, worktree: source, workspace_path: source, source_branch: "feature/TASK-1", pane_id: null };
  if (version < 4) {
    await mkdir(join(f.workflow.path, "events"), { recursive: true });
    await writeFile(join(f.workflow.path, "events/start-0001.yaml"), Bun.YAML.stringify(start));
  } else {
    const published = await publishPhase(start, input, f.repository, {}, true);
    if (published.code !== 0) throw new Error(published.stderr);
  }
  const delivery = await f.context(`worktree-receipt/v${version}`, "generated-result");
  const phase = {
    ...(version >= 3 ? { schemaVersion: "worktree-phase-context/v2" } : { schema: "worktree-phase-context/v1" }), receipt_schema: `worktree-receipt/v${version}`, receipt_id: "implementation-0002",
    workflow_id: "TASK-1", ticket: f.receipt.ticket as { backend: string; id: string; ref: string }, parent_receipt: "start-0001", event: "phase-result", phase: "implementation", attempt: 1,
    source: { worktree: source, branch: "feature/TASK-1", base_branch: "main" },
    session: { muxer: "tmux", agent: "omp", pane_id: "child-pane", session_id: "child-session", run_id: "integration-run", operation_id: "generated-result" },
  };
  const outcome = { status: "completed", inputs: [{ kind: "receipt", ref: "start-0001" }], outputs: [{ kind: "receipt", ref: "implementation-0002" }] };
  async function publish(context: Record<string, unknown> = phase, result: Record<string, unknown> = outcome, parent = false) {
    await writeFile(input + ".phase.json", JSON.stringify(context));
    await writeFile(input, JSON.stringify(result));
    return run(writer, [...(parent ? ["--parent-event"] : []), "--repository", f.repository, "--phase-context", input + ".phase.json", "--input", input], { RESULT_DELIVERY_CONTEXT: delivery.file }, f.directory);
  }
  return { ...f, source, phase, outcome, publish, delivery };
}

test("generated publication rejects absent or inconsistent authorization before event and delivery writes", async () => {
  const f = await generatedFixture();
  const { session: _session, ...missingSession } = f.phase;
  const cases = [
    missingSession,
    { ...f.phase, ticket: { ...f.phase.ticket, id: "OTHER" } },
    { ...f.phase, ticket: { ...f.phase.ticket, ref: "tracker/tickets/OTHER.md" } },
    { ...f.phase, receipt_schema: "worktree-receipt/v1" },
    { ...f.phase, attempt: 2 },
    { ...f.phase, parent_receipt: null },
    { ...f.phase, session: { ...f.phase.session, operation_id: "another-operation" } },
    { ...f.phase, source: { ...f.phase.source, worktree: f.repository } },
    { ...f.phase, goal_run_id: "unpaired-goal" },
  ];
  const prior = await readFile(join(f.workflow.path, "events/start-0001.yaml"), "utf8");
  for (const phase of cases) {
    expect((await f.publish(phase)).code).not.toBe(0);
    expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
    expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  }
  const override = await f.publish(f.phase, { ...f.outcome, source_commit: f.receipt.source_commit });
  expect(override.code).not.toBe(0);
  expect(override.stderr).toContain("Outcome must not supply receipt identity");
  expect(await readFile(join(f.workflow.path, "events/start-0001.yaml"), "utf8")).toBe(prior);
}, 120_000);

test("generation observes implementation Git state from another cwd and preserves parent finish source", async () => {
  const f = await generatedFixture();
  execFileSync("git", ["-C", f.source, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "--allow-empty", "-m", "test: changed implementation"]);
  const observed = execFileSync("git", ["-C", f.source, "rev-parse", "HEAD", "HEAD^{tree}"], { encoding: "utf8" }).trim().split("\n");
  const published = await f.publish();
  expect(published.code).toBe(0);
  const child = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8")) as Record<string, unknown>;
  expect(child).toMatchObject({ worktree: f.source, workspace_path: f.source, source_branch: "feature/TASK-1", source_commit: observed[0], source_tree: observed[1], session_id: "child-session" });
  const delivered = await readFile(f.delivery.target, "utf8");
  const finish = { ...f.phase, receipt_id: "finish-checkpoint", phase: "finish", event: "phase-start", parent_receipt: child.receipt_id, source: { ...f.phase.source, commit: observed[0], tree: observed[1] }, session: { muxer: "tmux", agent: "omp", session_id: "parent-session", pane_id: null } };
  expect((await f.publish(finish, { ...f.outcome, status: "started" }, true)).code).toBe(0);
  const parent = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/finish-checkpoint.yaml"), "utf8"));
  expect(parent).toMatchObject({ repository: f.repository, worktree: f.source, workspace_path: f.source, source_commit: observed[0], session_id: "parent-session" });
  expect(await readFile(f.delivery.target, "utf8")).toBe(delivered);
}, 120_000);

test("goal phases reserve distinct dispatches without changing the run or child reservation", async () => {
  const f = await generatedFixture();
  const goal = { goal_run_id: "goal-run", goal_dispatch_ref: "workflows/goal-check/events/start.yaml" };
  const implemented = await f.publish({ ...f.phase, ...goal });
  expect(implemented.code).toBe(0);
  const source = { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree };
  const completion = { ...f.phase, ...goal, receipt_id: "start-complete", event: "phase-complete", phase: "start", parent_receipt: "implementation-0002", source };
  const invalidCompletion = await f.publish({ ...completion, goal_dispatch_ref: "workflows/goal-check/events/other.yaml" }, f.outcome, true);
  expect(invalidCompletion.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/start-complete.yaml")).exists()).toBe(false);
  expect((await f.publish(completion, f.outcome, true)).code).toBe(0);
  const prior = await readFile(join(f.workflow.path, "events/start-complete.yaml"));
  const next = { ...completion, receipt_id: "review-start", event: "phase-start", phase: "review", parent_receipt: "start-complete", goal_dispatch_ref: "workflows/goal-check/events/review.yaml" };
  const invalidRun = await f.publish({ ...next, goal_run_id: "another-run" }, { ...f.outcome, status: "started" }, true);
  expect(invalidRun.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/review-start.yaml")).exists()).toBe(false);
  const started = await f.publish(next, { ...f.outcome, status: "started" }, true);
  expect(started.code).toBe(0);
  const reviewStart = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/review-start.yaml"), "utf8"));
  expect(reviewStart).toMatchObject({ goal_run_id: goal.goal_run_id, goal_dispatch_ref: next.goal_dispatch_ref, parent_receipt: "start-complete" });
  const child = { ...next, receipt_id: "review-result", event: "phase-result", parent_receipt: "review-start" };
  const invalidChild = await f.publish({ ...child, goal_dispatch_ref: goal.goal_dispatch_ref }, { ...f.outcome, status: "blocked" });
  expect(invalidChild.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/review-result.yaml")).exists()).toBe(false);
  const transport = await f.context("worktree-receipt/v4", "goal-review");
  const input = join(f.directory, "goal-review.json");
  await writeFile(input + ".phase.json", JSON.stringify({ ...child, session: { ...f.phase.session, operation_id: "goal-review" } }));
  await writeFile(input, JSON.stringify({ ...f.outcome, status: "blocked" }));
  const published = await run(writer, ["--repository", f.repository, "--phase-context", input + ".phase.json", "--input", input], { RESULT_DELIVERY_CONTEXT: transport.file });
  expect(published.code).toBe(0);
  const result = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/review-result.yaml"), "utf8"));
  expect(result).toMatchObject({ goal_run_id: goal.goal_run_id, goal_dispatch_ref: next.goal_dispatch_ref, parent_receipt: "review-start", status: "blocked" });
  expect(JSON.parse(await readFile(transport.target, "utf8")).result).toEqual(result);
  expect(await readFile(join(f.workflow.path, "events/start-complete.yaml"))).toEqual(prior);
}, 120_000);

test("review publication rejects changed commit and dirty source instead of re-pinning review identity", async () => {
  const f = await generatedFixture();
  expect((await f.publish()).code).toBe(0);
  const start = { ...f.receipt, created_at: undefined, schema: undefined, schemaVersion: "worktree-receipt/v4", worktree: f.source, workspace_path: f.source, source_branch: "feature/TASK-1", receipt_id: "review-start", parent_receipt: "implementation-0002", phase: "review", event: "phase-start", status: "started", pane_id: null };
  const started = await publishPhase(start, join(f.directory, "review-start.json"), f.repository, {}, true);
  expect(started.code).toBe(0);
  const review = { ...f.phase, receipt_id: "review-result", phase: "review", parent_receipt: "review-start", source: { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree } };
  const outcome = { ...f.outcome, status: "blocked" };
  await writeFile(join(f.source, "uncommitted"), "changed review input");
  const dirty = await f.publish(review, outcome);
  expect(dirty.code).not.toBe(0);
  expect(dirty.stderr).toContain("uncommitted changes");
  await rm(join(f.source, "uncommitted"));
  execFileSync("git", ["-C", f.source, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "--allow-empty", "-m", "test: stale review"]);
  const changed = await f.publish(review, outcome);
  expect(changed.code).not.toBe(0);
  expect(changed.stderr).toContain("differs from phase expectations");
  expect(await Bun.file(join(f.workflow.path, "events/review-result.yaml")).exists()).toBe(false);
}, 120_000);

test("generated v1 identity requires a retained phase-start and its assigned live handoff", async () => {
  const f = await fixture(false);
  const input = join(f.directory, "retained-v1.json");
  const start = { ...f.receipt, receipt_id: "start-0001", event: "phase-start", phase: "start", status: "started", parent_receipt: null };
  const initial = await publishPhase(start, input, f.repository, {}, true);
  expect(initial.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/start-0001.yaml")).exists()).toBe(false);
  await mkdir(join(f.workflow.path, "events"), { recursive: true });
  const retained = Bun.YAML.stringify(start);
  await writeFile(join(f.workflow.path, "events/start-0001.yaml"), retained);
  const delivery = await f.context("worktree-receipt/v1", "retained-result");
  const mismatched = await publishPhase({ ...f.receipt, receipt_id: "fix-mismatched", phase: "fix" }, input, f.repository, { RESULT_DELIVERY_CONTEXT: delivery.file });
  expect(mismatched.code).not.toBe(0);
  expect(mismatched.stderr).toContain("matching parent phase");
  expect(await Bun.file(join(f.workflow.path, "events/fix-mismatched.yaml")).exists()).toBe(false);
  expect(await Bun.file(delivery.target).exists()).toBe(false);
  const result = await publishPhase(f.receipt, input, f.repository, { RESULT_DELIVERY_CONTEXT: delivery.file });
  expect(result.code).toBe(0);
  expect(Bun.YAML.parse(await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8"))).toEqual(f.receipt);
  expect(await readFile(join(f.workflow.path, "events/start-0001.yaml"), "utf8")).toBe(retained);
  const fixStart = { ...start, receipt_id: "fix-start", phase: "fix", parent_receipt: "implementation-0002" };
  const fixRetained = Bun.YAML.stringify(fixStart);
  await writeFile(join(f.workflow.path, "events/fix-start.yaml"), fixRetained);
  const fixDelivery = await f.context("worktree-receipt/v1", "retained-fix");
  const fix = { ...f.receipt, receipt_id: "fix-result", phase: "fix", parent_receipt: "fix-start" };
  const matching = await publishPhase(fix, input, f.repository, { RESULT_DELIVERY_CONTEXT: fixDelivery.file });
  expect(matching.code).toBe(0);
  expect(Bun.YAML.parse(await readFile(join(f.workflow.path, "events/fix-result.yaml"), "utf8"))).toEqual(fix);
  expect(await Bun.file(fixDelivery.target).exists()).toBe(true);
  expect(await readFile(join(f.workflow.path, "events/fix-start.yaml"), "utf8")).toBe(fixRetained);
  expect(await readFile(join(f.workflow.path, "events/start-0001.yaml"), "utf8")).toBe(retained);
}, 120_000);

test("outcome-only publication cannot proceed without phase context", async () => {
  const f = await generatedFixture();
  const input = join(f.directory, "outcome-only.json");
  await writeFile(input, JSON.stringify(f.outcome));
  const rejected = await run(writer, ["--repository", f.repository, "--input", input], { RESULT_DELIVERY_CONTEXT: f.delivery.file });
  expect(rejected.code).not.toBe(0);
  expect(rejected.stderr).toContain("requires --phase-context");
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
}, 120_000);

test("full v1 repairs require a retained checksum-bound operator approval", async () => {
  const f = await fixture();
  const input = join(f.directory, "repair.json");
  const receipt: Record<string, unknown> = { ...f.receipt, session_id: "repair-session" };
  const bytes = JSON.stringify(receipt);
  await writeFile(input, bytes);
  const approvalPath = join(f.workflow.path, "events/repair-approval.yaml");
  const approval = { ...f.receipt, receipt_id: "repair-approval", event: "operator-approval", status: "approved", envelope_repair: { receipt_id: receipt.receipt_id, sha256: createHash("sha256").update(bytes).digest("hex") } };
  await writeFile(approvalPath, Bun.YAML.stringify({ ...approval, status: "blocked" }));
  const flags = ["--repository", f.repository, "--repair-authorization", "repair-approval", "--input", input];
  expect((await run(writer, flags)).code).not.toBe(0);
  await writeFile(approvalPath, Bun.YAML.stringify(approval));
  await writeFile(input, JSON.stringify({ ...receipt, status: "blocked" }));
  expect((await run(writer, flags)).code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
  await writeFile(input, bytes);
  const result = await run(writer, flags);
  expect(result.stderr).toBe("");
  expect(result.code).toBe(0);
  expect(Bun.YAML.parse(await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8"))).toEqual(receipt);
}, 120_000);

test.each([
  { phase: "start", status: "failed", dirty: true, version: 4 },
  { phase: "implementation", status: "blocked", dirty: false, version: 4 },
  { phase: "fix", status: "failed", dirty: false, version: 4 },
  { phase: "fix", status: "blocked", dirty: true, version: 4 },
  { phase: "start", status: "failed", dirty: true, version: 2 },
  { phase: "implementation", status: "blocked", dirty: false, version: 2 },
])("generation observes implementation Git state for v$version $status $phase closure with partial source", async ({ phase, status, dirty, version }) => {
  const f = await generatedFixture(version as 2 | 4);
  let parentId = "start-0001";
  if (phase === "fix") {
    expect((await f.publish()).code).toBe(0);
    parentId = "fix-start";
    const start = { ...f.phase, receipt_id: parentId, parent_receipt: "implementation-0002", phase: "fix", event: "phase-start" };
    expect((await f.publish(start, { ...f.outcome, status: "started" }, true)).code).toBe(0);
  }
  const prior = await readFile(join(f.workflow.path, "events", parentId + ".yaml"), "utf8");
  await writeFile(join(f.source, "partial-source"), "retained committed work\n");
  execFileSync("git", ["-C", f.source, "add", "partial-source"]);
  execFileSync("git", ["-C", f.source, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "-m", "test: partial implementation"]);
  if (dirty) await writeFile(join(f.source, "partial-source"), "retained dirty work\n");
  const observed = execFileSync("git", ["-C", f.source, "rev-parse", "HEAD", "HEAD^{tree}"], { encoding: "utf8" }).trim().split("\n");
  const closure = { ...f.phase, receipt_id: "partial-complete", parent_receipt: parentId, phase, event: "phase-complete", source: { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree } };
  const outcome = { status, result_missing: true, failure_reason: "Child exited without a result", inputs: [{ kind: "receipt", ref: parentId }], outputs: [{ kind: "receipt", ref: "partial-complete" }] };
  const success = await f.publish(closure, { ...outcome, status: "completed" }, true);
  expect(success.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/partial-complete.yaml")).exists()).toBe(false);
  const wrongBranch = await f.publish({ ...closure, source: { ...closure.source, branch: "feature/OTHER" } }, outcome, true);
  expect(wrongBranch.code).not.toBe(0);
  const published = await f.publish(closure, outcome, true);
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const result = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/partial-complete.yaml"), "utf8"));
  expect(result).toMatchObject({ phase, status, result_missing: true, source_commit: observed[0], source_tree: observed[1], source_dirty: dirty, parent_receipt: parentId });
  expect(await readFile(join(f.source, "partial-source"), "utf8")).toBe(dirty ? "retained dirty work\n" : "retained committed work\n");
  expect(await readFile(join(f.workflow.path, "events", parentId + ".yaml"), "utf8")).toBe(prior);
}, 120_000);

test.each([
  { phase: "start", status: "blocked", version: 4 },
  { phase: "implementation", status: "failed", version: 4 },
  { phase: "fix", status: "blocked", version: 4 },
  { phase: "start", status: "blocked", version: 2 },
])("blocked child result retains dirty source and exact identity in v$version $phase closure", async ({ phase, status, version }) => {
  const f = await generatedFixture(version as 2 | 4);
  let parentId = "start-0001";
  const resultId = phase === "fix" ? "fix-result" : "implementation-0002";
  if (phase === "fix") {
    expect((await f.publish()).code).toBe(0);
    parentId = "fix-start";
    expect((await f.publish({ ...f.phase, receipt_id: parentId, parent_receipt: "implementation-0002", phase: "fix", event: "phase-start" }, { ...f.outcome, status: "started" }, true)).code).toBe(0);
  }
  await writeFile(join(f.source, "partial-source"), "unfinished implementation\n");
  const delivery = await f.context(`worktree-receipt/v${version}`, "blocked-result");
  const { schema: _legacy, ...identity } = f.receipt;
  const child = {
    ...identity, ...(version >= 3 ? { schemaVersion: `worktree-receipt/v${version}` } : { schema: "worktree-receipt/v2" }),
    created_at: undefined, receipt_id: resultId, event: "phase-result", phase: phase === "fix" ? "fix" : "implementation",
    parent_receipt: parentId, status, worktree: f.source, workspace_path: f.source, source_branch: "feature/TASK-1",
    inputs: [{ kind: "receipt", ref: parentId }], outputs: [{ kind: "receipt", ref: resultId }],
  };
  const publishedChild = await publishPhase(child, join(f.directory, "blocked-child.json"), f.repository, { RESULT_DELIVERY_CONTEXT: delivery.file });
  expect(publishedChild.code).toBe(0);
  const resultPath = join(f.workflow.path, "events", resultId + ".yaml");
  const originalResult = await readFile(resultPath, "utf8");
  const originalDelivery = await readFile(delivery.target, "utf8");
  const closure = { ...f.phase, receipt_id: "blocked-complete", parent_receipt: resultId, event: "phase-complete", phase, source: { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree } };
  const outcome = { status, inputs: [{ kind: "receipt", ref: resultId }], outputs: [{ kind: "receipt", ref: "blocked-complete" }] };
  expect((await f.publish(closure, { ...outcome, status: "completed" }, true)).code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/blocked-complete.yaml")).exists()).toBe(false);
  const closed = await f.publish(closure, outcome, true);
  expect(closed.code).toBe(0);
  const receipt = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/blocked-complete.yaml"), "utf8"));
  expect(receipt).toMatchObject({ status, parent_receipt: resultId, source_dirty: true, source_commit: f.receipt.source_commit, source_tree: f.receipt.source_tree });
  expect(receipt.result_missing).toBeUndefined();
  expect(await readFile(join(f.source, "partial-source"), "utf8")).toBe("unfinished implementation\n");
  expect(await readFile(resultPath, "utf8")).toBe(originalResult);
  expect(await readFile(delivery.target, "utf8")).toBe(originalDelivery);
}, 120_000);

test("blocked-result closure cannot accept changed HEAD or repin its child identity", async () => {
  const f = await generatedFixture();
  expect((await f.publish(f.phase, { ...f.outcome, status: "blocked" })).code).toBe(0);
  const childPath = join(f.workflow.path, "events/implementation-0002.yaml");
  const originalChild = await readFile(childPath, "utf8");
  await writeFile(join(f.source, "partial-source"), "new committed input\n");
  execFileSync("git", ["-C", f.source, "add", "partial-source"]);
  execFileSync("git", ["-C", f.source, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "-m", "test: changed source after blocked result"]);
  const [commit, tree] = execFileSync("git", ["-C", f.source, "rev-parse", "HEAD", "HEAD^{tree}"], { encoding: "utf8" }).trim().split("\n");
  const closure = { ...f.phase, receipt_id: "blocked-complete", parent_receipt: "implementation-0002", event: "phase-complete", phase: "start", source: { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree } };
  const outcome = { ...f.outcome, status: "blocked" };
  expect((await f.publish(closure, outcome, true)).code).not.toBe(0);
  expect((await f.publish({ ...closure, source: { ...closure.source, commit, tree } }, outcome, true)).code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/blocked-complete.yaml")).exists()).toBe(false);
  expect(await readFile(childPath, "utf8")).toBe(originalChild);
}, 120_000);

test("completed child result cannot use blocked closure to accept dirty source", async () => {
  const f = await generatedFixture();
  expect((await f.publish()).code).toBe(0);
  await writeFile(join(f.source, "partial-source"), "post-result mutation\n");
  const closure = { ...f.phase, receipt_id: "blocked-complete", parent_receipt: "implementation-0002", event: "phase-complete", phase: "start", source: { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree } };
  expect((await f.publish(closure, { ...f.outcome, status: "blocked" }, true)).code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/blocked-complete.yaml")).exists()).toBe(false);
  expect(await readFile(join(f.source, "partial-source"), "utf8")).toBe("post-result mutation\n");
}, 120_000);

test.each([2, 3, 4] as const)("owning start/result/inspection preserves v%i history and recovers without replay", async version => {
  const f = await generatedFixture(version);
  const startPath = join(f.workflow.path, "events/start-0001.yaml");
  const startBytes = await readFile(startPath);
  const before = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(before.code).toBe(0);
  expect(JSON.parse(before.stdout).decision).toMatchObject({ action: "start", mode: "takeover" });
  const published = await f.publish();
  expect(published.code).toBe(0);
  const resultPath = join(f.workflow.path, "events/implementation-0002.yaml");
  const resultBytes = await readFile(resultPath);
  const after = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(after.code).toBe(0);
  const inspected = JSON.parse(after.stdout);
  expect(inspected.workflow.inspection.historyValid).toBe(true);
  expect(inspected.decision).toMatchObject({ action: "start", mode: "reconcile" });
  const envelope = JSON.parse(await readFile(f.delivery.target, "utf8"));
  expect(envelope.result).toEqual(Bun.YAML.parse(resultBytes.toString()));
  expect(inspected.workflow.receipts.find((receipt: { id: string }) => receipt.id === "implementation-0002").fields).toEqual(envelope.result);
  const rejected = await f.publish(f.phase, { ...f.outcome, schemaVersion: "worktree-receipt/v99" });
  expect(rejected.code).not.toBe(0);
  expect(await readFile(startPath)).toEqual(startBytes);
  expect(await readFile(resultPath)).toEqual(resultBytes);
}, 120_000);

test("a current v4 child can reconcile a retained v2 start without relabeling either record", async () => {
  const f = await generatedFixture(2);
  const start = join(f.workflow.path, "events/start-0001.yaml");
  const original = await readFile(start);
  const { schema: _historical, ...fields } = f.phase as Record<string, unknown>;
  const context = await f.context("worktree-receipt/v4", "mixed-v3-result");
  const phase = { ...fields, schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", session: { ...f.phase.session, operation_id: "mixed-v3-result" } };
  const input = join(f.directory, "mixed-outcome.json");
  await writeFile(input + ".phase.json", JSON.stringify(phase));
  await writeFile(input, JSON.stringify(f.outcome));
  const published = await run(writer, ["--repository", f.repository, "--phase-context", input + ".phase.json", "--input", input], { RESULT_DELIVERY_CONTEXT: context.file });
  expect(published.code).toBe(0);
  const inspection = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(inspection.code).toBe(0);
  expect(JSON.parse(inspection.stdout).decision).toMatchObject({ mode: "reconcile", action: "start" });
  expect(await readFile(start)).toEqual(original);
}, 120_000);

test("v2 output requires retained authorization rather than a fresh start or unassigned child", async () => {
  const f = await generatedFixture(2);
  const startPath = join(f.workflow.path, "events/start-0001.yaml");
  const retained = await readFile(startPath);
  await rm(startPath);
  const start = Bun.YAML.parse(retained.toString());
  if (!start || typeof start !== "object" || Array.isArray(start)) throw new Error("Retained start must be a mapping");
  const input = join(f.directory, "fresh-v2.json");
  const fresh = await publishPhase({ ...start }, input, f.repository, {}, true);
  expect(fresh.code).not.toBe(0);
  expect(await Bun.file(startPath).exists()).toBe(false);
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  await writeFile(startPath, retained);
  const unassigned = await publishPhase({ ...start, ...f.outcome, receipt_id: "unassigned", phase: "implementation", event: "phase-result", parent_receipt: "start-0001" }, input, f.repository);
  expect(unassigned.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/unassigned.yaml")).exists()).toBe(false);
  const mismatch = await f.publish({ ...f.phase, phase: "fix" });
  expect(mismatch.code).not.toBe(0);
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  expect((await f.publish()).code).toBe(0);
  const resultPath = join(f.workflow.path, "events/implementation-0002.yaml");
  const resultBytes = await readFile(resultPath);
  const complete = { ...f.phase, receipt_id: "start-complete", phase: "start", event: "phase-complete", parent_receipt: "implementation-0002", source: { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree } };
  expect((await f.publish(complete, f.outcome, true)).code).toBe(0);
  const completionPath = join(f.workflow.path, "events/start-complete.yaml");
  const completionBytes = await readFile(completionPath);
  expect(Bun.YAML.parse(completionBytes.toString())).toMatchObject({ phase: "start", parent_receipt: "implementation-0002", status: "completed" });
  const inspection = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(inspection.code).toBe(0);
  expect(JSON.parse(inspection.stdout).workflow.inspection.historyValid).toBe(true);
  expect(JSON.parse(inspection.stdout).decision).toMatchObject({ action: "review" });
  const nextStart = { ...complete, receipt_id: "review-start", phase: "review", event: "phase-start", parent_receipt: "start-complete" };
  expect((await f.publish(nextStart, { ...f.outcome, status: "started" }, true)).code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/review-start.yaml")).exists()).toBe(false);
  expect(await readFile(startPath)).toEqual(retained);
  expect(await readFile(resultPath)).toEqual(resultBytes);
  expect(await readFile(completionPath)).toEqual(completionBytes);
}, 120_000);

test("a separate source candidate requires exact approval and a fresh frozen review", async () => {
  const f = await generatedFixture();
  expect((await f.publish()).code).toBe(0);
  const config = join(f.directory, "wt.toml");
  const created = await run("wt", ["--config", config, "-C", f.repository, "switch", "--create", "resolve/TASK-1", "--base", "feature/TASK-1", "--no-cd", "--no-hooks"]);
  if (created.code !== 0) throw new Error(created.stderr);
  const listed = JSON.parse((await run("wt", ["--config", config, "-C", f.repository, "list", "--format=json"])).stdout);
  const candidate = listed.items.find((item: { branch: string }) => item.branch === "resolve/TASK-1").worktree.path;
  await writeFile(join(candidate, "resolution.txt"), "resolved source\n");
  execFileSync("git", ["-C", candidate, "add", "resolution.txt"]);
  execFileSync("git", ["-C", candidate, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "-m", "fix: TASK-1 resolve"]);
  const [commit, tree] = execFileSync("git", ["-C", candidate, "rev-parse", "HEAD", "HEAD^{tree}"], { encoding: "utf8" }).trim().split("\n");
  const approval = {
    ...f.receipt, schema: undefined, schemaVersion: "worktree-receipt/v4", created_at: undefined,
    receipt_id: "candidate-approval", parent_receipt: "implementation-0002", event: "operator-approval", phase: "finish", status: "approved", attempt: 0,
    worktree: f.source, workspace_path: f.source, source_branch: "feature/TASK-1", pane_id: null,
    source_candidate: { worktree: candidate, branch: "resolve/TASK-1", base_branch: "main", commit, tree }
  };
  expect((await publishPhase(approval, join(f.directory, "approval.json"), f.repository, {}, true)).code).toBe(0);
  const approvalPath = join(f.workflow.path, "events/candidate-approval.yaml");
  const approvalBytes = await readFile(approvalPath);
  const review = {
    ...approval, receipt_id: "candidate-review", parent_receipt: "candidate-approval", event: "phase-start", phase: "review", status: "started", attempt: 1,
    worktree: candidate, workspace_path: candidate, source_branch: "resolve/TASK-1", source_commit: commit, source_tree: tree,
    source_candidate: undefined, source_transition: "candidate-approval"
  };
  for (const changed of [{ source_transition: undefined }, { source_transition: "wrong-approval" }, { phase: "finish" }, { source_tree: f.receipt.source_tree }]) {
    const result = await publishPhase({ ...review, ...changed }, join(f.directory, "review.json"), f.repository, {}, true);
    expect(result.code).not.toBe(0);
    expect(await Bun.file(join(f.workflow.path, "events/candidate-review.yaml")).exists()).toBe(false);
    expect(await readFile(approvalPath)).toEqual(approvalBytes);
  }
  const result = await publishPhase(review, join(f.directory, "review.json"), f.repository, {}, true);
  expect(result.code).toBe(0);
  const recorded = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/candidate-review.yaml"), "utf8"));
  expect(recorded).toMatchObject({ source_commit: commit, source_tree: tree, worktree: candidate, source_transition: "candidate-approval" });
  expect(recorded.verdict).toBeUndefined();
  expect(await readFile(approvalPath)).toEqual(approvalBytes);
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  expect(JSON.parse(inspected.stdout).workflow.inspection.historyValid).toBe(true);
}, 120_000);

test.each(["non-descendant", "changed-base", "missing-object", "invalid-commit"] as const)("actual inspector rejects approved source transition with %s evidence", async invalid => {
  const f = await fixture();
  const commit = invalid === "non-descendant"
    ? execFileSync("git", ["-C", f.repository, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "commit-tree", String(f.receipt.source_tree), "-m", "unrelated candidate"], { encoding: "utf8" }).trim()
    : invalid === "missing-object" ? "f".repeat(40)
      : invalid === "invalid-commit" ? "not-a-commit" : f.receipt.source_commit;
  const base = invalid === "changed-base" ? "another-base" : "main";
  const { schema: _legacy, ...identity } = f.receipt;
  const approval = {
    ...identity, schemaVersion: "worktree-receipt/v4", receipt_id: "candidate-approval", parent_receipt: "start-0001",
    event: "operator-approval", phase: "finish", status: "approved", attempt: 0,
    source_candidate: { worktree: f.repository, branch: "main", base_branch: base, commit, tree: f.receipt.source_tree },
  };
  const review = {
    ...approval, receipt_id: "candidate-review", parent_receipt: "candidate-approval",
    event: "phase-start", phase: "review", status: "started", attempt: 1,
    source_commit: commit, base_branch: base, source_candidate: undefined, source_transition: "candidate-approval",
  };
  const events = join(f.workflow.path, "events");
  await writeFile(join(events, "candidate-approval.yaml"), Bun.YAML.stringify(approval));
  await writeFile(join(events, "candidate-review.yaml"), Bun.YAML.stringify(review));
  const retained = await Promise.all(["start-0001", "candidate-approval", "candidate-review"].map(id => readFile(join(events, id + ".yaml"))));
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  const workflow = JSON.parse(inspected.stdout).workflow;
  expect(workflow.inspection.historyValid).toBe(false);
  expect(workflow.diagnostics).toContainEqual(expect.objectContaining({
    ref: expect.stringContaining("candidate-review.yaml"), severity: "error",
    code: ["missing-object", "invalid-commit"].includes(invalid) ? "source_object_unavailable" : "invalid_source_transition",
  }));
  expect(await Promise.all(["start-0001", "candidate-approval", "candidate-review"].map(id => readFile(join(events, id + ".yaml"))))).toEqual(retained);
}, 120_000);

test.each(["unmarked-checkout", "unmarked-branch", "unmarked-base", "unmarked-commit", "unmarked-tree", "workspace-only", "wrong-marker", "wrong-phase", "candidate-mismatch"] as const)("actual inspector rejects %s source substitution", async invalid => {
  const f = await fixture();
  const commit = execFileSync("git", ["-C", f.repository, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "commit-tree", String(f.receipt.source_tree), "-p", String(f.receipt.source_commit), "-m", "candidate"], { encoding: "utf8" }).trim();
  const { schema: _legacy, ...identity } = f.receipt;
  const approval = {
    ...identity, schemaVersion: "worktree-receipt/v4", receipt_id: "candidate-approval", parent_receipt: "start-0001",
    event: "operator-approval", phase: "finish", status: "approved", attempt: 0,
    source_candidate: { worktree: f.repository, branch: "main", base_branch: "main", commit, tree: f.receipt.source_tree },
  };
  const changes: Record<string, Record<string, unknown>> = {
    "unmarked-checkout": { worktree: join(f.directory, "other"), workspace_path: join(f.directory, "other") },
    "unmarked-branch": { source_branch: "other" },
    "unmarked-base": { base_branch: "other" },
    "unmarked-commit": { source_commit: commit },
    "unmarked-tree": { source_tree: "a".repeat(40) },
    "workspace-only": { workspace_path: join(f.directory, "other") },
    "wrong-marker": { source_commit: commit, source_transition: "another-approval" },
    "wrong-phase": { source_commit: commit, source_transition: "candidate-approval", phase: "fix" },
    "candidate-mismatch": { source_commit: commit, source_branch: "another-candidate", source_transition: "candidate-approval" },
  };
  const review = {
    ...approval, receipt_id: "candidate-review", parent_receipt: "candidate-approval",
    event: "phase-start", phase: "review", status: "started", attempt: 1, source_candidate: undefined,
    ...changes[invalid],
  };
  const events = join(f.workflow.path, "events");
  await writeFile(join(events, "candidate-approval.yaml"), Bun.YAML.stringify(approval));
  await writeFile(join(events, "candidate-review.yaml"), Bun.YAML.stringify(review));
  const paths = ["start-0001", "candidate-approval", "candidate-review"].map(id => join(events, id + ".yaml"));
  const retained = await Promise.all(paths.map(path => readFile(path)));
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  const workflow = JSON.parse(inspected.stdout).workflow;
  expect(workflow.inspection.historyValid).toBe(false);
  expect(workflow.diagnostics).toContainEqual(expect.objectContaining({
    ref: expect.stringContaining("candidate-review.yaml"), severity: "error", code: "invalid_source_transition",
  }));
  expect(await Promise.all(paths.map(path => readFile(path)))).toEqual(retained);
}, 120_000);

test.each(["implementation", "fix"] as const)("actual inspector accepts same-source %s advancement", async phase => {
  const f = await fixture();
  const blob = execFileSync("git", ["-C", f.repository, "hash-object", "-w", "--stdin"], { input: "phase progress\n", encoding: "utf8" }).trim();
  const tree = execFileSync("git", ["-C", f.repository, "mktree"], { input: `100644 blob ${blob}\tprogress.txt\n`, encoding: "utf8" }).trim();
  const commit = execFileSync("git", ["-C", f.repository, "-c", "user.name=Delivery Tests", "-c", "user.email=delivery@example.invalid", "commit-tree", tree, "-p", String(f.receipt.source_commit), "-m", "phase progress"], { encoding: "utf8" }).trim();
  const { schema: _legacy, ...identity } = f.receipt;
  const start = {
    ...identity, schemaVersion: "worktree-receipt/v4", receipt_id: "start-0001", parent_receipt: null,
    event: "phase-start", phase: phase === "implementation" ? "start" : "fix", status: "started",
  };
  const result = { ...identity, schemaVersion: "worktree-receipt/v4", phase, source_commit: commit, source_tree: tree };
  const events = join(f.workflow.path, "events");
  await writeFile(join(events, "start-0001.yaml"), Bun.YAML.stringify(start));
  await writeFile(join(events, "implementation-0002.yaml"), Bun.YAML.stringify(result));
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  const workflow = JSON.parse(inspected.stdout).workflow;
  expect(workflow.diagnostics.filter((issue: { severity: string }) => issue.severity === "error")).toEqual([]);
  expect(workflow.inspection.historyValid).toBe(true);
}, 120_000);

test("coordination cannot validate approved source transition ancestry without Git access", async () => {
  const approval = {
    receipt_id: "approval", event: "operator-approval", status: "approved", ticket_ref: "T-1", workflow_id: "T-1",
    base_branch: "main", source_commit: "a".repeat(40),
    source_candidate: { worktree: "/source", branch: "candidate", base_branch: "main", commit: "b".repeat(40), tree: "c".repeat(40) },
  };
  const review = {
    receipt_id: "review", parent_receipt: "approval", event: "phase-start", phase: "review", source_transition: "approval",
    ticket_ref: "T-1", workflow_id: "T-1", worktree: "/source", source_branch: "candidate",
    base_branch: "main", source_commit: "b".repeat(40), source_tree: "c".repeat(40),
  };
  expect(await inspectReceiptDiagnostics([{ ref: "approval", fields: approval }, { ref: "review", fields: review }])).toEqual([
    expect.objectContaining({ ref: "review", code: "source_transition_unverifiable", severity: "error" }),
  ]);
});

test("relocation publication rejects a changed checksum and continues from the repaired historical parent", async () => {
  const f = await fixture(false);
  const source = join(f.directory, "source");
  execFileSync("git", ["-C", f.repository, "worktree", "add", "--quiet", "-b", "feature/TASK-1", source]);
  const { schema: _schema, created_at: _created, ...common } = f.receipt;
  const old = join(f.directory, "missing-base");
  const parent = {
    ...common, schemaVersion: "worktree-receipt/v4", receipt_id: "start-0001", parent_receipt: null,
    event: "phase-start", phase: "start", status: "started", repository: old, worktree: source, workspace_path: source,
    source_branch: "feature/TASK-1", created_at: "2026-10-01T00:00:00Z",
    workflow: { store: "repository", ref: f.workflow.ref, root: old }
  };
  const parentPath = join(f.workflow.path, "events/start-0001.yaml");
  await mkdir(dirname(parentPath), { recursive: true });
  const bytes = Bun.YAML.stringify(parent);
  await writeFile(parentPath, bytes);
  const ref = `${f.workflow.ref}/events/start-0001.yaml`;
  const supplement = {
    ref, sha256: createHash("sha256").update(bytes).digest("hex"),
    relocate_repository: { from: old, to: f.repository }
  };
  const repair = {
    ...parent, repository: f.repository, workflow: { store: "repository", ref: f.workflow.ref, root: f.repository },
    receipt_id: "repair-0002", parent_receipt: "start-0001", attempt: 0, event: "operator-approval", status: "approved",
    created_at: undefined, inputs: [{ kind: "receipt", ref }], outputs: [],
    history_repair_reason: "The base moved but the linked source survives.",
    history_repair_authorization: "Explicit fixture operator approval.", history_supplements: [supplement]
  };
  const input = join(f.directory, "repair.json");
  const event = join(f.workflow.path, "events/repair-0002.yaml");
  const rejected = await publishPhase({ ...repair, history_supplements: [{ ...supplement, sha256: "0".repeat(64) }] }, input, f.repository, {}, true);
  expect(rejected.code).toBe(1);
  expect(await Bun.file(event).exists()).toBe(false);
  expect(await readFile(parentPath, "utf8")).toBe(bytes);
  const published = await publishPhase(repair, input, f.repository, {}, true);
  if (published.code) throw new Error(published.stderr);
  const inspected = await run(inspector, [String(f.receipt.ticket_ref), "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  expect(JSON.parse(inspected.stdout).workflow.inspection.historyValid).toBe(true);
  const continuation = {
    ...repair, receipt_id: "decision-0003", event: "operator-decision-required", status: "blocked",
    history_supplements: undefined, history_repair_reason: undefined, history_repair_authorization: undefined
  };
  const continued = await publishPhase(continuation, input, f.repository, {}, true);
  if (continued.code) throw new Error(continued.stderr);
  const saved = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/decision-0003.yaml"), "utf8"));
  expect(saved.parent_receipt).toBe("start-0001");
  expect(saved.repository).toBe(f.repository);
  expect(saved.status).toBe("blocked");
  expect(await readFile(parentPath, "utf8")).toBe(bytes);
}, 120_000);

test("v4 publication rejects oversized and embedded evidence before event or delivery writes", async () => {
  const f = await generatedFixture();
  const startPath = join(f.workflow.path, "events/start-0001.yaml");
  const original = await readFile(startPath);
  const cases = [
    { summary: "😀".repeat(513) },
    { summary: Array.from({ length: 5 }, () => "x".repeat(1800)) },
    { changed_files: Array.from({ length: 3000 }, (_, index) => `generated/long-file-name-${index}.json`) },
    { validation_results: [{ argv: ["bun", "test"], stdout: "do not inline logs" }] },
    { evidence_copy: { schemaVersion: "worktree-receipt/v4", receipt_id: "copied" } },
    { screenshot: "data:image/png;base64,AA==" },
    { outputs: [{ kind: "artifact", ref: "artifacts/evidence/missing.log" }] },
  ];
  for (const extra of cases) {
    const rejected = await f.publish(f.phase, { ...f.outcome, ...extra });
    expect(rejected.code).not.toBe(0);
    expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
    expect(await Bun.file(f.delivery.target).exists()).toBe(false);
    expect(await readFile(startPath)).toEqual(original);
  }
  const accepted = await f.publish(f.phase, { ...f.outcome, summary: "😀".repeat(512) });
  expect(accepted.stderr).toBe("");
  expect(accepted.code).toBe(0);
  const persisted = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8"));
  expect(persisted.summary).toBe("😀".repeat(512));
}, 120_000);

test("v4 publication verifies a large log artifact without embedding it in event or delivery", async () => {
  const f = await generatedFixture();
  const artifactPath = join(f.workflow.path, "artifacts/evidence/build.log");
  await mkdir(dirname(artifactPath), { recursive: true });
  const log = "build output\\n".repeat(25_000);
  await writeFile(artifactPath, log);
  const artifact = { kind: "artifact", ref: "artifacts/evidence/build.log", sha256: createHash("sha256").update(log).digest("hex"), bytes: Buffer.byteLength(log), media_type: "text/plain" };
  const output = { ...f.outcome, outputs: [...f.outcome.outputs, artifact], validation_results: [{ argv: ["bun", "test"], cwd: f.source, exit_code: 0, source_commit: f.receipt.source_commit, source_tree: f.receipt.source_tree, ref: artifact.ref }] };
  for (const invalid of [{ ...artifact, sha256: "0".repeat(64) }, { ...artifact, bytes: 1 }, { ...artifact, ref: "artifacts/evidence/absent.log" }, { ...artifact, ref: "artifacts/evidence" }]) {
    const rejected = await f.publish(f.phase, { ...output, outputs: [...f.outcome.outputs, invalid] });
    expect(rejected.code).not.toBe(0);
    expect(await Bun.file(join(f.workflow.path, "events/implementation-0002.yaml")).exists()).toBe(false);
    expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  }
  const published = await f.publish(f.phase, output);
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const event = await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8");
  const transport = await readFile(f.delivery.target, "utf8");
  expect(Bun.YAML.parse(event).outputs).toContainEqual(artifact);
  expect(JSON.parse(transport).result.outputs).toContainEqual(artifact);
  expect(Buffer.byteLength(event)).toBeLessThan(65536);
  expect(Buffer.byteLength(transport)).toBeLessThan(65536);
  expect(event.includes(log)).toBe(false);
  expect(await readFile(artifactPath, "utf8")).toBe(log);
  const inspection = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(inspection.code).toBe(0);
  expect(JSON.parse(inspection.stdout).decision).toMatchObject({ mode: "reconcile", action: "start" });
  await writeFile(artifactPath, log + "modified after publication");
  const changed = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(changed.code).toBe(0);
  expect(JSON.parse(changed.stdout).workflow.inspection.historyValid).toBe(false);
}, 120_000);

test("retained v3 results preserve large historical outcomes but cannot authorize a fresh v3 phase", async () => {
  const f = await generatedFixture(3);
  const startPath = join(f.workflow.path, "events/start-0001.yaml");
  const original = await readFile(startPath);
  const fresh = await f.publish({ ...f.phase, event: "phase-start", phase: "start", receipt_id: "forbidden-v3", parent_receipt: null }, { ...f.outcome, status: "started" }, true);
  expect(fresh.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/forbidden-v3.yaml")).exists()).toBe(false);
  const summary = "retained historical outcome ".repeat(4000);
  const published = await f.publish(f.phase, { ...f.outcome, summary });
  expect(published.code).toBe(0);
  const result = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/implementation-0002.yaml"), "utf8"));
  expect(result).toMatchObject({ schemaVersion: "worktree-receipt/v3", summary });
  expect(await readFile(startPath)).toEqual(original);
}, 120_000);

test("v4 review stores full findings only in its checksum-bound review artifact", async () => {
  const f = await generatedFixture();
  expect((await f.publish()).code).toBe(0);
  const { schema: _historical, ...identity } = f.receipt;
  const start = { ...identity, schemaVersion: "worktree-receipt/v4", created_at: undefined, receipt_id: "review-start", parent_receipt: "implementation-0002", phase: "review", event: "phase-start", status: "started", worktree: f.source, workspace_path: f.source, source_branch: "feature/TASK-1", pane_id: null };
  const input = join(f.directory, "bounded-review.json");
  expect((await publishPhase(start, input, f.repository, {}, true)).code).toBe(0);
  const ref = "artifacts/reviews/review-review-result.md";
  const path = join(f.workflow.path, ref);
  await mkdir(dirname(path), { recursive: true });
  const body = `# Review\n\nSource: ${f.receipt.source_commit}\n\nF-1: high; src/example.ts:12; ADR-1.\nRequired change: preserve the source invariant.\nValidation: bun test.\n`;
  const query = 'import "github.com/harehare/okf.mq" | okf::okf_stringify(' + JSON.stringify({ frontmatter: { type: "Review" }, body }) + ')';
  const artifactBytes = execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "null", "-F", "text", query]);
  await writeFile(path, artifactBytes);
  const artifact = { kind: "review", ref, bytes: artifactBytes.length, sha256: createHash("sha256").update(artifactBytes).digest("hex"), media_type: "text/markdown" };
  const finding = { id: "F-1", severity: "high", file: "src/example.ts", line: 12, ref };
  const review = { ...start, receipt_id: "review-result", parent_receipt: "review-start", event: "phase-result", pane_id: "review-pane", status: "completed", verdict: "FAILURE", findings: [finding], review_base_commit: f.receipt.source_commit, changed_scope: ["src/"], affected_contracts: [], integration_checks: [{ argv: ["bun", "test"] }], outputs: [artifact] };
  const context = await f.context("worktree-receipt/v4", "bounded-review");
  const env = { RESULT_DELIVERY_CONTEXT: context.file };
  const embedded = await publishPhase({ ...review, findings: [{ ...finding, description: body }] }, input, f.repository, env);
  expect(embedded.code).not.toBe(0);
  expect(await Bun.file(join(f.workflow.path, "events/review-result.yaml")).exists()).toBe(false);
  expect(await Bun.file(context.target).exists()).toBe(false);
  const published = await publishPhase(review, input, f.repository, env);
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const persisted = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/review-result.yaml"), "utf8"));
  expect(persisted.findings).toEqual([finding]);
  expect(persisted.outputs).toEqual([artifact]);
  const inspected = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(inspected.code).toBe(0);
  expect(JSON.parse(inspected.stdout).workflow.inspection.historyValid).toBe(true);
}, 120_000);

async function delegatedArtifacts(f: { workflow: { path: string; ref: string }; phase: Record<string, unknown> & { source: { worktree: string; branch: string; base_branch: string }; session: { run_id: string } }; receipt: Record<string, unknown> }, phase: "submit" | "finish") {
  const snapshots = join(f.workflow.path, "artifacts/snapshots");
  await mkdir(snapshots, { recursive: true });
  async function artifact(name: string, value: unknown) {
    const bytes = JSON.stringify(value);
    const path = join(snapshots, name + ".json");
    await writeFile(path, bytes);
    return { kind: "snapshot", ref: `${f.workflow.ref}/artifacts/snapshots/${name}.json`, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: Buffer.byteLength(bytes), media_type: "application/json" };
  }
  const policy = await artifact("launch-" + phase, {
    schemaVersion: "worktree-launch-policy/v1", workflow_id: "TASK-1", phase, phase_start: phase + "-start", captured_at: new Date().toISOString(),
    config: { ref: "docs/agents/worktree.toml", present: false, sha256: null },
    caller: { agent: "omp", version: "19.4.9", session: "caller-session", instance: "caller-instance" },
    requested_selector: "inherit", selected_agent: "omp", native_target: { model: "selected" },
    expected_model: { model: "selected", provider: "fixture" }, instructions: "Keep complete custom instructions.\n".repeat(500),
  });
  const worker = await artifact("worker-" + phase, {
    schemaVersion: "muxer-model-check/v1", runId: f.phase.session.run_id, stage: "released", status: "accepted",
    state: { schemaVersion: "agent-model-state/v1", agent: "omp", version: "19.4.9", session: "child-session", instance: "fixture-worker", revision: 1, capturedAt: Date.now(), channel: "live-extension", observed: { model: "selected", provider: "fixture" } },
  });
  const source = { ...f.phase.source, commit: f.receipt.source_commit, tree: f.receipt.source_tree };
  const start = { ...f.phase, receipt_id: phase + "-start", parent_receipt: "start-0001", phase, event: "phase-start", source,
    session: { muxer: "tmux", agent: "omp", pane_id: null, session_id: "caller-session" } };
  const outcome = { status: "started", launch_policy_ref: policy.ref, inputs: [policy], outputs: [] };
  return { artifact, policy, worker, source, start, outcome };
}

test("delegated submit delivers once and requires separate shutdown before parent completion", async () => {
  const f = await generatedFixture();
  const runId = "00000000-0000-4000-8000-000000000001";
  f.phase.session.run_id = runId;
  await writeFile(f.delivery.file, JSON.stringify({ ...JSON.parse(await readFile(f.delivery.file, "utf8")), runId }));
  const a = await delegatedArtifacts(f, "submit");
  const started = await f.publish(a.start, a.outcome, true);
  expect(started.stderr).toBe("");
  expect(started.code).toBe(0);
  const result = { ...f.phase, receipt_id: "submit-result", parent_receipt: "submit-start", phase: "submit", source: a.source };
  const outcome = { ...a.outcome, status: "completed", worker_model_ref: a.worker.ref, inputs: [a.policy, a.worker] };
  const tampered = join(f.workflow.path, "artifacts/snapshots/launch-submit.json");
  const original = await readFile(tampered);
  await writeFile(tampered, Buffer.concat([original, Buffer.from(" ")]));
  expect((await f.publish(result, outcome)).code).not.toBe(0);
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  await writeFile(tampered, original);
  const published = await f.publish(result, outcome);
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const delivered = await readFile(f.delivery.target);
  const completion = { ...a.start, receipt_id: "submit-complete", parent_receipt: "submit-result", event: "phase-complete" };
  expect((await f.publish(completion, outcome, true)).code).not.toBe(0);
  const processIdentity = { pid: 123, bootId: "00000000-0000-4000-8000-000000000002", startTicks: "42", command: "fixture" };
  const pending = await a.artifact("worker-pending", { schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "pending", processes: [{ ...processIdentity, state: "running" }] });
  expect((await f.publish(completion, { ...outcome, worker_shutdown_ref: pending.ref, inputs: [...outcome.inputs, pending] }, true)).code).not.toBe(0);
  const malformed = await a.artifact("worker-malformed", { schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "confirmed", processes: [{ state: "stopped" }] });
  expect((await f.publish(completion, { ...outcome, worker_shutdown_ref: malformed.ref, inputs: [...outcome.inputs, malformed] }, true)).code).not.toBe(0);
  const stopped = await a.artifact("worker-stopped", { schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "confirmed", processes: [{ ...processIdentity, state: "stopped" }] });
  const complete = await f.publish(completion, { ...outcome, worker_shutdown_ref: stopped.ref, inputs: [...outcome.inputs, stopped] }, true);
  expect(complete.stderr).toBe("");
  expect(complete.code).toBe(0);
  expect(await readFile(f.delivery.target)).toEqual(delivered);
  const resultPath = join(f.workflow.path, "events/submit-result.yaml");
  const resultBytes = await readFile(resultPath, "utf8");
  const saved = Bun.YAML.parse(resultBytes) as Record<string, unknown>;
  const next = { ...a.start, receipt_id: "submit-next", parent_receipt: "submit-complete" };
  for (const key of ["launch_policy_ref", "worker_model_ref"]) {
    const invalid = { ...saved };
    delete invalid[key];
    await writeFile(resultPath, Bun.YAML.stringify(invalid));
    const rejected = await f.publish(next, { status: "started", inputs: [], outputs: [] }, true);
    expect(rejected.code).not.toBe(0);
    expect(rejected.stderr).toContain("invalid_phase_evidence");
    expect(await Bun.file(join(f.workflow.path, "events/submit-next.yaml")).exists()).toBe(false);
    expect(await readFile(f.delivery.target)).toEqual(delivered);
    await writeFile(resultPath, resultBytes);
  }
}, 120_000);

test.each(["submit", "finish"] as const)("declared delegated %s required fields cannot bypass parent publication or shutdown", async phase => {
  const f = await generatedFixture();
  const a = await delegatedArtifacts(f, phase);
  expect((await f.publish(a.start, a.outcome, true)).code).toBe(0);
  const result = { ...f.phase, receipt_id: phase + "-result", parent_receipt: phase + "-start", phase, source: a.source };
  const outcome = { status: "blocked", launch_policy_ref: a.policy.ref, worker_model_ref: a.worker.ref, inputs: [a.policy, a.worker], outputs: [] };
  expect((await f.publish(result, outcome)).code).toBe(0);
  const resultPath = join(f.workflow.path, "events", phase + "-result.yaml");
  const original = await readFile(resultPath, "utf8");
  const saved = Bun.YAML.parse(original) as Record<string, unknown>;
  const delivered = await readFile(f.delivery.target);
  const completion = { ...a.start, receipt_id: phase + "-complete", parent_receipt: phase + "-result", event: "phase-complete" };
  const completionPath = join(f.workflow.path, "events", phase + "-complete.yaml");
  const required = ["run_id", "operation_id", "launch_policy_ref", "worker_model_ref"];
  const mutations: Record<string, unknown>[] = [];
  for (let mask = 1; mask < 1 << required.length; mask++) {
    mutations.push(Object.fromEntries(required.filter((_, index) => mask & (1 << index)).map(key => [key, undefined])));
  }
  for (const key of required) for (const value of ["", " "]) mutations.push({ [key]: value });
  mutations.push(Object.fromEntries(["delegation_contract", ...required].map(key => [key, undefined])));
  for (const patch of mutations) {
    const bytes = Bun.YAML.stringify(JSON.parse(JSON.stringify({ ...saved, ...patch })));
    await writeFile(resultPath, bytes);
    const rejected = await f.publish(completion, { status: "blocked", inputs: [], outputs: [] }, true);
    expect(rejected.code).not.toBe(0);
    expect(await Bun.file(completionPath).exists()).toBe(false);
    expect(await readFile(resultPath, "utf8")).toBe(bytes);
    expect(await readFile(f.delivery.target)).toEqual(delivered);
  }
  await writeFile(resultPath, original);
  const noShutdown = await f.publish(completion, { status: "blocked", inputs: [], outputs: [] }, true);
  expect(noShutdown.code).not.toBe(0);
  expect(noShutdown.stderr).toContain("worker_shutdown_ref");
  expect(await Bun.file(completionPath).exists()).toBe(false);
}, 120_000);

test("finish checkpoints retain final capacity and authorize exact removed-source child delivery", async () => {
  const f = await generatedFixture();
  const runId = "00000000-0000-4000-8000-000000000001";
  f.phase.session.run_id = runId;
  await writeFile(f.delivery.file, JSON.stringify({ ...JSON.parse(await readFile(f.delivery.file, "utf8")), runId }));
  const a = await delegatedArtifacts(f, "finish");
  const common = execFileSync("git", ["-C", f.repository, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim();
  const authorization = await a.artifact("finish-authorization", { schemaVersion: "worktree-finish-authorization/v1", workflow_id: "TASK-1", phase_start: "finish-start", source: a.source,
    repository_common_dir: common, allow_source_removal: true, authorization: "Fixture operator authorizes delivery after verified source cleanup." });
  const startOutcome = { ...a.outcome, finish_authorization_ref: authorization.ref, inputs: [a.policy, authorization] };
  expect((await f.publish(a.start, startOutcome, true)).code).toBe(0);
  const merged = execFileSync("git", ["-C", f.repository, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", String(f.receipt.source_tree), "-p", String(f.receipt.source_commit), "-m", "Fixture integration"], { encoding: "utf8" }).trim();
  const integration = { reviewed_source_commit: f.receipt.source_commit, reviewed_source_tree: f.receipt.source_tree,
    review_receipt: "review-result", base_before: f.receipt.source_commit, expected_merge_tree: f.receipt.source_tree,
    integration_method: "squash", remote: "origin", remote_ref: "refs/heads/main", merged_commit: merged, merged_tree: f.receipt.source_tree, merged_parents: [f.receipt.source_commit],
    candidate_workspace: join(f.directory, "candidate"), candidate_branch: "candidate/TASK-1", pushed: true, ticket_completed: true,
    validation_results: [{ argv: ["true"], cwd: f.repository, exit_code: 0, source_commit: merged, source_tree: f.receipt.source_tree }] };
  const checkpoint = { ...f.phase, receipt_id: "finish-checkpoint", parent_receipt: "finish-start", phase: "finish", event: "phase-checkpoint", source: a.source };
  const checkpointOutcome = { ...startOutcome, ...integration, status: "FINISHING", checkpoint: "pushed", next_step: "cleanup" };
  expect((await f.publish(checkpoint, checkpointOutcome, true)).code).toBe(0);
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  const removed = await run("wt", ["--config", join(f.directory, "wt.toml"), "-C", f.repository, "remove", "feature/TASK-1", "--no-delete-branch", "--no-hooks", "--foreground"]);
  expect(removed.code).toBe(0);
  const result = { ...checkpoint, receipt_id: "finish-result", event: "phase-result", parent_receipt: "finish-checkpoint" };
  const outcome = { ...startOutcome, ...integration, status: "FINISHED", worktree_removed: true, workspace_closed: true, worker_model_ref: a.worker.ref, inputs: [a.policy, authorization, a.worker] };
  const rejected = await f.publish(result, outcome);
  expect(rejected.code).not.toBe(0);
  expect(rejected.stderr).toContain("worktree_removed checkpoint");
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  const unboundPhase = join(f.directory, "unbound-finish.phase.json");
  const unboundOutcome = join(f.directory, "unbound-finish.json");
  const unbound = async (context: Record<string, unknown>, value: Record<string, unknown>) => {
    await writeFile(unboundPhase, JSON.stringify(context));
    await writeFile(unboundOutcome, JSON.stringify(value));
    return run(writer, ["--repository", f.repository, "--phase-context", unboundPhase, "--input", unboundOutcome], {}, f.directory);
  };
  const unassigned = await unbound(result, outcome);
  expect(unassigned.code).not.toBe(0);
  expect(unassigned.stderr).toContain("assigned result handoff");
  expect(await Bun.file(join(f.workflow.path, "events/finish-result.yaml")).exists()).toBe(false);
  const removedCheckpoint = { ...checkpoint, receipt_id: "finish-removed", parent_receipt: "finish-checkpoint" };
  const recorded = await f.publish(removedCheckpoint, { ...checkpointOutcome, checkpoint: "worktree_removed", worktree_removed: true }, true);
  expect(recorded.stderr).toBe("");
  expect(recorded.code).toBe(0);
  expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  const final = { ...result, parent_receipt: "finish-removed" };
  expect((await f.publish(final, { ...outcome, finish_authorization_ref: undefined })).code).not.toBe(0);
  const wrongRepository = await a.artifact("foreign-authorization", { schemaVersion: "worktree-finish-authorization/v1", workflow_id: "TASK-1", phase_start: "finish-start", source: a.source, repository_common_dir: "/different/.git", allow_source_removal: true, authorization: "Wrong repository" });
  expect((await f.publish(final, { ...outcome, finish_authorization_ref: wrongRepository.ref, inputs: [a.policy, wrongRepository, a.worker] })).code).not.toBe(0);
  for (const value of [outcome, { ...outcome, finish_authorization_ref: undefined }, { ...outcome, finish_authorization_ref: wrongRepository.ref }]) {
    const rejected = await unbound(final, value);
    expect(rejected.code).not.toBe(0);
    expect(rejected.stderr).toContain("assigned result handoff");
    expect(await Bun.file(join(f.workflow.path, "events/finish-result.yaml")).exists()).toBe(false);
    expect(await Bun.file(f.delivery.target).exists()).toBe(false);
  }
  const startReceipt = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/finish-start.yaml"), "utf8")) as Record<string, unknown>;
  const checkpointReceipt = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/finish-removed.yaml"), "utf8")) as Record<string, unknown>;
  const pushedReceipt = Bun.YAML.parse(await readFile(join(f.workflow.path, "events/finish-checkpoint.yaml"), "utf8")) as Record<string, unknown>;
  const ancestors = [checkpointReceipt, pushedReceipt, startReceipt];
  const execute = async (command: string, args: string[]) => {
    const result = await run(command, args);
    return { code: result.code, stdout: result.stdout };
  };
  await expect(generateReceipt(final, outcome, f.repository, f.workflow, checkpointReceipt, execute, undefined, ancestors)).rejects.toThrow("assigned result handoff");
  const handoff = { runId: f.phase.session.run_id, operationId: f.phase.session.operation_id };
  for (const patch of [
    { repository_common_dir: "/foreign/.git" },
    { phase_start: "different-start" },
    { workflow_id: "different-workflow" },
    { source: { ...a.source, branch: "different-branch" } },
    { allow_source_removal: false },
  ]) {
    const changed = await a.artifact("mismatched-authorization", {
      schemaVersion: "worktree-finish-authorization/v1", workflow_id: "TASK-1", phase_start: "finish-start",
      source: a.source, repository_common_dir: common, allow_source_removal: true, authorization: "Fixture authorization", ...patch,
    });
    const changedStart = { ...startReceipt, finish_authorization_ref: changed.ref, inputs: [a.policy, changed] };
    await expect(generateReceipt(final, { ...outcome, finish_authorization_ref: changed.ref, inputs: [a.policy, changed, a.worker] },
      f.repository, f.workflow, checkpointReceipt, execute, handoff, [checkpointReceipt, pushedReceipt, changedStart])).rejects.toThrow("authorization");
  }
  const parentFinish = { ...final, session: { muxer: "tmux", agent: "omp", pane_id: null, session_id: "caller-session" } };
  const retainedParent = await generateReceipt(parentFinish, { ...integration, status: "FINISHED", worktree_removed: true, workspace_closed: true }, f.repository, f.workflow, checkpointReceipt, execute, undefined, ancestors);
  expect(retainedParent).toMatchObject({ source_removed: true, source_commit: f.receipt.source_commit, source_tree: f.receipt.source_tree });
  const invalidObjects = { ...parentFinish, source: { ...a.source, tree: "0".repeat(40) } };
  const invalidParent = { ...checkpointReceipt, source_tree: "0".repeat(40), reviewed_source_tree: "0".repeat(40) };
  await expect(generateReceipt(invalidObjects, { status: "FINISHED" }, f.repository, f.workflow, invalidParent, execute)).rejects.toThrow("frozen identity");
  const published = await f.publish(final, outcome);
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const delivered = JSON.parse(await readFile(f.delivery.target, "utf8")).result;
  expect(delivered).toMatchObject({ status: "FINISHED", worktree: f.source, source_removed: true, run_id: runId, source_commit: f.receipt.source_commit, source_tree: f.receipt.source_tree, delegation_contract: "worktree-delegated-phase/v1" });
  const prior = await readFile(join(f.workflow.path, "events/finish-result.yaml"));
  expect((await f.publish(final, outcome)).code).not.toBe(0);
  expect(await readFile(join(f.workflow.path, "events/finish-result.yaml"))).toEqual(prior);
  const resultPath = join(f.workflow.path, "events/finish-result.yaml");
  const removedPath = join(f.workflow.path, "events/finish-removed.yaml");
  const startPath = join(f.workflow.path, "events/finish-start.yaml");
  const originals = new Map(await Promise.all([resultPath, removedPath, startPath, join(f.workflow.path, "events/finish-checkpoint.yaml"), join(f.workflow.path, "events/start-0001.yaml")].map(async path => [path, await readFile(path, "utf8")] as const)));
  const saved = Bun.YAML.parse(originals.get(resultPath)!) as Record<string, unknown>;
  const stopped = await a.artifact("finish-stopped", {
    schemaVersion: "muxer-resources/v2", runId: f.phase.session.run_id, observedAt: new Date().toISOString(), shutdown: "confirmed",
    processes: [{ pid: 123, bootId: "00000000-0000-4000-8000-000000000002", startTicks: "42", command: "fixture", state: "stopped" }],
  });
  const completion = { ...parentFinish, receipt_id: "finish-complete", parent_receipt: "finish-result", event: "phase-complete" };
  const completeOutcome = { ...integration, status: "FINISHED", worktree_removed: true, workspace_closed: true, worker_shutdown_ref: stopped.ref, inputs: [stopped], outputs: [] };
  const validHistory = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(validHistory.code).toBe(0);
  expect(JSON.parse(validHistory.stdout).workflow.inspection.historyValid).toBe(true);
  const authorizationPath = join(f.repository, authorization.ref);
  const authorizationBytes = await readFile(authorizationPath, "utf8");
  const mutations: (() => Promise<void>)[] = [
    async () => { await writeFile(resultPath, Bun.YAML.stringify({ ...saved, status: "blocked", finish_authorization_ref: undefined })); },
    async () => { await rm(authorizationPath); },
    async () => { await writeFile(authorizationPath, authorizationBytes + " "); },
    async () => { await writeFile(resultPath, Bun.YAML.stringify({ ...saved, status: "blocked", parent_receipt: "finish-start" })); },
    async () => { await writeFile(removedPath, Bun.YAML.stringify({ ...checkpointReceipt, run_id: "another-worker" })); },
    async () => { await writeFile(removedPath, Bun.YAML.stringify({ ...checkpointReceipt, worktree_removed: false })); },
    async () => { await writeFile(removedPath, Bun.YAML.stringify({ ...checkpointReceipt, pushed: false })); },
    async () => { await writeFile(removedPath, Bun.YAML.stringify({ ...checkpointReceipt, ticket_completed: false })); },
  ];
  for (const patch of [
    { repository_common_dir: "/foreign/.git" },
    { phase_start: "different-start" },
    { workflow_id: "different-workflow" },
    { source: { ...a.source, worktree: join(f.directory, "wrong-source") } },
    { source: { ...a.source, commit: "0".repeat(40) } },
    { source: { ...a.source, tree: "0".repeat(40) } },
  ]) {
    mutations.push(async () => {
      const changed = await a.artifact("history-authorization", { ...JSON.parse(authorizationBytes), ...patch });
      await writeFile(startPath, Bun.YAML.stringify({ ...startReceipt, finish_authorization_ref: changed.ref, inputs: [a.policy, changed] }));
      await writeFile(resultPath, Bun.YAML.stringify({ ...saved, finish_authorization_ref: changed.ref, inputs: [a.policy, changed, a.worker] }));
    });
  }
  for (const key of ["commit", "tree"] as const) {
    mutations.push(async () => {
      const changed = await a.artifact("unavailable-source-authorization", { ...JSON.parse(authorizationBytes), source: { ...a.source, [key]: "0".repeat(40) } });
      for (const [path, bytes] of originals) {
        const value = { ...Bun.YAML.parse(bytes), ["source_" + key]: "0".repeat(40), ["reviewed_source_" + key]: "0".repeat(40) };
        if (path === startPath || path === resultPath) {
          value.finish_authorization_ref = changed.ref;
          value.inputs = path === startPath ? [a.policy, changed] : [a.policy, changed, a.worker];
        }
        await writeFile(path, Bun.YAML.stringify(value));
      }
    });
  }
  for (const mutate of mutations) {
    await mutate();
    const bytes = new Map(await Promise.all([...originals.keys()].map(async path => [path, await readFile(path, "utf8")] as const)));
    const history = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
    expect(history.code).toBe(0);
    const observed = JSON.parse(history.stdout);
    expect(observed.workflow.inspection.historyValid).toBe(false);
    expect(observed.workflow.diagnostics).toContainEqual(expect.objectContaining({ code: "invalid_phase_evidence", severity: "error" }));
    expect(observed.decision.mode).toBe("blocked");
    const rejected = await f.publish(completion, completeOutcome, true);
    expect(rejected.code).not.toBe(0);
    expect(await Bun.file(join(f.workflow.path, "events/finish-complete.yaml")).exists()).toBe(false);
    for (const [path, value] of bytes) expect(await readFile(path, "utf8")).toBe(value);
    expect(JSON.parse(await readFile(f.delivery.target, "utf8")).result).toEqual(delivered);
    for (const [path, value] of originals) await writeFile(path, value);
    await writeFile(authorizationPath, authorizationBytes);
  }
  const complete = await f.publish(completion, completeOutcome, true);
  expect(complete.stderr).toBe("");
  expect(complete.code).toBe(0);
  const completedHistory = await run(inspector, ["tracker/tickets/TASK-1.md", "--json"], {}, f.repository);
  expect(completedHistory.code).toBe(0);
  expect(JSON.parse(completedHistory.stdout).workflow.inspection.historyValid).toBe(true);
}, 120_000);

test("policy capture keeps full instructions and live caller identity in an immutable artifact", async () => {
  const f = await generatedFixture();
  const runtime = new LiveRuntime("omp", "19.4.9");
  const observed = { provider: "fixture", model: "selected" };
  await runtime.refresh({ session: () => "policy-caller", model: () => observed, resolve: () => observed });
  try {
    const instructions = "Keep this complete instruction.\n".repeat(200);
    await writeFile(join(f.repository, "docs/agents/worktree.toml"), `schemaVersion = "worktree-config/v1"\n[defaults]\ninstructions = ${JSON.stringify(instructions)}\n`);
    const selection = join(f.directory, "selection.json");
    await writeFile(selection, JSON.stringify({ requested: "inherit", source: "caller", caller: runtime.owner(), native: observed, expected: observed, workerVersion: "19.4.9" }));
    const script = fileURLToPath(new URL("./capture-policy.ts", import.meta.url));
    const argv = ["--repository", f.repository, "--id", "TASK-1", "--receipt", "submit-start", "--phase", "submit", "--agent", "omp", "--selection", selection];
    const captured = await run(script, argv);
    expect(captured.stderr).toBe("");
    expect(captured.code).toBe(0);
    const metadata = JSON.parse(captured.stdout);
    const path = join(f.repository, metadata.ref);
    const bytes = await readFile(path);
    const policy = JSON.parse(bytes.toString());
    expect(policy).toMatchObject({ schemaVersion: "worktree-launch-policy/v1", caller: runtime.owner(), requested_selector: "inherit", selected_agent: "omp", native_target: observed, instructions });
    expect(metadata.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(metadata.bytes).toBe(bytes.byteLength);
    expect((await run(script, argv)).code).not.toBe(0);
    expect(await readFile(path)).toEqual(bytes);
  } finally { await runtime.close(); }
}, 120_000);

test.each(["policy", "check", "state", "authorization", "capture"] as const)("owning %s validation blocks actual history and next publication", async target => {
  const f = await generatedFixture();
  const runId = "00000000-0000-4000-8000-000000000001";
  f.phase.session.run_id = runId;
  await writeFile(f.delivery.file, JSON.stringify({ ...JSON.parse(await readFile(f.delivery.file, "utf8")), runId }));
  const a = await delegatedArtifacts(f, "submit");
  const authorization = await a.artifact("authorization", {
    schemaVersion: "worktree-finish-authorization/v1", workflow_id: "TASK-1", phase_start: "submit-start",
    source: a.source, repository_common_dir: execFileSync("git", ["-C", f.repository, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim(),
    allow_source_removal: true, authorization: "Explicit fixture approval",
  });
  const started = await f.publish(a.start, { ...a.outcome, finish_authorization_ref: authorization.ref, inputs: [a.policy, authorization] }, true);
  expect(started.stderr).toBe("");
  expect(started.code).toBe(0);
  const phase = { ...f.phase, receipt_id: "submit-result", parent_receipt: "submit-start", phase: "submit", source: a.source };
  const outcome = { status: "blocked", launch_policy_ref: a.policy.ref, worker_model_ref: a.worker.ref, finish_authorization_ref: authorization.ref, inputs: [a.policy, a.worker, authorization], outputs: [] };
  const published = await f.publish(phase, outcome);
  expect(published.stderr).toBe("");
  expect(published.code).toBe(0);
  const deliveryBytes = await readFile(f.delivery.target);
  const eventPaths = ["start-0001", "submit-start", "submit-result"].map(id => join(f.workflow.path, "events", id + ".yaml"));
  const eventBytes = await Promise.all(eventPaths.map(path => readFile(path, "utf8")));
  const start = Bun.YAML.parse(eventBytes[1]);
  const result = Bun.YAML.parse(eventBytes[2]);
  const originals = {
    policy: JSON.parse(await readFile(join(f.repository, a.policy.ref), "utf8")),
    check: JSON.parse(await readFile(join(f.repository, a.worker.ref), "utf8")),
    authorization: JSON.parse(await readFile(join(f.repository, authorization.ref), "utf8")),
  };
  const ticket: TicketRecord = { id: "TASK-1", title: "Validate receipt", ref: "tracker/tickets/TASK-1.md", backend: "local-markdown", status: "claimed", blockedBy: [], body: "" };
  const context: SharedAgentContext = {
    repositoryRoot: f.repository, origin: "https://github.com/example/fixture.git", canonicalOrigin: "github.com/example/fixture", slug: "fixture",
    root: f.repository, sharedRoot: f.repository, candidateSharedRoot: join(f.directory, "shared"), alignmentRoot: f.repository, storage: "repository", mode: "repository",
    layout: { tracker: "tracker", tickets: "tracker/tickets", initiatives: "tracker/initiatives", sources: "sources" },
    routes: { alignment: { adapter: "markdown", store: "repository" }, tickets: { adapter: "local-markdown", store: "repository" }, initiatives: { adapter: "markdown", store: "repository" }, workflows: { adapter: "files", store: "repository" }, evidence: { adapter: "files", inherits: "workflows" }, sources: { adapter: "files", inherits: "alignment" } },
  };
  const observe: Exec = async (command, args, cwd) => {
    expect(args.some(arg => ["push", "merge", "create", "remove"].includes(arg))).toBe(false);
    if (command === "wt") return { code: 0, stdout: "[]" };
    if (command.endsWith("/muxer-subagents/scripts/router.ts")) return { code: 1, stdout: "No live fixture worker" };
    if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
    const child = Bun.spawnSync([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
    return { code: child.exitCode, stdout: new TextDecoder().decode(child.exitCode ? child.stderr : child.stdout) };
  };
  const control = await loadTicketWorkflow(context, ticket, observe);
  expect(control.error).toBeUndefined();
  expect(control.inspection?.historyValid).toBe(true);
  expect(recoveryDecision(ticket, { tickets: [ticket] }, control)).toMatchObject({ action: "submit", mode: "reconcile" });
  const next = { ...a.start, receipt_id: "next-fix", phase: "fix", parent_receipt: "submit-result" };
  const mutations: [string, (value: typeof originals) => void][] = target === "capture" ? [
    ["missing capture", value => { delete value.policy.captured_at; }],
    ["malformed capture", value => { value.policy.captured_at = "not-a-timestamp"; }],
    ["invalid calendar date", value => { value.policy.captured_at = "2026-02-30T00:00:00Z"; }],
    ["after phase start", value => { value.policy.captured_at = new Date(Date.parse(start.created_at) + 1).toISOString(); }],
    ["after result", value => { value.policy.captured_at = "2099-01-01T00:00:00Z"; }],
    ["after worker boundary", value => { value.check.state.capturedAt = Date.parse(value.policy.captured_at) - 1; }],
  ] : [
    ["mixed identity", value => { (target === "state" ? value.check.state : value[target]).schema = "unexpected/v999"; }],
    ["unknown identity", value => { (target === "state" ? value.check.state : value[target]).schemaVersion = "unexpected/v999"; }],
    ["missing identity", value => { delete (target === "state" ? value.check.state : value[target]).schemaVersion; }],
    ["invalid owning content", value => {
      if (target === "policy") delete value.policy.instructions;
      else if (target === "check") delete value.check.state;
      else if (target === "state") value.check.state.channel = "unknown-channel";
      else delete value.authorization.authorization;
    }],
  ];
  for (const [name, mutate] of mutations) {
    const value = structuredClone(originals);
    mutate(value);
    const policy = await a.artifact("changed-policy", value.policy);
    const worker = await a.artifact("changed-worker", value.check);
    const approval = await a.artifact("changed-authorization", value.authorization);
    const changedStart = Bun.YAML.stringify({ ...start, launch_policy_ref: policy.ref, finish_authorization_ref: approval.ref, inputs: [policy, approval] });
    const changedResult = Bun.YAML.stringify({ ...result, launch_policy_ref: policy.ref, worker_model_ref: worker.ref, finish_authorization_ref: approval.ref, inputs: [policy, worker, approval] });
    await writeFile(eventPaths[1], changedStart);
    await writeFile(eventPaths[2], changedResult);
    const history = await loadTicketWorkflow(context, ticket, observe);
    expect(history.inspection?.historyValid, name).toBe(false);
    expect(history.diagnostics, name).toContainEqual(expect.objectContaining({ code: "invalid_phase_evidence", severity: "error" }));
    expect(recoveryDecision(ticket, { tickets: [ticket] }, history).mode, name).toBe("blocked");
    const rejected = await f.publish(next, { status: "started", inputs: [], outputs: [] }, true);
    expect(rejected.code, name).not.toBe(0);
    expect(rejected.stderr, name).toContain("invalid_phase_evidence");
    expect(await Bun.file(join(f.workflow.path, "events/next-fix.yaml")).exists()).toBe(false);
    expect(await Promise.all(eventPaths.map(path => readFile(path, "utf8")))).toEqual([eventBytes[0], changedStart, changedResult]);
    expect(await readFile(f.delivery.target)).toEqual(deliveryBytes);
  }
  for (let i = 0; i < eventPaths.length; i++) await writeFile(eventPaths[i], eventBytes[i]);
  expect((await loadTicketWorkflow(context, ticket, observe)).inspection?.historyValid).toBe(true);
  const continued = await f.publish(next, { status: "started", inputs: [], outputs: [] }, true);
  expect(continued.stderr).toBe("");
  expect(continued.code).toBe(0);
  expect(await Promise.all(eventPaths.map(path => readFile(path, "utf8")))).toEqual(eventBytes);
}, 120_000);
