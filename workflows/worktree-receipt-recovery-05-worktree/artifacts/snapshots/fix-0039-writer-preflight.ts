import { readFile } from "node:fs/promises";
import { generateReceipt } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context";
import { inspectPhaseEvidence } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence";
import { receiptParentIssues } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics";
const repository = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles";
const ref = "workflows/worktree-receipt-recovery-05-worktree";
const target = { root: repository, path: `${repository}/${ref}`, ref, store: "repository" };
const phase: Record<string, unknown> = JSON.parse(await readFile("/tmp/fix-0039-worker-authorized-context.json", "utf8"));
const outcome: Record<string, unknown> = JSON.parse(await readFile("/tmp/fix-0039-final-outcome.json", "utf8"));
const ancestors: Record<string, unknown>[] = [];
let id = phase.parent_receipt;
while (typeof id === "string") {
  const receipt: Record<string, unknown> = Bun.YAML.parse(await readFile(`${target.path}/events/${id}.yaml`, "utf8"));
  ancestors.push(receipt); id = receipt.parent_receipt;
}
const exec = async (command: string, args: string[]) => {
  const child = Bun.spawnSync([command, ...args], { stdout: "pipe", stderr: "pipe" });
  return { code: child.exitCode, stdout: new TextDecoder().decode(child.stdout) };
};
const inspected = Bun.spawnSync([`${repository}/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.ts`, "tracker/tickets/worktree-receipt-recovery-05-worktree.md", "--json"], { cwd: repository, stdout: "pipe", stderr: "pipe" });
if (inspected.exitCode !== 0) throw new Error(new TextDecoder().decode(inspected.stderr));
const history = JSON.parse(new TextDecoder().decode(inspected.stdout));
if (history.workflow.inspection.historyValid !== true) throw new Error("Owning inspector did not validate the effective append-only history");
const rawErrors = ancestors.slice(0, -1).flatMap((child, index) => receiptParentIssues(child, ancestors[index + 1]).filter(issue => issue.severity === "error").map(issue => ({ child: child.receipt_id, parent: ancestors[index + 1]!.receipt_id, code: issue.code })));
const receipt = await generateReceipt(phase, outcome, repository, target, ancestors[0], exec, { runId: "637c7fca-ff26-401b-9049-adda6ec088b0", operationId: "906539cb-ecd2-4729-b060-8e4de8cc1331" }, ancestors);
const diagnostics = await inspectPhaseEvidence([receipt, ...ancestors].map(fields => ({ ref: String(fields.receipt_id), fields })), target, repository, exec);
if (diagnostics.length) throw new Error(JSON.stringify(diagnostics));
console.log(JSON.stringify({ source_commit: receipt.source_commit, source_tree: receipt.source_tree, effective_history_valid: true, raw_repaired_relationships: rawErrors, phase_evidence_errors: diagnostics, event_written: false, transport_written: false }, null, 2));
