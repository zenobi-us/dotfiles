import { afterEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { access, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { generateReceipt } from "./phase-context";

const directories: string[] = [];
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))); });
const exec: Exec = async (command, args, cwd) => {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  return { stdout, code };
};

async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "squash-continuation-")));
  directories.push(root);
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "--quiet", "--initial-branch=continue-activation");
  git("-c", "user.name=Tests", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "--allow-empty", "-m", "seed");
  const commit = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
  const ticket = { backend: "local-markdown", id: "TASK-1", ref: "tracker/tickets/TASK-1.md" };
  const workflow = { store: "repository", root, ref: "workflows/TASK-1" };
  const parent = {
    schemaVersion: "worktree-receipt/v4", receipt_id: "squash-recovery-0004", workflow_id: "TASK-1",
    phase: "start", event: "operator-approval", status: "approved", attempt: 0, parent_receipt: "start-complete-0003",
    repository: root, worktree: root, workspace_path: root, source_branch: "continue-activation", base_branch: "main",
    source_commit: commit, source_tree: tree, created_at: "2026-12-09T00:00:00Z",
    ticket, ticket_ref: ticket.ref, workflow, muxer: "tmux", agent: "omp", pane_id: null, session_id: "parent",
    inputs: [], outputs: [], history_repair_authorization: "Approve the exact recovery plan",
    squash_recovery: { plan_ref: "artifacts/snapshots/squash-plan.json", plan_sha256: "a".repeat(64), difference_sha256: "b".repeat(64) },
  };
  const context = {
    schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", receipt_id: "start-0005",
    workflow_id: "TASK-1", event: "phase-start", phase: "start", attempt: 2, parent_receipt: parent.receipt_id,
    ticket, source: { worktree: root, branch: "continue-activation", base_branch: "main", commit, tree },
    session: { muxer: "tmux", agent: "omp", pane_id: null, session_id: "new-parent" },
  };
  const outcome = { status: "started", squash_continuation: parent.receipt_id, inputs: [], outputs: [] };
  return { root, git, parent, context, outcome, workflow, generate: (c = context, o: Record<string, unknown> = outcome) => generateReceipt(c, o, root, workflow, parent, exec) };
}

test("a squash approval starts a new frozen implementation attempt, not a review", async () => {
  const f = await fixture();
  const receipt = await f.generate();
  expect(receipt.phase).toBe("start");
  expect(receipt.event).toBe("phase-start");
  expect(receipt.parent_receipt).toBe(f.parent.receipt_id);
  expect(receipt.source_commit).toBe(f.parent.source_commit);
  expect(receipt.squash_continuation).toBe(f.parent.receipt_id);
  expect(receipt.verdict).toBeUndefined();
});

test("the same source identity cannot bypass the squash continuation marker", async () => {
  const f = await fixture();
  await expect(f.generate(f.context, { status: "started", inputs: [], outputs: [] })).rejects.toThrow("squash_continuation");
  await expect(f.generate(f.context, { ...f.outcome, squash_continuation: "another-approval" })).rejects.toThrow("squash_continuation");
});

for (const phase of ["review", "fix", "finish", "submit"]) {
  test(`a squash approval cannot authorize ${phase} directly`, async () => {
    const f = await fixture();
    await expect(f.generate({ ...f.context, phase })).rejects.toThrow("fresh start");
  });
}

test("continuation requires exact frozen expectations and a clean source", async () => {
  const f = await fixture();
  const { commit: _commit, tree: _tree, ...source } = f.context.source;
  await expect(f.generate({ ...f.context, source } as typeof f.context)).rejects.toThrow("frozen source");
  await writeFile(join(f.root, "partial.txt"), "unfinished work");
  await expect(f.generate()).rejects.toThrow("uncommitted changes");
});

test("continuation rejects source changes after approval", async () => {
  const f = await fixture();
  f.git("-c", "user.name=Tests", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "--allow-empty", "-m", "advance");
  await expect(f.generate()).rejects.toThrow("differs from phase expectations");
});

test("an ordinary parent cannot use the squash marker", async () => {
  const f = await fixture();
  const { squash_recovery: _recovery, ...ordinary } = f.parent;
  await expect(generateReceipt(f.context, f.outcome, f.root, f.workflow, ordinary, exec)).rejects.toThrow("squash_continuation");
});

test("the generic phase writer cannot publish an unvalidated squash approval", async () => {
  const f = await fixture();
  const input = join(f.root, "forged-approval.json");
  await writeFile(input, JSON.stringify({ squash_recovery: f.parent.squash_recovery, status: "approved" }));
  const writer = fileURLToPath(new URL("./write-result.ts", import.meta.url));
  const child = Bun.spawn([writer, "--parent-event", "--repository", f.root, "--input", input], {
    cwd: f.root, stdout: "pipe", stderr: "pipe",
    env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined },
  });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  expect(code).not.toBe(0);
  expect(stderr).toContain("repair.ts squash apply");
  expect(stdout).toBe("");
  await expect(access(join(f.root, "workflows", "TASK-1", "events"))).rejects.toThrow();
});
