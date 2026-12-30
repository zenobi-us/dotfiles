// Checks actual public results and sealed original bytes; it creates no consent or records.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const evidence = process.argv[2];
const fixture = process.argv[3];
if (!evidence || !fixture) throw new Error("Pass evidence and isolated fixture paths");
const read = (name: string) => JSON.parse(readFileSync(path.join(evidence, name), "utf8"));
const idea = (name: string) => read(name).ideas[0];
const before = idea("real-source-before.json");
const accuracy = idea("real-accuracy-applied.json");
const challenged = idea("real-challenge-applied.json");
const grilled = idea("real-after-current-grilling.json");
const restored = idea("real-final-read.json");
assert.deepEqual(before.counts, { covered: 2, total: 2 });
assert.equal(before.status, "done");
assert.deepEqual(accuracy.counts, before.counts);
assert.equal(accuracy.status, "done");
assert.deepEqual(challenged.counts, { covered: 1, total: 2 });
assert.equal(challenged.status, "open");
assert.deepEqual(grilled.counts, challenged.counts);
assert.equal(grilled.status, "open", "New grilling alone must not restore old coverage");
assert.deepEqual(restored.counts, before.counts);
assert.equal(restored.status, "done");
const concept = (record: typeof before, id: string) => record.record.concepts.find((item: { id: string }) => item.id === id);
for (const current of [accuracy, challenged, grilled, restored]) {
  assert.equal(current.ref, before.ref);
  assert.equal(current.record.original, before.record.original);
  assert.deepEqual(current.record.concepts.map((item: { id: string }) => item.id), ["retention", "reopening"]);
  assert.deepEqual(concept(current, "reopening"), concept(before, "reopening"));
  assert.deepEqual(current.record.conversion.proposals[0], before.record.conversion.proposals[0]);
}
const originalStatus = read("real-accuracy-grilling-status.json");
assert.equal(originalStatus.grilling_ready, true);
const challengeStatus = read("real-challenge-grilling-status.json");
assert.equal(challengeStatus.grilling_ready, false);
assert.equal(challengeStatus.concepts[0].completed_grilling, false);
assert.equal(challengeStatus.concepts[1].completed_grilling, true);
assert.notEqual(challengeStatus.concepts[0].meaning, originalStatus.concepts[0].meaning);
assert.equal(challengeStatus.concepts[1].meaning, originalStatus.concepts[1].meaning);
const finalStatus = read("real-final-grilling-status.json");
assert.equal(finalStatus.grilling_ready, true);
assert.equal(finalStatus.concepts[0].meaning, challengeStatus.concepts[0].meaning);
const approvalAnswer = (name: string, field: string) => read(name).details.answers.find((answer: { name: string }) => answer.name === field).answer;
assert.equal(accuracy.record.corrections.proposals[0].confirmation.answer.text, approvalAnswer("real-accuracy-user-answer.json", "decision"));
assert.equal(challenged.record.corrections.proposals[1].confirmation.answer.text, approvalAnswer("real-coverage-challenge-user-answer.json", "decision"));
const newInterview = read("real-current-retention-final-read.json").exploration.record;
assert.deepEqual(newInterview.selection.concepts.map((item: { id: string }) => item.id), ["retention"]);
assert.equal(newInterview.turns[0].answer.text, approvalAnswer("real-current-retention-user-answer.json", "retention_answer"));
assert.equal(newInterview.conclusions[0].confirmation.answer.text, approvalAnswer("real-current-retention-confirmation-answer.json", "retention_confirmation"));
assert.equal(newInterview.status, "confirmed");
assert.equal(concept(challenged, "retention").evidence_links[0].label, "NEEDS CLARIFICATION");
assert.equal(concept(restored, "retention").evidence_links[0].label, "CLARIFIED");
assert.equal(concept(restored, "retention").evidence_links[0].grilling_results.length, 2);
assert.deepEqual(concept(restored, "retention").grilling_confirmations[0], concept(before, "retention").grilling_confirmations[0]);
const newCoverage = restored.record.conversion.proposals.at(-1);
assert.deepEqual(newCoverage.mappings.map((mapping: { concept_id: string }) => mapping.concept_id), ["retention"]);
assert.equal(newCoverage.mappings[0].meaning, finalStatus.concepts[0].meaning);
assert.equal(newCoverage.confirmation.answer.text, approvalAnswer("real-current-coverage-user-answer.json", "coverage_confirmation"));
const originalDestination = before.record.conversion.proposals[0].mappings[0].destinations[0];
assert.equal(newCoverage.mappings[0].destinations[0].ref, originalDestination.ref);
assert.equal(newCoverage.mappings[0].destinations[0].sha256, originalDestination.sha256, "No destination was silently edited");
const newIntent = read("real-new-intent-recommendation.json");
assert.equal(newIntent.recommendation, "new-idea");
assert.equal(newIntent.persisted, false);
assert.equal(newIntent.changes, null);
assert.equal(newIntent.ideas[0].sha256, idea("real-coverage-challenge-proposed.json").sha256);
assert.deepEqual(read("real-after-recommendation-list.json").ideas.map((item: { id: string }) => item.id), ["manual-notes"]);
for (const ref of [
  "tracker/explorations/manual-notes/retention-confirmed-4.md",
  "tracker/explorations/manual-notes/reopening-confirmed-4.md",
  "tracker/explorations/manual-notes/retention-research.md",
  originalDestination.ref,
]) {
  const sealed = spawnSync("tar", ["-xOf", path.join(evidence, "real-original.tar"), `fixture/${ref}`]);
  assert.equal(sealed.status, 0);
  const current = readFileSync(path.join(fixture, ref));
  assert.equal(createHash("sha256").update(current).digest("hex"), createHash("sha256").update(sealed.stdout).digest("hex"), `Preserve original bytes: ${ref}`);
}
const freshList = read("real-final-list.json");
assert.deepEqual(freshList.ideas.map((item: { id: string; status: string }) => [item.id, item.status]), [["manual-notes", "done"]]);
console.log(JSON.stringify({ status: "passed", original: before.record.original, canonical_idea: before.ref, canonical_destination: originalDestination.ref, transitions: ["done 2/2", "done 2/2 after approved accuracy", "open 1/2 after selective coverage challenge", "open 1/2 after only affected current grilling", "done 2/2 after genuine current coverage confirmation"], preserved_original_record_bytes: true, unaffected_interview_repeated: false, fixture_publication: "local-only; no upstream push", new_intent_capture: false }, null, 2));
