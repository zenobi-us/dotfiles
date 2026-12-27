import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { recoveryDecision } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery";
import type { TicketWorkflow } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/model";
import type { TicketRecord } from "../../../../mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/model";
import { inspectReceiptDiagnostics } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics";
import { inspectPhaseEvidence } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence";
import { validateReceipt } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-validation";
import { validateReceiptContract } from "../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-contract";

const repository = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const retained: { workflow: TicketWorkflow; ticket: TicketRecord } = JSON.parse(await readFile(new URL("./review-0036-inspection.json", import.meta.url), "utf8"));
for (const row of retained.workflow.receipts) { validateReceiptContract(row.fields); validateReceipt(row.fields); }
const exec = async (command: string, args: string[], cwd?: string) => {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, stdout: code ? stdout + stderr : stdout };
};
const ticket = retained.ticket;
const snapshot = { tickets: [ticket, ...ticket.blockedBy.map((id: string) => ({ id, status: "completed" }))] };
const ref = "workflows/worktree-receipt-recovery-05-worktree";
const target = { root: repository, path: `${repository}/${ref}`, ref };
const beforeReview = () => {
  const state = structuredClone(retained.workflow);
  state.receipts = state.receipts.filter(row => row.id !== "review-start-0036");
  if (!state.inspection) throw new Error("Missing retained inspection");
  state.inspection.ownership = "inactive";
  delete state.inspection.worker;
  delete state.inspection.finishState;
  delete state.inspection.finishError;
  return state;
};
const observations: unknown[] = [];
for (const missingStart of [false, true]) {
  const state = beforeReview();
  const start = state.receipts.find(row => row.id === "finish-start-0032")!;
  const result = state.receipts.find(row => row.id === "finish-result-feb46e8b-5f76-4af1-b58b-96d52a502fcf")!;
  const completion = state.receipts.find(row => row.id === "finish-complete-0034")!;
  for (const row of [start, result, completion]) {
    for (const key of ["authorized_operation_id", "delegation_contract", "run_id", "operation_id", "launch_policy_ref", "worker_model_ref", "finish_authorization_ref"]) delete row.fields[key];
    const inputs = row.fields.inputs;
    if (!Array.isArray(inputs)) throw new Error("Missing retained input list");
    row.fields.inputs = inputs.filter((entry: unknown) => {
      if (!entry || typeof entry !== "object" || !("ref" in entry) || typeof entry.ref !== "string") throw new Error("Invalid retained input");
      return !/launch-policy-|worker-model-|worker-shutdown-|finish-authorization-/.test(entry.ref);
    });
  }
  completion.fields.worker_shutdown_ref = "not-a-shutdown-artifact.json";
  if (missingStart) {
    result.parentReceipt = start.parentReceipt;
    result.fields.parent_receipt = start.parentReceipt;
    const parent = state.receipts.find(row => row.id === start.parentReceipt)!;
    result.fields.attempt = parent.fields.attempt;
    completion.fields.attempt = parent.fields.attempt;
    state.receipts = state.receipts.filter(row => row.id !== start.id);
  }
  for (const row of state.receipts) { validateReceiptContract(row.fields); validateReceipt(row.fields); }
  const entries = state.receipts.map(row => ({ ref: row.ref, fields: row.fields }));
  const diagnostics = [
    ...await inspectReceiptDiagnostics(entries, repository, exec),
    ...await inspectPhaseEvidence(entries, target, repository, exec),
  ];
  const errors = diagnostics.filter(row => row.severity === "error");
  if (errors.length) throw new Error(JSON.stringify(errors));
  state.inspection.historyValid = true;
  const decision = recoveryDecision(ticket, snapshot, state);
  if (decision.action !== "review" || decision.mode !== "begin") throw new Error(`Unexpected decision ${JSON.stringify(decision)}`);
  observations.push({ case: missingStart ? "missing delegated start and unverified shutdown" : "unmarked v4 and unverified shutdown", validation_errors: errors, decision });
}
const uncertain = beforeReview();
uncertain.inspection.finishState = "integration_uncertain";
const decision = recoveryDecision(ticket, snapshot, uncertain);
if (decision.action !== "review" || decision.mode !== "begin") throw new Error(`Unexpected uncertainty decision ${JSON.stringify(decision)}`);
observations.push({ case: "explicit integration uncertainty", finishState: uncertain.inspection.finishState, decision });
console.log(JSON.stringify({ source_modified: false, workflow_mutated: false, observations }, null, 2));
