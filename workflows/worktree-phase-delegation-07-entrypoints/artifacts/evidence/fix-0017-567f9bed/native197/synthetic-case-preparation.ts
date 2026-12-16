import { mkdir, appendFile, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { generateReceipt } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts";
import { validateReceipt } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-validation.ts";
const repository = process.env.FIXTURE_REPOSITORY ?? (await readFile("/tmp/fix-migration-0017-repository", "utf8")).trim();
const caseId = process.env.FIXTURE_CASE_ID ?? "native-start";
const source = process.env.FIXTURE_SOURCE ?? repository;
const sourceBranch = process.env.FIXTURE_SOURCE_BRANCH ?? "master";
const workflow = { store: "repository", root: repository, ref: `workflows/${caseId}`, path: join(repository, "workflows", caseId) };
const exec = async (command: string, args: string[], cwd = repository) => {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout: code ? stdout + stderr : stdout, code };
};
await mkdir(join(workflow.path, "events"), { recursive: true });
await mkdir(join(workflow.path, "artifacts/reviews"), { recursive: true });
if (!(await readFile(join(repository, ".git/info/exclude"), "utf8")).includes("/workflows/")) await appendFile(join(repository, ".git/info/exclude"), "\n/workflows/\n");
const stage = process.argv[2];
let parent: Record<string, unknown> | undefined = stage === "implementation" ? undefined : JSON.parse(await readFile(join(workflow.path, "fixture-tip.json"), "utf8"));
const records: Record<string, unknown>[] = [];
async function event(id: string, phase: string, event: string, outcome: Record<string, unknown>) {
  const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: caseId, ticket: { backend: "local-markdown", id: caseId, ref: `tracker/tickets/${caseId}.md` }, receipt_id: id, event, phase, attempt: stage === "success" ? 2 : 1, parent_receipt: parent?.receipt_id ?? null, source: { worktree: source, branch: sourceBranch, base_branch: "master", ...(parent ? {commit: parent.source_commit, tree: parent.source_tree} : {}) }, session: { muxer: "tern", agent: "omp", pane_id: "synthetic-precondition-not-worker-evidence", session_id: "synthetic-precondition-not-worker-evidence" } };
  const receipt = await generateReceipt(context, { ...outcome, acceptance_fixture: true, inputs: [], outputs: outcome.outputs ?? [] }, repository, workflow, parent, exec);
  receipt.created_at = new Date().toISOString();
  validateReceipt(receipt);
  await writeFile(join(workflow.path, "events", `${id}.yaml`), Bun.YAML.stringify(receipt), { flag: "wx" });
  records.push(receipt); parent = receipt;
}
if (stage === "implementation") {
  await event("fixture-start", "start", "phase-start", { status: "started" });
  await event("fixture-implementation", "implementation", "phase-result", { status: "completed" });
  await event("fixture-implemented", "start", "phase-complete", { status: "completed" });
} else {
  const verdict = stage === "success" ? "SUCCESS" : "FAILURE";
  const ref = `${workflow.ref}/artifacts/reviews/fixture-${stage}.md`;
  // This is a synthetic UI prerequisite, never evidence of independent review.
  const content = `# Synthetic native acceptance precondition\n\nSource: ${parent!.source_commit}\n\nVerdict: ${verdict}. This fixture supplies action eligibility only. It is not an executed review.\n`;
  const mq = Bun.spawn(["mise", "exec", "--", "mq", "--allow-http-import", "-I", "raw", "-F", "raw", 'import "github.com/harehare/okf.mq" | .'], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  mq.stdin.write(content); mq.stdin.end();
  const body = await new Response(mq.stdout).text();
  if (await mq.exited) throw new Error(await new Response(mq.stderr).text());
  await writeFile(join(repository, ref), body, {flag: "wx"});
  const metadata = { kind: "review", ref, sha256: new Bun.CryptoHasher("sha256").update(body).digest("hex"), bytes: Buffer.byteLength(body), media_type: "text/markdown" };
  await event(`fixture-review-${stage}-start`, "review", "phase-start", { status: "started" });
  await event(`fixture-review-${stage}-result`, "review", "phase-result", { status: "completed", verdict, review_base_commit: parent!.source_commit, changed_scope: [], affected_contracts: ["synthetic-ui-precondition-only"], integration_checks: [{ argv: ["git", "diff", "--check"] }], findings: verdict === "FAILURE" ? [{ id: "FIXTURE", severity: "high", file: "synthetic-precondition", line: 1, ref }] : [], outputs: [metadata] });
  await event(`fixture-review-${stage}-complete`, "review", "phase-complete", { status: "completed" });
}
await writeFile(join(workflow.path, "fixture-tip.json"), JSON.stringify(parent, null, 2));
console.log(JSON.stringify({ stage, records: records.map(row => row.receipt_id), source_commit: parent!.source_commit, source_tree: parent!.source_tree }, null, 2));
