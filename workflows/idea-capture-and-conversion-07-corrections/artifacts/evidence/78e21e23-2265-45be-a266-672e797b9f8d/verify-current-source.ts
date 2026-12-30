import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const evidence = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-07-corrections/artifacts/evidence/4941d42e-bd6b-4214-bcd5-82edb77f981c";
const currentEvidence = path.dirname(fileURLToPath(import.meta.url));
let readSequence = 0;
const source = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-07-corrections";
const fixture = "/var/home/zenobius/.cache/idea-goal.FYfrvk/correction-real.y9kXjF/fixture";
const cli = path.join(source, "mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts");
const env = Object.fromEntries(["HOME", "PATH", "TMPDIR"].map(key => [key, process.env[key]!]).concat([
  ["GIT_TERMINAL_PROMPT", "0"], ["GIT_ASKPASS", "/usr/bin/false"], ["SSH_ASKPASS", "/usr/bin/false"], ["GCM_INTERACTIVE", "never"],
]));
function saved(name: string) { return JSON.parse(readFileSync(path.join(evidence, name), "utf8")); }
function publicRead(args: string[]) {
  const output = execFileSync(cli, [...args, "--repository", fixture], { cwd: fixture, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  writeFileSync(path.join(currentEvidence, `fresh-public-read-${++readSequence}.json`), output, { flag: "wx" });
  return JSON.parse(output);
}
const before = saved("real-before-read.json").ideas[0];
const current = publicRead(["read", "--idea", "manual-notes"]).ideas[0];
assert.equal(current.status, "done");
assert.deepEqual(current.counts, { covered: 2, total: 2 });
assert.equal(current.record.original, before.record.original);
assert.deepEqual(current.record.concepts[1], before.record.concepts[1]);
assert.equal(current.record.concepts[0].text, "Keep interview notes for at least 30 days; this concept sets no maximum retention or deletion requirement");
assert.deepEqual(current.record.corrections.proposals.slice(0, -1), before.record.corrections.proposals);
const correction = current.record.corrections.proposals.at(-1);
assert.equal(correction.changes[0].meaning_changed, true);
assert.equal(correction.changes[0].concept_id, "retention");
assert.equal(correction.changes[0].before.text, before.record.concepts[0].text);
assert.equal(correction.changes[0].after.text, current.record.concepts[0].text);
assert.ok(correction.confirmation.answer.source.endsWith("real-meaning-approval-answer.json"));
assert.equal(current.record.conversion.schemaVersion, "tracker-coverage/v3");
assert.deepEqual(current.record.conversion.proposals.slice(0, -1), before.record.conversion.proposals);
const proposal = current.record.conversion.proposals.at(-1);
assert.deepEqual(proposal.mappings.map((item: { concept_id: string }) => item.concept_id), ["retention"]);
assert.equal(proposal.confirmation.question, proposal.question);
assert.ok(proposal.confirmation.answer.source.endsWith("real-current-coverage-answer.json"));
assert.ok(!before.record.conversion.proposals.some((old: { confirmation?: { answer: { source: string } } }) => old.confirmation?.answer.source === proposal.confirmation.answer.source));
const destination = publicRead(["destination", "read", "--request", path.join(evidence, "real-before-destination-request.json")]).destination;
assert.equal(destination.source, saved("real-before-destination.json").destination.source);
assert.equal(destination.sha256, saved("real-before-destination.json").destination.sha256);
const gate = publicRead(["exploration", "status", "--request", path.join(evidence, "real-current-grilling-status-request.json")]);
assert.equal(gate.grilling_ready, true);
const coverage = publicRead(["coverage", "status", "--request", path.join(evidence, "real-current-grilling-status-request.json")]);
assert.equal(coverage.coverage.status, "done");
assert.deepEqual(coverage.coverage.counts, { covered: 2, total: 2 });
const open = publicRead(["list", "--ideas"]).ideas;
const done = publicRead(["list", "--ideas", "--status", "done"]).ideas;
const archived = publicRead(["list", "--ideas", "--status", "archived"]).ideas;
assert.equal(open.length, 0);
assert.deepEqual(done.map((idea: { id: string }) => idea.id), ["manual-notes"]);
assert.equal(archived.length, 0);
let preserved = 0;
for (const entry of saved("real-before-state.json").files) {
  if (entry.path.startsWith(".git/") || entry.path === "tracker/ideas/manual-notes.md") continue;
  if (entry.sha256) {
    const filename = path.join(fixture, entry.path);
    assert.equal(createHash("sha256").update(readFileSync(filename)).digest("hex"), entry.sha256, entry.path);
    assert.equal(statSync(filename).mode & 0o7777, Number(entry.mode), entry.path);
    preserved++;
  }
}
for (const name of ["real-after-meaning-read.json", "real-after-current-grilling-read.json", "real-after-original-consent-rejection.json", "real-after-old-provenance-rejection.json", "real-before-final-publication-read.json"]) {
  const idea = saved(name).ideas[0];
  assert.equal(idea.status, "open", name);
  assert.deepEqual(idea.counts, { covered: 1, total: 2 }, name);
}
const rejectionBefore = saved("real-pending-current-coverage-read.json").ideas[0].source;
for (const name of ["real-after-original-consent-rejection.json", "real-after-old-provenance-rejection.json"]) assert.equal(saved(name).ideas[0].source, rejectionBefore);
assert.equal(saved("real-reject-original-coverage-consent.json").ok, false);
assert.equal(saved("real-reject-old-provenance-current-question.json").ok, false);
console.log(JSON.stringify({ status: "passed", source_commit: execFileSync("git", ["-C", source, "rev-parse", "HEAD"], { env, encoding: "utf8" }).trim(), human_mutation_source_commit: "22f877d5b1e2432346fdef2a3866e6100a1e4899", current_execution: "Read-only public operations on the new lock-fix source; no new interview or mutation.", preserved_historical_transition: "done 2/2 -> approved changed meaning open 1/2 -> new retention interview open 1/2 -> rejected old consent open 1/2 -> new exact consent pending publication open 1/2 -> observed local publication done 2/2", preserved_existing_non_git_files: preserved, independent_public_process: true, destination_unchanged: true, unaffected_reopening_preserved: true, original_text_preserved: true }, null, 2));
