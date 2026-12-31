// Approved equivalence preserves current authority; changed meaning never reuses old consent.
import Ajv from "ajv@^8.17.1";
import { createHash, randomUUID } from "node:crypto";
import { parseDocument } from "yaml@^2.8.1";
import schema from "../references/contracts/corrections-v1.json";

type Concept = Record<string, unknown> & { id: string; text: string; meaning_revision?: unknown };
type Confirmation = { approved: true; question: string; answer: { text: string; source: string } };
type State = { text: string; revision: string | null };
type Change = { concept_id: string; before: State; after: State; meaning_changed: boolean; coverage_changed: boolean; explanation: string };
export type Correction = { id: string; basis_sha256: string; analysis: { adjustment: string; intent_comparison: string; classification: "accuracy" | "changed-meaning" }; changes: Change[]; question: string; confirmation?: Confirmation };
export type Corrections = { schemaVersion: "tracker-corrections/v1"; proposals: Correction[] };
const validator = new Ajv({ allErrors: true, ownProperties: true }).compile(schema);
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("Unknown correction request field");
}
function text(value: unknown): value is string { return typeof value === "string" && !!value.trim(); }
function state(concept: Concept): State {
  if (concept.meaning_revision !== undefined && !text(concept.meaning_revision)) throw new Error("Invalid concept meaning revision");
  return { text: concept.text, revision: concept.meaning_revision as string | undefined ?? null };
}

export function correctionHistory(value: unknown): Corrections {
  if (value === undefined) return { schemaVersion: "tracker-corrections/v1", proposals: [] };
  if (!validator(value)) throw new Error("Invalid tracker-corrections/v1 metadata");
  const history = value as Corrections;
  const ids = new Set<string>();
  for (const proposal of history.proposals) {
    if (ids.has(proposal.id)) throw new Error("Duplicate correction proposal identity");
    ids.add(proposal.id);
    const selected = new Set<string>();
    for (const change of proposal.changes) {
      if (selected.has(change.concept_id)) throw new Error("Duplicate correction concept identity");
      selected.add(change.concept_id);
      const invalidates = change.meaning_changed || change.coverage_changed;
      if (invalidates ? change.after.revision === change.before.revision || !change.after.revision : change.after.revision !== change.before.revision) throw new Error("Correction revision must match the approved meaning and coverage decision");
      if (!invalidates && change.after.text === change.before.text) throw new Error("A correction must change wording, meaning, or coverage");
      if (proposal.analysis.classification === "accuracy" && invalidates) throw new Error("An accuracy correction preserves both meaning and coverage");
    }
    if (proposal.analysis.classification === "changed-meaning" && !proposal.changes.some(change => change.meaning_changed || change.coverage_changed)) throw new Error("Disclose the affected meaning or coverage");
    if (proposal.confirmation && proposal.confirmation.question !== proposal.question) throw new Error("Correction approval must answer its exact persisted question");
  }
  return history;
}

// The approved chain, not matching spelling, determines semantic equivalence.
export function meaningState(concept: Concept, value?: unknown): State {
  const history = correctionHistory(value);
  let current = state(concept);
  for (let index = history.proposals.length - 1; index >= 0; index--) {
    const proposal = history.proposals[index]!;
    if (!proposal.confirmation) continue;
    const change = proposal.changes.find(item => item.concept_id === concept.id && item.after.text === current.text && item.after.revision === current.revision);
    if (!change) continue;
    if (change.meaning_changed || change.coverage_changed) break;
    current = change.before;
  }
  return current;
}

function basis(source: string): string {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Idea requires frontmatter");
  const document = parseDocument(match[1]);
  if (document.errors.length) throw new Error("Invalid idea YAML");
  document.delete("corrections");
  return createHash("sha256").update(`${document.toString()}\0${source.slice(match[0].length)}`).digest("hex");
}

