import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { captureSquashMapping, isSquashRecoveryApproval, validateSquashMapping, validateRequest, validateLiveAttestation } from "./squash-recovery";
import type { SquashRecoveryPlan, SquashRecoveryRequest } from "./squash-recovery";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const exec: Exec = async (command, args, cwd) => {
 const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
 const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
 return { code, stdout: code ? `${stdout}\n${stderr}` : stdout };
};
async function run(args: string[]): Promise<string> { const result = await exec("git", args); if (result.code) throw new Error(result.stdout); return result.stdout.trim(); }
async function fixture(conflict = false) {
 const root = await mkdtemp(join(tmpdir(), "squash-mapping-")); roots.push(root);
 const repository = join(root, "repo"); const continuation = join(root, "continuation");
 await run(["init", "-q", "-b", "main", repository]);
 const git = (args: string[]) => run(["-C", repository, ...args]);
 await git(["config", "user.name", "Fixture"]); await git(["config", "user.email", "fixture@example.invalid"]);
 await writeFile(join(repository, "policy.txt"), "initial\n"); await git(["add", "."]); await git(["commit", "-qm", "initial"]);
 await git(["switch", "-qc", "historical"]);
 await writeFile(join(repository, "policy.txt"), "historical storage policy\n"); await git(["commit", "-qam", "historical implementation"]);
 const source_commit = await git(["rev-parse", "HEAD"]);
 await git(["switch", "-q", "main"]);
 if (conflict) { await writeFile(join(repository, "policy.txt"), "retained main policy\n"); await git(["commit", "-qam", "main policy"]); }
 await writeFile(join(repository, "policy.txt"), conflict ? "approved main policy plus integration\n" : "historical storage policy\n");
 await git(["commit", "-qam", "squash integration"]);
 const integration_commit = await git(["rev-parse", "HEAD"]);
 await git(["worktree", "add", "-qb", "continue", continuation]);
 const context = { repositoryRoot: repository } as SharedAgentContext;
 const request: SquashRecoveryRequest = { schemaVersion: "worktree-squash-recovery-request/v1", ticket_ref: "tracker/tickets/T-1.md", targets: ["workflows/T-1/events/old.json"], source_commit, integration_commit, target_branch: "main", continuation_worktree: continuation, liveness: { ownership: "inactive", observed_at: new Date(Date.now() - 1000).toISOString(), operator: "isolated fixture operator", evidence: "No external session owns this disposable repository." } };
 return { root, repository, continuation, context, request, git };
}

test("conflicting historical merge retains exact conflict and integration difference bytes", async () => {
 const f = await fixture(true);
 const mapping = await captureSquashMapping(f.request, f.context, exec);
 expect(mapping.integration.merge_result.exit_code).toBe(1);
 const report = Buffer.from(mapping.integration.merge_result.output.content, "base64");
 expect(report.toString()).toContain("CONFLICT");
 expect(createHash("sha256").update(report).digest("hex")).toBe(mapping.integration.merge_result.output.sha256);
 const difference = Buffer.from(mapping.integration.difference.content, "base64");
 expect(difference.toString()).toContain("approved main policy plus integration");
 expect(createHash("sha256").update(difference).digest("hex")).toBe(mapping.integration.difference.sha256);
 await validateSquashMapping({ ...mapping, request: f.request } as SquashRecoveryPlan, f.context, exec, false);
 const forged = structuredClone(mapping); forged.integration.difference.content = "";
 await expect(validateSquashMapping({ ...forged, request: f.request } as SquashRecoveryPlan, f.context, exec, false)).rejects.toThrow("difference");
});

test("retained mapping permits advanced or removed continuation but live approval does not", async () => {
 const f = await fixture();
 const mapping = await captureSquashMapping(f.request, f.context, exec);
 const plan = { ...mapping, request: f.request } as SquashRecoveryPlan;
 await run(["-C", f.continuation, "commit", "--allow-empty", "-qm", "later work"]);
 await validateSquashMapping(plan, f.context, exec, false);
 await expect(validateSquashMapping(plan, f.context, exec, true)).rejects.toThrow("changed");
 await f.git(["worktree", "remove", f.continuation]);
 await validateSquashMapping(plan, f.context, exec, false);
 await expect(validateSquashMapping(plan, f.context, exec, true)).rejects.toThrow();
});

test("target reachability and exact historical source objects are mandatory", async () => {
 const f = await fixture();
 await f.git(["branch", "unrelated", `${f.request.integration_commit}^`]);
 await expect(captureSquashMapping({ ...f.request, target_branch: "unrelated" }, f.context, exec)).rejects.toThrow("Git proof");
 await expect(captureSquashMapping({ ...f.request, source_commit: "a".repeat(40) }, f.context, exec)).rejects.toThrow("Git proof");
});

test("versioned requests require operator liveness attestation and live approval expires", () => {
 const request: SquashRecoveryRequest = { schemaVersion: "worktree-squash-recovery-request/v1", ticket_ref: "tracker/tickets/T-1.md", targets: ["workflows/T-1/events/old.json"], source_commit: "a".repeat(40), integration_commit: "b".repeat(40), target_branch: "main", continuation_worktree: "/isolated-continuation", liveness: { ownership: "inactive", observed_at: "2020-01-01T00:00:00Z", operator: "fixture", evidence: "Fixture operator observed no active session." } };
 expect(() => validateRequest(request)).not.toThrow();
 expect(() => validateLiveAttestation(request)).toThrow("ten minutes");
 expect(() => validateRequest({ ...request, schema: "legacy" } as SquashRecoveryRequest)).toThrow("v1 request");
 expect(() => validateRequest({ ...request, liveness: { ...request.liveness, evidence: "" } })).toThrow("Liveness evidence");
 expect(() => validateRequest({ ...request, source_commit: undefined } as unknown as SquashRecoveryRequest)).toThrow("full Git object IDs");
});

test("syntactic recognition never promotes results or legacy approvals", () => {
 const fields = { schemaVersion: "worktree-receipt/v4", event: "operator-approval", status: "approved", squash_recovery: { plan_ref: "artifact" } };
 expect(isSquashRecoveryApproval(fields)).toBe(true);
 expect(isSquashRecoveryApproval({ ...fields, event: "phase-result" })).toBe(false);
 expect(isSquashRecoveryApproval({ ...fields, status: "completed" })).toBe(false);
 expect(isSquashRecoveryApproval({ ...fields, schemaVersion: "worktree-receipt/v3" })).toBe(false);
 expect(isSquashRecoveryApproval({ ...fields, squash_recovery: [] })).toBe(false);
});
