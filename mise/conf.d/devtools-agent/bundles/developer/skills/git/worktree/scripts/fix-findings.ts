import { isDeepStrictEqual } from "node:util";
import type { WorkflowReceipt } from "./model";
import { readPhaseArtifact } from "./phase-evidence";

type Fields = Record<string, unknown>;
export type FindingReview = Pick<WorkflowReceipt, "id" | "ref" | "verdict" | "sourceCommit" | "sourceTree" | "sourceBranch" | "outputs" | "fields">;
export interface FixSelection {
  review_ref: string;
  review_verdict: "SUCCESS" | "FAILURE";
  source_commit: string;
  source_tree: string;
  source_branch: string;
  selected_finding_ids: string[];
  optional_finding_ids: string[];
  unselected_finding_ids: string[];
  authorization: string | null;
  consumed_refs: string[];
}

function record(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Fix selection requires an object");
  return value as Fields;
}
function ids(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some(id => typeof id !== "string" || !id.trim() || id !== id.trim()) || new Set(value).size !== value.length) throw new Error(`${label} requires unique finding IDs`);
  return value as string[];
}

export type FindingClassification = "blocking" | "non-blocking" | "unknown";

// Priority measures impact; explicit review roles and SUCCESS establish blocking status.
export function classifyFinding(review: Pick<FindingReview, "verdict" | "fields">, finding: Fields, explicitlyOptional = false): FindingClassification {
  const blocking = review.fields.blocking_finding_ids == null ? [] : ids(review.fields.blocking_finding_ids, "Blocking findings");
  const optional = review.fields.non_blocking_finding_ids == null ? [] : ids(review.fields.non_blocking_finding_ids, "Non-blocking findings");
  if (blocking.some(id => optional.includes(id))) throw new Error("Review finding classification must cover each finding exactly once");
  const severity = String(finding.severity).toLowerCase();
  const isBlocking = blocking.includes(String(finding.id)) || finding.blocking === true || finding.non_blocking === false || severity === "blocking";
  const isOptional = explicitlyOptional || optional.includes(String(finding.id)) || finding.blocking === false || finding.non_blocking === true
    || /^(?:non[-_ ]?blocking|advisory|suggestion|nit(?:pick)?)$/.test(severity);
  if (isBlocking && isOptional) throw new Error("Review finding has contradictory blocking classifications");
  if (isBlocking) return "blocking";
  if (isOptional || review.verdict === "SUCCESS") return "non-blocking";
  return "unknown";
}

// Unknown blocking status needs review evidence, not a priority-based fixer guess.
export function classifiedFindings(review: FindingReview): { blocking: string[]; optional: string[] } {
  const findings = review.fields.findings;
  if (!Array.isArray(findings)) throw new Error("Review has no usable finding metadata");
  const all = ids(findings.map(value => record(value).id), "Review findings");
  const explicit = review.fields.blocking_finding_ids != null || review.fields.non_blocking_finding_ids != null;
  const blocking = explicit ? ids(review.fields.blocking_finding_ids ?? [], "Blocking findings") : [];
  const optional = explicit ? ids(review.fields.non_blocking_finding_ids ?? [], "Non-blocking findings") : [];
  if (explicit) {
    if (blocking.some(id => optional.includes(id)) || [...blocking, ...optional].some(id => !all.includes(id)) || blocking.length + optional.length !== all.length) throw new Error("Review finding classification must cover each finding exactly once");
    for (const value of findings) classifyFinding(review, record(value));
  } else {
    for (const value of findings) {
      const finding = record(value), classification = classifyFinding(review, finding);
      if (classification === "blocking") blocking.push(String(finding.id));
      else if (classification === "non-blocking") optional.push(String(finding.id));
      else throw new Error(`Review finding ${finding.id} has an unclassified blocking status`);
    }
  }
  if (review.verdict === "SUCCESS" && blocking.length) throw new Error("Successful review contains blocking findings");
  return { blocking, optional };
}

export function hasClassifiedFindings(review: FindingReview): boolean {
  try { classifiedFindings(review); return true; }
  catch { return false; }
}

export function hasOptionalFindings(review: FindingReview): boolean {
  try { return classifiedFindings(review).optional.length > 0; }
  catch { return false; }
}

