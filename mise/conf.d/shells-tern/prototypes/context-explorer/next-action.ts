import { realpath } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import { resolveContextRecord, resolveSharedContext, type Exec } from "../../../devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib";
import { inspectTicket } from "../../../devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect";
import type { RecoveryDecision } from "../../../devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery";
import { projectReceipts, type ReceiptRow } from "./receipts";

export type Selection = { kind: string; id: string; path: string };
export type NextAction = { command?: string; reason: string; receipts?: ReceiptRow[]; receiptError?: string };

export function recommendation(record: Selection, decision?: RecoveryDecision): NextAction {
  if (record.kind === "TASK") {
    if (!decision) throw new Error("Ticket inspection did not return a decision.");
    const executable = decision.action && ["begin", "retry", "reconcile", "takeover"].includes(decision.mode);
    return { ...(executable ? { command: `/skill:worktree ${decision.action} ${record.id}` } : {}), reason: decision.reason };
  }
  const commands: Record<string, string> = {
    IDEA: `/skill:grilling idea ${record.id}`,
    INIT: `/skill:worktree goal ${record.id}`,
    RESEARCH: `/skill:research review ${record.path}`,
    ADR: `/skill:domain-modeling review ${record.path}`,
  };
  return { command: commands[record.kind], reason: commands[record.kind] ? "Copy into a new agent session in this repository." : "No skill action is available for this record type." };
}

const exec: Exec = async (command, args, cwd) => {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, timeout: 10_000 });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout: code === 0 ? stdout : `${stdout}\n${stderr}`, code };
};

export async function ticketRelativePath(root: string, file: string): Promise<string> {
  const [ticketRoot, selectedFile] = await Promise.all([realpath(root), realpath(file)]);
  const path = relative(ticketRoot, selectedFile).split("\\").join("/");
  if (isAbsolute(path) || path === ".." || path.startsWith("../")) {
    throw new Error("The selected ticket is outside the configured ticket collection.");
  }
  return path;
}

async function load(record: Selection, cwd: string): Promise<NextAction> {
  if (record.kind !== "TASK") return recommendation(record);
  const context = await resolveSharedContext(exec, cwd);
  if (!context || context.error) throw new Error(context?.error || "Repository context is unavailable.");
  const tickets = await resolveContextRecord(context, { kind: "tickets" });
  if (!tickets.path) throw new Error("Ticket storage is not file-backed.");
  const path = await ticketRelativePath(tickets.path, record.path);
  const result = await inspectTicket(`${tickets.ref}/${path}`, exec, cwd);
  return { ...recommendation({ ...record, id: result.ticket.id }, result.decision), ...projectReceipts(result.workflow) };
}

if (import.meta.main) {
  try {
    const [kind, id, path, cwd] = process.argv.slice(2);
    if (!kind || !id || !path || !cwd) throw new Error("Usage: next-action.ts <kind> <id> <path> <repository-directory>");
    console.log(JSON.stringify(await load({ kind, id, path }, cwd)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