export function proposeCorrection(current: { source: string; record: { concepts: Concept[]; corrections?: unknown } }, request: unknown): { proposal?: Correction; recommendation: string; fields?: Record<string, unknown> } {
  const input = object(request);
  keys(input, ["expected_sha256", "analysis", "changes"]);
  const analysis = object(input.analysis);
  keys(analysis, ["adjustment", "intent_comparison", "classification"]);
  if (!text(analysis.adjustment) || !text(analysis.intent_comparison)) throw new Error("Compare the proposed adjustment with original stated intent and current confirmed concepts");
  if (analysis.classification === "new-intent") return { recommendation: "new-idea" };
  if (!["accuracy", "changed-meaning"].includes(String(analysis.classification))) throw new Error("Classify accuracy, changed-meaning, or new-intent before recommending a correction");
  if (!Array.isArray(input.changes) || !input.changes.length) throw new Error("Propose affected stable concept IDs and meaning/coverage consequences");
  const changes: Change[] = input.changes.map(value => {
    const change = object(value);
    keys(change, ["concept_id", "text", "meaning_changed", "coverage_changed", "explanation"]);
    const concept = current.record.concepts.find(item => item.id === change.concept_id);
    if (!concept || !text(change.text) || !text(change.explanation) || typeof change.meaning_changed !== "boolean" || typeof change.coverage_changed !== "boolean") throw new Error("Disclose each current concept, wording, explanation, and both meaning/coverage decisions");
    const before = state(concept);
    return { concept_id: concept.id, before, after: { text: change.text, revision: change.meaning_changed || change.coverage_changed ? randomUUID() : before.revision }, meaning_changed: change.meaning_changed, coverage_changed: change.coverage_changed, explanation: change.explanation };
  });
  const proposal: Correction = { id: randomUUID(), basis_sha256: basis(current.source), analysis: analysis as Correction["analysis"], changes, question: "" };
  proposal.question = `Approve correction ${proposal.id}: ${JSON.stringify({ analysis, changes })}? Unchanged meaning and coverage retain current confirmations; changed meaning or questioned coverage require new grilling and coverage for only those IDs.`;
  const history = structuredClone(correctionHistory(current.record.corrections));
  history.proposals.push(proposal);
  correctionHistory(history);
  return { proposal, recommendation: "correction", fields: { corrections: history } };
}

export function applyCorrection(current: { source: string; record: { concepts: Concept[]; corrections?: unknown; conversion?: unknown } }, request: unknown): { proposal: Correction; fields: Record<string, unknown> } {
  const input = object(request);
  keys(input, ["expected_sha256", "proposal_id", "confirmation"]);
  const history = structuredClone(correctionHistory(current.record.corrections));
  const proposal = history.proposals.find(item => item.id === input.proposal_id);
  if (!proposal || proposal.confirmation) throw new Error("Approve one exact persisted, unapproved correction proposal");
  if (basis(current.source) !== proposal.basis_sha256) throw new Error("Correction proposal is stale; analyze current intent and propose again before approval");
  proposal.confirmation = object(input.confirmation) as Confirmation;
  correctionHistory(history);
  const otherAnswers = [
    ...history.proposals.filter(item => item.id !== proposal.id).map(item => item.confirmation?.answer.source),
    ...((current.record.conversion as { proposals?: { confirmation?: Confirmation }[] } | undefined)?.proposals ?? []).map(item => item.confirmation?.answer.source),
  ];
  if (otherAnswers.includes(proposal.confirmation.answer.source)) throw new Error("Correction requires a new current user answer, not prior correction or coverage consent");
  const concepts = current.record.concepts.map(concept => {
    const change = proposal.changes.find(item => item.concept_id === concept.id);
    if (!change) return concept;
    const before = state(concept);
    if (before.text !== change.before.text || before.revision !== change.before.revision) throw new Error("Correction concept changed since the proposal");
    return { ...concept, text: change.after.text, ...(change.after.revision ? { meaning_revision: change.after.revision } : {}) };
  });
  return { proposal, fields: { concepts, corrections: history } };
}
