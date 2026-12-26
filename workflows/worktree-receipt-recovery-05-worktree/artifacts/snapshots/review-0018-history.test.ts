import { afterEach, expect, test } from "bun:test";
import { chmod, lstat, mkdtemp, mkdir, readFile, readdir, readlink, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Exec, SharedAgentContext } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib";
import { resolveSharedContext } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib";
import { locateSource, pathExists, recoverSource } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery";
import type { RecoveredSource, SourceRecoveryPermission } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery";
import { applyRepair, planRepair, repairPlanHash } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair";
import { inspectTicket } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect";

type RecoveryFixture = {
 fields: Record<string, unknown> & { ticket_ref: string; source_commit: string; source_tree: string };
 ref: string; context: SharedAgentContext; base: string; original: string;
};
const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const exec: Exec = async (command, args, cwd) => {
 const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
 const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
 return { code, stdout: code ? `${stdout}\n${stderr}` : stdout };
};
async function run(command: string, args: string[], cwd?: string) {
 const result = await exec(command, args, cwd);
 if (result.code) throw new Error(result.stdout);
 return result.stdout.trim();
}
const permission: SourceRecoveryPermission = { authorization: "Operator verified inactive owners and reservations and approves retained source recovery", ownership: "inactive", uncommitted: "none" };
async function fixture() {
 const root = await mkdtemp(join(tmpdir(), "source-recovery-")); roots.push(root);
 const base = join(root, "repo"), source = join(root, "historical-parent/original"), recovered = join(root, "recovered");
 await run("git", ["init", "-q", "-b", "main", base]);
 await run("git", ["-C", base, "config", "user.name", "Fixture"]);
 await run("git", ["-C", base, "config", "user.email", "fixture@example.invalid"]);
 await run("git", ["-C", base, "remote", "add", "origin", `https://github.com/example/${root.split("/").at(-1)}.git`]);
 await mkdir(join(base, "docs/agents"), { recursive: true });
 await mkdir(join(base, "tracker/tickets"), { recursive: true });
 await writeFile(join(base, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\n---\n");
 await writeFile(join(base, "tracker/tickets/T-1.md"), "---\nid: T-1\ntitle: Recover source\nwork_status: claimed\nblocked_by: []\n---\n");
 await writeFile(join(base, "payload.txt"), "committed source\n");
 await run("git", ["-C", base, "add", "."]);
 await run("git", ["-C", base, "commit", "-qm", "Initial source"]);
 await run("wt", ["--config-set", `worktree-path=${JSON.stringify(source)}`, "switch", "--create", "feature/T-1", "--no-cd", "--no-hooks"], base);
 const commit = await run("git", ["-C", source, "rev-parse", "HEAD"]), tree = await run("git", ["-C", source, "rev-parse", "HEAD^{tree}"]);
 const ref = "workflows/T-1/events/start-1.json";
 const fields = { schemaVersion: "worktree-receipt/v4", receipt_id: "start-1", workflow_id: "T-1", phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null, repository: base, worktree: source, workspace_path: source, source_branch: "feature/T-1", base_branch: "main", source_commit: commit, source_tree: tree, created_at: "2026-10-01T00:00:00Z", muxer: "herdr-app", pane_id: "fixture", session_id: "fixture-session", agent: "omp", ticket: { backend: "local-markdown", id: "T-1", ref: "tracker/tickets/T-1.md" }, ticket_ref: "tracker/tickets/T-1.md", workflow: { root: base, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [] };
 await mkdir(join(base, "workflows/T-1/events"), { recursive: true });
 const original = JSON.stringify(fields); await writeFile(join(base, ref), original);
 const context = await resolveSharedContext(exec, base); if (!context || context.error) throw new Error(context?.error ?? "No context");
 const remove = () => run("wt", ["remove", "feature/T-1", "--no-delete-branch", "--no-hooks", "--foreground"], base);
 const move = () => run("wt", ["--config-set", `worktree-path=${JSON.stringify(recovered)}`, "step", "relocate", "feature/T-1"], base);
 return { root, base, source, recovered, fields, ref, original, context, move, remove };
}

async function appendRecovery(f: RecoveryFixture, recovery: RecoveredSource) {
 const request = { ticket_ref: f.fields.ticket_ref, targets: [{ ref: f.ref, ...recovery }] };
 const plan = await planRepair(request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const receipt = { ...f.fields, worktree: recovery.source_path, workspace_path: recovery.source_path, receipt_id: "repair-2", parent_receipt: "start-1", event: "operator-approval", status: "approved", attempt: 0, created_at: "2026-10-02T00:00:00Z", inputs: [{ kind: "receipt", ref: f.ref }], outputs: [{ kind: "receipt", ref: "workflows/T-1/events/repair-2.yaml" }] };
 await applyRepair(plan, { authorization: permission.authorization, plan_sha256: repairPlanHash(plan), receipt }, f.context, exec);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
 const inspected = await inspectTicket(f.fields.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.inspection?.source).toMatchObject({ state: "available", path: recovery.source_path, branch: "feature/T-1", commit: f.fields.source_commit, tree: f.fields.source_tree });
 expect(inspected.decision).toMatchObject({ action: "start", mode: "takeover" });
 return inspected;
}


test.each(["unreadable-symlink", "non-directory-parent"] as const)("approved recovered history after %s old-path reuse", async kind => {
 const f = await fixture(); await f.remove();
 const recovered = await recoverSource(f.fields, f.base, permission, exec, f.recovered);
 await appendRecovery(f, recovered);
 const holder = await readFile(join(f.base, "workflows/T-1/events/repair-2.yaml"), "utf8");
 const locked = join(f.root, "locked");
 if (kind === "unreadable-symlink") {
  await mkdir(locked); await writeFile(join(locked, "keep.txt"), "unrelated owner data\n");
  await symlink(join(locked, "source"), f.source); await chmod(locked, 0);
 } else { await rm(join(f.root, "historical-parent"), {recursive:true}); await writeFile(join(f.root, "historical-parent"), "unrelated owner data\n"); }
 try {
  const inspected = await inspectTicket(f.fields.ticket_ref, exec, f.base);
  console.log(JSON.stringify({kind,historyValid:inspected.workflow.inspection?.historyValid,errors:inspected.workflow.error,diagnostics:inspected.workflow.inspection?.diagnostics,source:inspected.workflow.inspection?.source}));
  expect(inspected.workflow.inspection?.historyValid).toBe(false);
  expect(await readFile(join(f.recovered, "payload.txt"), "utf8")).toBe("committed source\n");
  expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
  expect(await readFile(join(f.base, "workflows/T-1/events/repair-2.yaml"), "utf8")).toBe(holder);
 } finally { if(kind === "unreadable-symlink") await chmod(locked, 0o700); }
});
