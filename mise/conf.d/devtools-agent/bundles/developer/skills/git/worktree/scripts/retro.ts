#!/usr/bin/env -S mise x -- bun --install=fallback
// Inventories immutable findings; current validity remains an evidence-backed agent decision.
import { createHash } from "node:crypto";
import { lstat } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import { resolveContextRecord, resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { validateRelativePath, validateStorePath } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/layout";
import { isCompleted, recordKind } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";
import { Ajv } from "../../../../../agent-core/schema-validator";
import { DocumentReadSession } from "./document-cache";
import { receiptEvent, receiptPhase } from "./recovery";
import { classifyFinding, type FindingClassification } from "./fix-findings";
import { validateReceiptArtifacts } from "./receipt-size";
import { loadExplorerSnapshot, loadTicketWorkflow } from "./workflow";
import definition from "../references/contracts/retro-v1.json";

type Fields = Record<string, unknown>;
type Gap = { ref: string; code: string; message: string };
type Artifact = {
  ref: string; path?: string; recordedSha256: string | null; observedSha256?: string;
  bytes?: number; mediaType?: string; state: "verified" | "observed-unbound" | "unavailable";
  details: "structured" | "agent-inspection" | "unavailable";
};
type Finding = {
  key: string; ticketId: string; ticketRef: string; reviewId: string; reviewRef: string;
  findingId: string | null; ordinal: number; historicalSeverity: string | null;
  historicalBlocking: "non-blocking" | "unknown"; historical: Fields;
  artifactRefs: string[]; fixClaims: { receiptId: string; receiptRef: string; claim: "resolved" | "unresolved" }[];
};
type Review = {
  ticketId: string; ticketRef: string; id: string; ref: string; verdict: string;
  sourceCommit: string; sourceTree: string; currentSource: "same" | "different" | "unknown";
  artifacts: Artifact[]; findingKeys: string[]; excludedBlocking: number; enumeration: "complete" | "unknown";
};
export interface RetroInventory {
  schemaVersion: "worktree-retro/v1";
  initiative: { id: string; ref: string; title: string } | null;
  requestedInitiative: string;
  instructions: string;
  repository: { path: string; commit: string | null; tree: string | null; dirtyStatus: string | null; dirtyScope: string[]; stable: boolean };
  coverage: { state: "complete" | "partial"; memberCount: number; completedCount: number; excludedIncompleteCount: number; reviewedCompletedCount: number; reviewCount: number; empty: boolean };
  tickets: { id: string; ref: string; status: string; included: boolean }[];
  reviews: Review[];
  findings: Finding[];
  gaps: Gap[];
  assessmentRequired: true;
}
const { $schema: _dialect, ...schema } = definition;
const ajv = new Ajv({ allErrors: true, strict: false, ownProperties: true });
const validInventory = ajv.compile<RetroInventory>(schema);

/** Validates inventory structure and internal references, not finding validity or severity. */
export function validateRetroInventory(value: unknown): asserts value is RetroInventory {
  if (!validInventory(value)) throw new Error(`Invalid retrospective inventory: ${ajv.errorsText(validInventory.errors)}`);
  const result = value;
  const keys = new Set(result.findings.map(finding => finding.key));
  if (keys.size !== result.findings.length || result.reviews.some(review => review.findingKeys.some(key => !keys.has(key)))) throw new Error("Retrospective finding keys must be unique and referenced by an inventoried review.");
  if (result.coverage.state === "complete" && result.gaps.length) throw new Error("A retrospective with gaps cannot claim complete coverage.");
}

/** Uses the canonical tracker owner; never authorizes a phase or mutates a record. */
export async function collectRetro(initiativeId: string, instructions: string, exec: Exec, repository = process.cwd()): Promise<RetroInventory> {
  const context = await resolveSharedContext(exec, repository);
  if (!context) throw new Error("Retrospective requires a repository with a canonical origin and configured tracker.");
  return loadRetro(context, initiativeId, instructions, exec);
}

export async function loadRetro(context: SharedAgentContext, initiativeId: string, instructions: string, exec: Exec): Promise<RetroInventory> {
  const result: RetroInventory = {
    schemaVersion: "worktree-retro/v1", initiative: null, requestedInitiative: initiativeId, instructions,
    repository: { path: context.repositoryRoot, commit: null, tree: null, dirtyStatus: null, dirtyScope: [], stable: false },
    coverage: { state: "complete", memberCount: 0, completedCount: 0, excludedIncompleteCount: 0, reviewedCompletedCount: 0, reviewCount: 0, empty: true },
    tickets: [], reviews: [], findings: [], gaps: [], assessmentRequired: true,
  };
  const gap = (ref: string, code: string, message: string): void => { result.gaps.push({ ref, code, message }); };
  const finish = (): RetroInventory => {
    result.coverage.reviewCount = result.reviews.length;
    result.coverage.empty = result.coverage.completedCount === 0;
    result.coverage.state = result.gaps.length ? "partial" : "complete";
    validateRetroInventory(result);
    return result;
  };
  try {
    const observation = await observeRepository(context.repositoryRoot, exec);
    Object.assign(result.repository, observation);
  } catch (error) { gap(context.repositoryRoot, "current-source-unavailable", message(error)); }
  let snapshot;
  try {
    const diagnostics: { ref: string; error: string }[] = [];
    snapshot = await loadExplorerSnapshot(context, exec, undefined, diagnostics);
    for (const diagnostic of diagnostics) gap(diagnostic.ref, "tracker-record", diagnostic.error);
  } catch (error) {
    gap(initiativeId, "tracker-unavailable", message(error));
    return finish();
  }
  const matches = snapshot.initiatives.filter(item => !item.group && (item.id === initiativeId || item.ref === initiativeId));
  if (matches.length !== 1) {
    gap(initiativeId, "initiative-unresolved", "Expected exactly one canonical initiative ID or reference in the tracker owner snapshot.");
    return finish();
  }
  const initiative = matches[0]!;
  result.initiative = { id: initiative.id, ref: initiative.ref, title: initiative.title };
  result.coverage.memberCount = initiative.ticketIds.length;
  const sessions: DocumentReadSession[] = [];
  for (const id of [...initiative.ticketIds].sort()) {
    const members = snapshot.tickets.filter(ticket => ticket.id === id);
    if (members.length !== 1) { gap(initiative.ref, "member-unavailable", `Member ${id} has no unique canonical ticket record.`); continue; }
    const ticket = members[0]!;
    const included = isCompleted(ticket);
    result.tickets.push({ id, ref: ticket.ref, status: ticket.status, included });
    if (!included) { result.coverage.excludedIncompleteCount++; continue; }
    result.coverage.completedCount++;
    if (recordKind(ticket) !== "ticket") { gap(ticket.ref, "unsupported-member", "Completed member is not an executable workflow ticket."); continue; }
    const workflow = await loadTicketWorkflow(context, ticket, exec, { mode: "coordination" });
    if (workflow.error) gap(ticket.ref, "workflow-history", workflow.error);
    for (const event of workflow.events ?? []) if (event.error) gap(event.ref, "receipt-record", event.error);
    const attempts = workflow.receipts.filter(receipt => receiptPhase(receipt) === "review" && receiptEvent(receipt) === "phase-result");
    const reviews = attempts.filter(receipt => receipt.verdict === "SUCCESS" || receipt.verdict === "FAILURE")
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.ref.localeCompare(right.ref));
    for (const attempt of attempts) if (!reviews.includes(attempt)) gap(attempt.ref, "unusable-review-attempt", "Historical review result has no usable verdict; inspect its retained evidence.");
    if (!reviews.length) { gap(ticket.ref, "no-review-history", "Completed ticket has no readable completed review results; findings coverage is unknown."); continue; }
    result.coverage.reviewedCompletedCount++;
    let record;
    try { record = await resolveContextRecord(context, { kind: "workflow", id: ticket.backend === "github" ? `GH-${id}` : id }); }
    catch (error) { gap(ticket.ref, "workflow-route", message(error)); continue; }
    const session = new DocumentReadSession(context, exec);
    sessions.push(session);
    for (const receipt of reviews) {
      const review: Review = {
        ticketId: id, ticketRef: ticket.ref, id: receipt.id, ref: receipt.ref, verdict: receipt.verdict!, sourceCommit: receipt.sourceCommit, sourceTree: receipt.sourceTree,
        currentSource: result.repository.commit === null ? "unknown" : receipt.sourceCommit === result.repository.commit && receipt.sourceTree === result.repository.tree && result.repository.dirtyStatus === "" ? "same" : "different",
        artifacts: [], findingKeys: [], excludedBlocking: 0, enumeration: "complete",
      };
      result.reviews.push(review);
      if (receipt.status === "blocked" || receipt.status === "started" || receipt.fields.result_missing === true) {
        review.enumeration = "unknown";
        gap(receipt.ref, "incomplete-review-attempt", "Historical review evidence is incomplete; findings remain candidates for agent inspection.");
      }
      const references = [...array(receipt.fields.inputs), ...array(receipt.fields.outputs)].filter(isFields);
      const artifactRefs = new Set<string>();
      for (const entry of array(receipt.fields.outputs).filter(isFields)) if (typeof entry.ref === "string" && (/(?:^|\/)artifacts\/reviews\//.test(entry.ref) || ["review", "review-artifact", "review_artifact"].includes(String(entry.kind)))) artifactRefs.add(entry.ref);
      const manifests = new Set([receipt.fields.findings_ref].filter((value): value is string => typeof value === "string"));
      for (const ref of manifests) artifactRefs.add(ref);
      const rows: { value: unknown; explicit: boolean; artifactRef?: string }[] = [];
      let indexed = false;
      for (const key of ["findings", "non_blocking_findings", "optional_findings"]) {
        if (receipt.fields[key] == null) continue;
        if (!Array.isArray(receipt.fields[key])) { gap(receipt.ref, "unstructured-findings", `${key} is historical prose; inspect the retained receipt and review artifact.`); review.enumeration = "unknown"; continue; }
        indexed = true;
        for (const value of receipt.fields[key] as unknown[]) rows.push({ value, explicit: key !== "findings" });
      }
      for (const row of rows) if (isFields(row.value) && typeof row.value.ref === "string") artifactRefs.add(row.value.ref.split("#")[0]!);
      if (!artifactRefs.size) {
        review.enumeration = "unknown";
        gap(receipt.ref, "no-review-artifact", "Historical review has no referenced artifact; full finding evidence is unavailable.");
      }
      for (const ref of [...artifactRefs].sort()) {
        const entry = references.find(entry => entry.ref === ref) ?? { ref };
        const artifact: Artifact = { ref, recordedSha256: typeof entry.sha256 === "string" ? entry.sha256 : null, state: "unavailable", details: "unavailable" };
        review.artifacts.push(artifact);
        try {
          if (!record.path || !record.root) throw new Error("Workflow artifact route is not file-backed.");
          const prefix = record.ref + "/";
          const suffix = ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;
          validateRelativePath(suffix, "Review artifact path");
          if (!suffix.startsWith("artifacts/")) throw new Error("Review artifact must be under the resolved workflow artifacts directory.");
          await validateStorePath(record.root, relative(record.root, join(record.path, suffix)));
          // Store containment also permits internal symlinks; retrospectives reject aliases entirely.
          let path = record.root;
          for (const part of relative(record.root, join(record.path, suffix)).split("/")) {
            path = join(path, part);
            if ((await lstat(path)).isSymbolicLink()) throw new Error("Review artifact path must not contain a symlink.");
          }
          const errors = await session.captureAll([{ file: path, root: record.root }]);
          if (errors.has(path)) throw errors.get(path);
          const bytes = await Bun.file(path).bytes();
          const observedSha256 = createHash("sha256").update(bytes).digest("hex");
          if (observedSha256 !== session.digest(path)) throw new Error("Review artifact changed during reading.");
          const bound = artifact.recordedSha256 !== null;
          await validateReceiptArtifacts({ schemaVersion: "worktree-receipt/v4", inputs: [{ kind: "artifact", ref, sha256: bound ? entry.sha256 : observedSha256, bytes: bound ? entry.bytes : bytes.byteLength, media_type: typeof entry.media_type === "string" ? entry.media_type : "application/octet-stream" }], outputs: [] }, record);
          Object.assign(artifact, { path, observedSha256, bytes: bytes.byteLength, mediaType: typeof entry.media_type === "string" ? entry.media_type : "application/octet-stream", state: bound ? "verified" : "observed-unbound", details: "agent-inspection" });
          if (!bound) gap(ref, "legacy-unbound-artifact", "Historical artifact has no recorded checksum; observed bytes are pinned but historical authenticity is unknown.");
          if (manifests.has(ref)) {
            let value: unknown;
            if (extname(path) === ".json") value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
            else value = (await session.read(path, record.root)).fields;
            if (isFields(value) && (value.source_commit != null || value.source_tree != null)) {
              if (value.source_commit !== receipt.sourceCommit || value.source_tree !== receipt.sourceTree) throw new Error("Finding manifest differs from reviewed source.");
            } else {
              review.enumeration = "unknown";
              gap(ref, "findings-source-unbound", "Historical finding manifest has no source identity; inspect its provenance before current-code correlation.");
            }
            const findings = Array.isArray(value) ? value : isFields(value) ? value.findings : undefined;
            if (Array.isArray(findings)) {
              artifact.details = "structured";
              indexed = true;
              for (const value of findings) rows.push({ value, explicit: false, artifactRef: ref });
            } else { review.enumeration = "unknown"; gap(ref, "unstructured-findings", "Finding manifest has no supported findings array; retain this artifact for agent inspection."); }
          }
        } catch (error) { gap(ref, "artifact-unavailable", message(error)); review.enumeration = "unknown"; }
      }
      if (!indexed) { review.enumeration = "unknown"; gap(receipt.ref, "unknown-finding-coverage", "No structured historical finding index; inspect retained review prose before claiming no findings."); }
      for (const [ordinal, row] of rows.entries()) {
        if (!isFields(row.value)) { review.enumeration = "unknown"; gap(receipt.ref, "unstructured-finding", `Finding ${ordinal} is not structured metadata; inspect the retained historical receipt/artifact.`); continue; }
        const historical = row.value;
        let blocking: FindingClassification = "unknown";
        try { blocking = classifyFinding(receipt, historical, row.explicit); }
        catch (error) { gap(receipt.ref, "ambiguous-historical-blocking", message(error)); }
        if (blocking === "blocking") { review.excludedBlocking++; continue; }
        const finding: Finding = {
          key: JSON.stringify([ticket.ref, receipt.ref, ordinal]), ticketId: id, ticketRef: ticket.ref, reviewId: receipt.id, reviewRef: receipt.ref,
          findingId: typeof historical.id === "string" ? historical.id : null, ordinal,
          historicalSeverity: typeof historical.severity === "string" ? historical.severity : null,
          historicalBlocking: blocking, historical, artifactRefs: [...new Set([row.artifactRef, typeof historical.ref === "string" ? historical.ref : undefined].filter((value): value is string => Boolean(value)))], fixClaims: [],
        };
        if (blocking === "unknown") gap(receipt.ref, "unknown-historical-blocking", `Finding ${finding.findingId ?? ordinal} has no explicit non-blocking classification; agent inspection is required.`);
        for (const fix of workflow.receipts.filter(candidate => receiptPhase(candidate) === "fix" && receiptEvent(candidate) === "phase-result" && candidate.createdAt > receipt.createdAt)) {
          // Correlate only explicitly named review IDs. A bare finding ID is not globally unique.
          if (!array(fix.fields.consumed_review_receipts).some(value => value === receipt.id || value === receipt.ref)) continue;
          for (const [key, claim] of [["resolved_finding_ids", "resolved"], ["unresolved_finding_ids", "unresolved"]] as const) {
            if (finding.findingId !== null && array(fix.fields[key]).includes(finding.findingId)) finding.fixClaims.push({ receiptId: fix.id, receiptRef: fix.ref, claim });
          }
        }
        result.findings.push(finding);
        review.findingKeys.push(finding.key);
      }
    }
  }
  for (const session of sessions) {
    try { await session.validate(); }
    catch (error) { gap(initiative.ref, "artifacts-changed-during-read", message(error)); }
  }
  try {
    const after = await observeRepository(context.repositoryRoot, exec);
    result.repository.stable = after.commit === result.repository.commit && after.tree === result.repository.tree && after.dirtyStatus === result.repository.dirtyStatus;
    if (!result.repository.stable) gap(context.repositoryRoot, "current-source-changed", "Repository identity or dirty scope changed during collection; repeat before code correlation.");
  } catch (error) { gap(context.repositoryRoot, "current-source-unavailable", message(error)); }
  return finish();
}

async function observeRepository(repository: string, exec: Exec): Promise<{ commit: string; tree: string; dirtyStatus: string; dirtyScope: string[] }> {
  const objects = await exec("git", ["--no-optional-locks", "-C", repository, "rev-parse", "HEAD^{commit}", "HEAD^{tree}"]);
  const status = await exec("git", ["--no-optional-locks", "-C", repository, "status", "--porcelain=v1", "-z", "--untracked-files=all"]);
  const [commit, tree] = objects.stdout.trim().split("\n");
  if (objects.code || status.code || !commit || !tree || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(tree)) throw new Error("Cannot pin the current repository commit, tree and dirty-scope observation.");
  const entries = status.stdout.split("\0");
  const paths = new Set<string>();
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]!;
    if (!entry) continue;
    paths.add(entry.slice(3));
    if (/^[RC]|^.[RC]/.test(entry)) { const old = entries[++index]; if (old) paths.add(old); }
  }
  return { commit, tree, dirtyStatus: status.stdout, dirtyScope: [...paths].sort() };
}
function isFields(value: unknown): value is Fields { return value !== null && typeof value === "object" && !Array.isArray(value); }
function array(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function message(error: unknown): string { return error instanceof Error ? error.message : String(error); }

export async function runRetroCommand(initiativeId: string, instructions = "", json = false, repository = process.cwd()): Promise<void> {
  const exec: Exec = async (command, args, cwd) => {
    const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
    const timer = setTimeout(() => child.kill("SIGTERM"), 30_000);
    try {
      const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
      return { stdout: code ? `${stdout}\n${stderr}` : stdout, code };
    } finally { clearTimeout(timer); }
  };
  const inventory = await collectRetro(initiativeId, instructions, exec, resolve(repository));
  if (json) console.log(JSON.stringify(inventory, null, 2));
  else {
    console.log(`# Retrospective inventory: ${inventory.initiative?.id ?? initiativeId}\n\n${inventory.coverage.completedCount}/${inventory.coverage.memberCount} completed members; ${inventory.coverage.excludedIncompleteCount} incomplete members excluded. ${inventory.reviews.length} historical reviews; ${inventory.findings.length} non-blocking or unclassified findings. Coverage: ${inventory.coverage.state}.`);
    if (inventory.coverage.empty) console.log("\nNo completed tickets were available. This is an empty inventory, not proof that no issues exist.");
    console.log("\nCurrent validity is unassessed. Follow references/playbooks/retro.md for the evidence-backed Markdown report. Use --json for complete source references and checksums.");
    for (const gap of inventory.gaps) console.log(`\nGap [${gap.code}] ${gap.ref}: ${gap.message}`);
  }
  if (inventory.coverage.state === "partial") process.exitCode = 1;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const repositoryIndex = args.indexOf("--repository");
  let repository = process.cwd();
  if (repositoryIndex !== -1) {
    if (!args[repositoryIndex + 1]) throw new Error("--repository requires an absolute or relative repository path.");
    repository = args[repositoryIndex + 1]!;
    args.splice(repositoryIndex, 2);
  }
  const values = args.filter(arg => arg !== "--json");
  if (!values[0] || values[0].startsWith("-")) throw new Error("Usage: retro.ts <initiative-id> [extra instructions] [--json] [--repository <path>]");
  await runRetroCommand(values[0], values.slice(1).join(" "), json, repository);
}
