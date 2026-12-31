import Ajv from "ajv@^8.17.1";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import selectionSchema from "../references/contracts/exploration-selection-v1.json";
import schema from "../references/contracts/exploration-v2.json";
import type { Selection } from "./explorations.ts";
import { meaningState } from "./corrections.ts";

type Answer = { text: string; source: string };
type Conclusion = { concept_id: string; text: string; resolves: { ref: string; exploration_id: string }[]; confirmation?: { approved: true; question: string; answer: Answer } };
export type Grilling = {
  schemaVersion: "tracker-exploration/v2"; id: string; kind: "grilling"; title: string;
  selection: Selection; meanings: Record<string, string>; previous?: { id: string; sha256: string };
  status: "running" | "proposed" | "confirmed" | "interrupted" | "failed"; failure_reason?: string;
  turns: { concept_id: string; question: string; answer?: Answer }[];
  conclusions: Conclusion[]; suggestions: string[];
};
export type MeaningConcept = { id: string; text: string; meaning_revision?: unknown };
const ajv = new Ajv({ allErrors: true, ownProperties: true });
ajv.addSchema(selectionSchema);
const validator = ajv.compile(schema);

export function conceptMeaning(repository: string, ideaId: string, concept: MeaningConcept, corrections?: unknown): string {
  const current = meaningState(concept, corrections);
  return createHash("sha256").update(JSON.stringify([repository, ideaId, concept.id, current.text, current.revision])).digest("hex");
}

export function validateGrilling(value: unknown): asserts value is Grilling {
  if (!validator(value)) throw new Error(`Invalid grilling: ${ajv.errorsText(validator.errors)}`);
  const record = value as Grilling;
  const ids = new Set(record.selection.concepts.map(concept => concept.id));
  if (ids.size !== record.selection.concepts.length || Object.keys(record.meanings).length !== ids.size || [...ids].some(id => !Object.hasOwn(record.meanings, id))) throw new Error("Grilling meanings must match the selected stable concepts");
  let pending = false;
  for (const turn of record.turns) {
    if (!ids.has(turn.concept_id)) throw new Error("Interview questions must target selected concepts");
    if (pending) throw new Error("Answer the pending question before asking another question");
    pending = !turn.answer;
  }
  const concluded = new Set<string>();
  for (const conclusion of record.conclusions) {
    if (!ids.has(conclusion.concept_id) || concluded.has(conclusion.concept_id)) throw new Error("Conclusions must target unique selected concepts");
    concluded.add(conclusion.concept_id);
    if (!record.turns.some(turn => turn.concept_id === conclusion.concept_id && turn.answer)) throw new Error("A conclusion requires an actual interview answer for its concept");
  }
  if (["proposed", "confirmed"].includes(record.status) && (pending || concluded.size !== ids.size)) throw new Error("A proposal requires answered questions and a conclusion for every selected concept");
  if (record.status === "confirmed" && record.conclusions.some(item => !item.confirmation)) throw new Error("Every selected conclusion requires explicit user confirmation");
}

export function assertGrillingTransition(next: Grilling, previous?: Grilling): void {
  if (!previous) {
    if (next.previous || next.status !== "running" || next.conclusions.length || next.turns.length > 1 || next.turns.some(turn => turn.answer)) throw new Error("Start grilling with a running snapshot and at most one unanswered question");
    return;
  }
  if (previous.status === "confirmed" || previous.status === "failed") throw new Error("A terminal interview requires a new attempt");
  const { idea_sha256: _oldHash, ...oldSelection } = previous.selection;
  const { idea_sha256: _newHash, ...newSelection } = next.selection;
  if (!isDeepStrictEqual(oldSelection, newSelection) || !isDeepStrictEqual(previous.meanings, next.meanings)) throw new Error("Resume only the same concept meanings and scope; start a new interview for changed concepts");
  if (!isDeepStrictEqual(next.suggestions.slice(0, previous.suggestions.length), previous.suggestions)) throw new Error("Preserve previous exploration suggestions");
  if (next.turns.length < previous.turns.length || next.turns.length > previous.turns.length + 1) throw new Error("Preserve interview history and ask one question at a time");
  let answered = 0;
  for (let index = 0; index < previous.turns.length; index++) {
    const before = previous.turns[index]!;
    const after = next.turns[index]!;
    if (before.answer) {
      if (!isDeepStrictEqual(before, after)) throw new Error("Preserve actual questions, answers and provenance");
    } else {
      if (after.concept_id !== before.concept_id || after.question !== before.question) throw new Error("Preserve the pending question");
      if (after.answer) answered++;
    }
  }
  if (next.turns.length > previous.turns.length && (answered || next.turns.at(-1)!.answer)) throw new Error("Persist each answer before asking the next question");
  let confirmations = 0;
  for (const conclusion of next.conclusions) {
    const before = previous.conclusions.find(item => item.concept_id === conclusion.concept_id);
    if (conclusion.confirmation) {
      if (before?.confirmation) {
        if (!isDeepStrictEqual(before, conclusion)) throw new Error("Preserve confirmed conclusions and user answers");
      } else {
        const { confirmation: _confirmation, ...proposed } = conclusion;
        if (previous.status !== "proposed" || !isDeepStrictEqual(before, proposed)) throw new Error("Persist the exact proposal before asking for explicit confirmation");
        confirmations++;
      }
    }
  }
  for (const before of previous.conclusions) if (before.confirmation && !next.conclusions.some(item => isDeepStrictEqual(before, item))) throw new Error("Preserve every confirmed conclusion");
  if (confirmations > 1 || (confirmations && (!["proposed", "confirmed"].includes(next.status) || answered || !isDeepStrictEqual(previous.turns, next.turns)))) throw new Error("Record one user confirmation at a time, separately from interview answers");
  if (previous.status === "interrupted" && !["running", "interrupted", "failed"].includes(next.status)) throw new Error("Resume an interrupted interview as running before proposing a resolution");
  if (next.status === "confirmed" && previous.status !== "proposed") throw new Error("A confirmed interview requires a prior proposal");
}
