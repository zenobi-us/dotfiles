import type { WorkflowEvent, TicketWorkflow } from "../../../devtools-agent/bundles/developer/skills/git/worktree/scripts/model";
import type { WorkflowReadResult } from "../../../devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow";

export interface ReceiptRow {
  id: string;
  ref: string;
  phase: string;
  event: string;
  status: string;
  verdict?: string;
  createdAt: string;
  date: string;
  time: string;
  attempt?: number;
  summary: string;
  warning?: string;
  agent: string;
  has: string[];
  searchText: string;
  details: string;
}

type WorkflowInput = Pick<TicketWorkflow, "events" | "receipts" | "error"> & Pick<WorkflowReadResult, "diagnostics">;
export interface ReceiptProjection { receipts: ReceiptRow[]; receiptError?: string }
const unavailable = "unavailable";
const text = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value : undefined;
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const escape = (value: string): string => value.replace(/&/g, "&amp;").replace(/\\/g, "\\\\").replace(/([`*_{}\[\]<>#.!|~()+-])/g, "\\$1").replace(/:/g, "&#58;").replace(/@/g, "&#64;").replace(/[\r\n\u2028\u2029]+/g, " ");

function timestamp(value: unknown): string {
  if (typeof value !== "string") return "";
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!parts) return "";
  const [, year, month, day, hour, minute, second] = parts;
  const days = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > days || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return "";
  const millis = Date.parse(value);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : "";
}

function scalar(value: unknown): string {
  if (typeof value === "string") return escape(value || unavailable);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return unavailable;
}

function lines(value: unknown, depth = 0): string[] {
  if (Array.isArray(value)) return value.length ? value.flatMap(item => lines(item, depth)) : ["  ".repeat(depth) + "- unavailable (no recorded entries)"];
  if (!object(value)) return ["  ".repeat(depth) + "- " + scalar(value)];
  const result: string[] = [];
  for (const [key, item] of Object.entries(value)) {
    // Receipt bodies and ancestry are already held by the loader; never duplicate them.
    if (["body", "chain", "ancestors"].includes(key)) continue;
    if (key === "evidence" && object(item)) {
      result.push("  ".repeat(depth) + "- evidence ref: " + scalar(item.ref));
      continue;
    }
    result.push("  ".repeat(depth) + "- " + escape(key) + (object(item) || Array.isArray(item) ? ":" : ": " + scalar(item)));
    if (object(item) || Array.isArray(item)) result.push(...lines(item, depth + 1));
  }
  return result.length ? result : ["  ".repeat(depth) + "- unavailable (no recorded fields)"];
}

const groups: [string, string[]][] = [
  ["Checks", ["checks", "integration_checks", "validation_results"]],
  ["Findings", ["findings", "blocking_findings", "non_blocking_findings"]],
  ["Artifacts", ["artifacts", "inputs", "outputs", "evidence"]],
  ["Source", ["repository", "worktree", "workspace_path", "source_branch", "base_branch", "source_commit", "source_tree", "source_candidate", "changed_files", "changed_scope", "affected_contracts"]],
  ["Provenance", ["agent", "muxer", "pane_id", "session_id", "run_id", "operation_id", "parent_receipt", "workflow", "ticket", "ticket_ref"]],
  ["Publication", ["publication", "checkpoint", "pushed", "ticket_completed", "worktree_removed", "merged_commit", "merged_tree", "integration_method", "pull_request", "pr_url"]],
];
const grouped = new Set(groups.flatMap(([, keys]) => keys));

function details(fields: Record<string, unknown>, ref: string, warning?: string): string {
  const sections = ["## Receipt\n\n- ref: " + escape(ref)];
  if (warning) sections.push("## Warnings\n\n" + escape(warning));
  for (const [title, keys] of groups) {
    const items = keys.filter(key => Object.hasOwn(fields, key));
    if (!items.length && !["Checks", "Findings", "Artifacts"].includes(title)) continue;
    sections.push("## " + title + "\n\n" + (items.length ? items.flatMap(key => key === "evidence" && object(fields[key]) ? ["- evidence ref: " + scalar(fields[key].ref)] : lines({ [key]: fields[key] })).join("\n") : unavailable));
  }
  sections.push("## Recorded fields\n\n" + Object.keys(fields).filter(key => !grouped.has(key) && !["body", "chain", "ancestors"].includes(key)).flatMap(key => lines({ [key]: fields[key] })).join("\n"));
  return sections.join("\n\n");
}

function short(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim().replace(/\s+/g, " ").slice(0, 180) || undefined;
  if (object(value)) return short(value.summary) ?? short(value.message) ?? short(value.reason) ?? short(value.error);
  return undefined;
}

function summary(fields: Record<string, unknown>): string {
  for (const key of ["failure", "failure_reason", "error", "summary", "reason"]) {
    const value = short(fields[key]);
    if (value) return value;
  }
  let checkCount = 0;
  let passedCount = 0;
  for (const key of ["checks", "validation_results", "integration_checks"]) {
    const checks = fields[key];
    if (!Array.isArray(checks)) continue;
    checkCount += checks.length;
    passedCount += checks.filter(check => object(check) && (check.exit_code === 0 || check.exitCode === 0 || check.passed === true)).length;
    const failed = checks.find(check => object(check) && (check.passed === false || check.status === "failed" || check.status === "FAILURE" || typeof check.exit_code === "number" && check.exit_code !== 0 || typeof check.exitCode === "number" && check.exitCode !== 0));
    if (failed) return "Failed check: " + (short(failed) ?? (object(failed) ? short(failed.name) ?? short(failed.command) ?? (Array.isArray(failed.argv) ? failed.argv.filter(arg => typeof arg === "string").join(" ") : undefined) : undefined) ?? unavailable);
  }
  for (const key of ["findings", "checkpoint", "publication"]) {
    const value = fields[key];
    const recorded = short(Array.isArray(value) ? value[0] : value);
    if (recorded) return recorded;
  }
  const parts: string[] = [];
  if (Array.isArray(fields.findings) && fields.findings.length) parts.push(`${fields.findings.length} recorded ${fields.findings.length === 1 ? "finding" : "findings"}`);
  if (checkCount) parts.push(passedCount === checkCount ? `${checkCount} ${checkCount === 1 ? "check" : "checks"} passed` : `${checkCount} recorded ${checkCount === 1 ? "check" : "checks"}`);
  if (parts.length) return parts.join(" · ");
  if (fields.result_missing === true) return "Worker result missing";
  if (fields.pushed === true || fields.ticket_completed === true) return [fields.pushed === true ? "Push recorded" : "", fields.ticket_completed === true ? "Ticket completion recorded" : ""].filter(Boolean).join(" · ");
  return "Summary unavailable";
}

export function projectReceipts(workflow: WorkflowInput): ReceiptProjection {
  const diagnostics = new Map<string, string[]>();
  for (const issue of workflow.diagnostics ?? []) {
    const messages = diagnostics.get(issue.ref) ?? [];
    messages.push(`[${issue.code}] ${issue.message}`);
    diagnostics.set(issue.ref, messages);
  }
  const events: WorkflowEvent[] = workflow.events ?? workflow.receipts.map(receipt => ({ id: receipt.id, ref: receipt.ref, fields: receipt.fields }));
  const rows: ReceiptRow[] = [];
  const represented = new Set<string>();
  const add = (event: WorkflowEvent): void => {
    represented.add(event.ref);
    const fields = event.fields ?? {};
    const warnings = [event.error, ...(diagnostics.get(event.ref) ?? [])].filter((value): value is string => Boolean(value));
    const warning = [...new Set(warnings)].join("\n") || undefined;
    const createdAt = timestamp(fields.created_at);
    const row: ReceiptRow = {
      id: text(fields.receipt_id) ?? unavailable, ref: event.ref,
      phase: text(fields.phase) ?? unavailable, event: text(fields.event) ?? unavailable,
      status: text(fields.status) ?? unavailable, createdAt, date: createdAt.slice(0, 10), time: createdAt.slice(11, 19),
      summary: summary(fields), agent: text(fields.agent) ?? unavailable,
      has: groups.filter(([, keys]) => keys.some(key => fields[key] != null && (!Array.isArray(fields[key]) || fields[key].length > 0))).map(([title]) => title.toLowerCase()),
      searchText: "", details: details(fields, event.ref, warning),
    };
    const verdict = text(fields.verdict);
    if (verdict) row.verdict = verdict;
    if (typeof fields.attempt === "number" && Number.isFinite(fields.attempt)) row.attempt = fields.attempt;
    if (warning) {
      row.warning = warning;
      row.has.push("warning");
    }
    row.searchText = [row.id, row.ref, row.phase, row.event, row.status, verdict, row.createdAt, row.summary, warning, row.agent].filter(Boolean).join(" ").toLowerCase();
    rows.push(row);
  };
  for (const event of events) add(event);
  const historyErrors = [workflow.error, ...[...diagnostics].filter(([ref]) => !represented.has(ref)).flatMap(([, messages]) => messages)].filter((message): message is string => Boolean(message));
  rows.sort((left, right) => {
    if (left.createdAt !== right.createdAt) return left.createdAt ? right.createdAt ? right.createdAt.localeCompare(left.createdAt) : -1 : 1;
    return left.ref < right.ref ? -1 : left.ref > right.ref ? 1 : 0;
  });
  return { receipts: rows, ...(historyErrors.length ? { receiptError: [...new Set(historyErrors)].join("\n") } : {}) };
}