export function selectFixFindings(review: FindingReview, request?: unknown): FixSelection {
  if (review.verdict !== "SUCCESS" && review.verdict !== "FAILURE") throw new Error("Fix requires a persisted review verdict");
  const { blocking, optional } = classifiedFindings(review);
  const bound = request == null ? undefined : record(request);
  if (bound && (bound.review_ref !== review.ref || bound.source_commit !== review.sourceCommit || bound.source_tree !== review.sourceTree || bound.source_branch !== review.sourceBranch)) throw new Error("Fix selection differs from the consumed review or source");
  const requested = bound ? ids(bound.selected_finding_ids, "Fix selection") : [];
  const all = [...blocking, ...optional];
  if (requested.some(id => !all.includes(id))) throw new Error("Fix selection contains unknown findings");
  const selectedOptional = requested.filter(id => optional.includes(id));
  const authorization = typeof bound?.authorization === "string" && bound.authorization.trim() ? bound.authorization : null;
  if ((review.verdict === "SUCCESS" || selectedOptional.length > 0) && !authorization) throw new Error("Non-blocking findings require explicit user authorization bound to selected IDs");
  const selected = [...new Set([...blocking, ...requested])];
  if (!selected.length) throw new Error("Fix selection must not be an empty no-op");
  if (bound && requested.length === 0) throw new Error("Fix selection must not be empty");
  const consumed = [...new Set([review.ref, ...review.outputs, ...referenceEntries(review.fields).map(entry => String(entry.ref))])];
  return {
    review_ref: review.ref, review_verdict: review.verdict,
    source_commit: review.sourceCommit, source_tree: review.sourceTree, source_branch: review.sourceBranch,
    selected_finding_ids: selected, optional_finding_ids: selectedOptional,
    unselected_finding_ids: all.filter(id => !selected.includes(id)), authorization, consumed_refs: consumed,
  };
}

export function retainedFixSelection(review: FindingReview, value: unknown): FixSelection | undefined {
  try {
    const selected = selectFixFindings(review, value);
    return isDeepStrictEqual(selected, value) ? selected : undefined;
  } catch { return undefined; }
}

export function priorFixSelection(review: FindingReview, latest: Pick<WorkflowReceipt, "id" | "phase" | "parentReceipt" | "fields"> | undefined, receipts: readonly Pick<WorkflowReceipt, "id" | "phase" | "parentReceipt" | "fields">[]): FixSelection | undefined {
  const byId = new Map(receipts.map(receipt => [receipt.id, receipt]));
  const seen = new Set<string>();
  let current = latest;
  while (current && !seen.has(current.id) && current.phase.toLowerCase().replace(/[-_](?:phase[-_])?(?:start|result|complete)$/, "") === "fix") {
    seen.add(current.id);
    if (current.fields.fix_selection != null) return retainedFixSelection(review, current.fields.fix_selection);
    current = current.parentReceipt ? byId.get(current.parentReceipt) : undefined;
  }
}

export async function loadFixReview(review: FindingReview, workflow: Fields): Promise<FindingReview> {
  if (review.fields.findings_ref == null) return review;
  const artifact = await readPhaseArtifact(review.fields, "findings_ref", workflow);
  if (artifact.source_commit !== review.sourceCommit || artifact.source_tree !== review.sourceTree) throw new Error("Finding artifact differs from reviewed source");
  return { ...review, fields: { ...review.fields, findings: artifact.findings } };
}

export function fixSelectionOutcome(selection: FixSelection): Fields {
  return { fix_selection: selection, consumed_review_receipts: [selection.review_ref], unselected_finding_ids: selection.unselected_finding_ids };
}

export function fixSelectionInputs(review: FindingReview, existing: unknown[]): unknown[] {
  const entries = [{ kind: "receipt", ref: review.ref }, ...referenceEntries(review.fields), ...existing];
  return entries.filter((entry, index) => entries.findIndex(candidate => record(candidate).ref === record(entry).ref) === index);
}

function referenceEntries(fields: Fields): Fields[] {
  return [...(Array.isArray(fields.inputs) ? fields.inputs : []), ...(Array.isArray(fields.outputs) ? fields.outputs : [])].map(record).filter(entry => typeof entry.ref === "string");
}

export function validateFixResult(result: Fields, start: Fields): void {
  const selection = record(start.fix_selection) as unknown as FixSelection;
  if (!isDeepStrictEqual(result.fix_selection, selection) || !isDeepStrictEqual(result.consumed_review_receipts, [selection.review_ref]) || !isDeepStrictEqual(result.unselected_finding_ids, selection.unselected_finding_ids)) throw new Error("Fix result must preserve the authorized selection and consumed review");
  const startInputs = referenceEntries(start), resultInputs = referenceEntries(result);
  for (const ref of selection.consumed_refs) {
    const original = startInputs.find(entry => entry.ref === ref);
    if (!original || !resultInputs.some(entry => isDeepStrictEqual(entry, original))) throw new Error("Fix result dropped or changed consumed review evidence");
  }
  const resolved = ids(result.resolved_finding_ids, "Resolved findings"), unresolved = ids(result.unresolved_finding_ids, "Unresolved findings");
  if (resolved.some(id => unresolved.includes(id)) || [...resolved, ...unresolved].some(id => !selection.selected_finding_ids.includes(id)) || resolved.length + unresolved.length !== selection.selected_finding_ids.length) throw new Error("Fix result must partition selected findings into resolved and unresolved IDs");
  if (result.status === "completed" && unresolved.length) throw new Error("Completed fix still has unresolved selected findings");
}
