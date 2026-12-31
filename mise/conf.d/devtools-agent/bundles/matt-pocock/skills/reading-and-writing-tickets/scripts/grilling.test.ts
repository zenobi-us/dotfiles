import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ideaOperation } from "./ideas.ts";
import { explorationOperation, type Selection } from "./explorations.ts";
import type { Grilling } from "./grilling.ts";
import { assertTrackerResult } from "./validate-result.ts";

const roots: string[] = [];
const cli = fileURLToPath(new URL("./records.ts", import.meta.url));
const ideaRef = "tracker/ideas/note.md";
type Saved = { exploration: { id: string; ref: string; path: string; sha256: string; record: Grilling }; ok: boolean; persisted: boolean; attached: boolean };
type Concept = { id: string; text: string; checked?: boolean; coverage?: unknown; evidence_links?: { label: string; ref: string; exploration_id: string; grilling_results?: { ref: string }[] }[]; grilling_confirmations?: unknown[] };
type Idea = { sha256: string; source: string; path: string; record: { original: string; suggestions: string[]; status: string; concepts: Concept[] } };
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

type Fixture = { repository: string; sharedContextBase: string; root: string; idea: Idea; ref: string };
async function fixture(shared = false): Promise<Fixture> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "grilling-")); roots.push(root);
  const repository = path.join(root, "repository");
  await fs.mkdir(repository);
  execFileSync("git", ["init", "-q", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", "https://github.com/grilling-tests/ideas.git"]);
  await fs.writeFile(path.join(repository, ".context-routes.toml"), 'schemaVersion = "shared-context-routes/v3"\n' + ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"].map(kind => `[records.${kind}]\nadapter = "markdown"\nstore = "${shared && kind === "initiatives" ? "shared" : "repository"}"`).join("\n"));
  const options = { repository, sharedContextBase: path.join(root, "shared") };
  const created = await ideaOperation(options, "create", "note", { schemaVersion: "tracker-idea/v1", id: "note", title: "Notes", original: "  Keep notes and reopen them.  ", expansion: "Keep notes. Reopen them later.", concepts: [{ id: "keep", text: "Keep notes", checked: true }, { id: "reopen", text: "Reopen notes", checked: false }], suggestions: ["Search later"], relationships: [] });
  const idea = (created.ideas as Idea[])[0]!;
  return { ...options, root, idea, ref: `${shared ? "shared://" : ""}${ideaRef}` };
}
async function readIdea(f: Fixture): Promise<Idea> { return ((await ideaOperation(f, "read", "note")).ideas as Idea[])[0]!; }
async function correct(f: Fixture, text: string) {
  const proposal = (await ideaOperation(f, "propose-correction", "note", {
    expected_sha256: (await readIdea(f)).sha256,
    analysis: { adjustment: text, intent_comparison: "The simulated retention requirement changes current confirmed meaning.", classification: "changed-meaning" },
    changes: [{ concept_id: "keep", text, meaning_changed: true, coverage_changed: true, explanation: "Only the retention concept changes." }],
  })).proposal as { id: string; question: string };
  return ideaOperation(f, "correct", "note", {
    expected_sha256: (await readIdea(f)).sha256, proposal_id: proposal.id,
    confirmation: { approved: true, question: proposal.question, answer: { text: "Approve this simulated correction.", source: `simulated-grilling-correction:${proposal.id}` } },
  });
}
async function start(f: Fixture, ids?: string[], id = "start"): Promise<Grilling> {
  const prepared = await explorationOperation(f, "prepare", { idea_ref: f.ref, ...(ids ? { concept_ids: ids } : {}) });
  return { schemaVersion: "tracker-exploration/v2", id, kind: "grilling", title: "Clarify notes", selection: prepared.selection as Selection, meanings: prepared.meanings as Record<string, string>, status: "running", turns: [], conclusions: [], suggestions: [] };
}
async function persist(f: Fixture, record: Grilling): Promise<Saved> {
  return await explorationOperation(f, "persist", record) as Saved;
}
function next(saved: Saved, id: string): Grilling {
  return { ...structuredClone(saved.exploration.record), id, previous: { id: saved.exploration.id, sha256: saved.exploration.sha256 } };
}
async function proposed(f: Fixture, ids: string[] | null = ["keep"], id = "interview", resolves: { ref: string; exploration_id: string }[] = []): Promise<Saved> {
  let record = await start(f, ids ?? undefined, `${id}-0`);
  const selected = record.selection.concepts.map(item => item.id);
  let saved = await persist(f, record);
  for (const [index, conceptId] of selected.entries()) {
    record = next(saved, `${id}-q${index}`);
    record.turns.push({ concept_id: conceptId, question: `Which rule applies to ${conceptId}?` });
    saved = await persist(f, record);
    record = next(saved, `${id}-a${index}`);
    record.turns.at(-1)!.answer = { text: "Retain until I delete it.", source: `test-user-message:${id}:${index}` };
    saved = await persist(f, record);
  }
  record = next(saved, `${id}-proposal`);
  record.status = "proposed";
  record.conclusions = selected.map(concept_id => ({ concept_id, text: "The user controls retention.", resolves: concept_id === "keep" ? resolves : [] }));
  return persist(f, record);
}
async function confirmed(f: Fixture, ids = ["keep"], id = "interview", resolves: { ref: string; exploration_id: string }[] = []): Promise<Saved> {
  let saved = await proposed(f, ids, id, resolves);
  for (const [index] of ids.entries()) {
    const record = next(saved, `${id}-confirmation${index}`);
    record.conclusions[index]!.confirmation = { approved: true, question: "Do you confirm this conclusion?", answer: { text: "Yes, I confirm this conclusion.", source: `test-user-confirmation:${id}:${index}` } };
    if (index === ids.length - 1) record.status = "confirmed";
    saved = await persist(f, record);
  }
  return saved;
}
async function resolve(f: Fixture, saved: Saved) {
  return explorationOperation(f, "resolve", { idea_ref: f.ref, id: saved.exploration.id, expected_sha256: saved.exploration.sha256 });
}
async function research(f: Fixture) {
  const selection = (await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ["keep"] })).selection;
  const saved = await explorationOperation(f, "persist", { schemaVersion: "tracker-exploration/v1", id: "research", kind: "research", title: "Retention question", selection, status: "completed", findings: [], questions: [{ concept_id: "keep", question: "Who controls deletion?" }] }) as Saved;
  await explorationOperation(f, "attach", { idea_ref: f.ref, id: "research", expected_sha256: saved.exploration.sha256 });
  return { ref: saved.exploration.ref, exploration_id: "research" };
}

for (const shared of [false, true]) test(`selected grilling preserves research, scope and unrelated concepts; shared=${shared}`, async () => {
  const f = await fixture(shared);
  const authored = f.idea.source.replace("text: Keep notes", "text: Keep notes # authored concept comment").replace("checked: true", "checked: true\n    coverage: {authored: retain}") + "\nAuthored body stays here.\n";
  const written = spawnSync("mq", ["--allow-http-import", "--lockfile", fileURLToPath(new URL("../mq.lock", import.meta.url)), "-I", "raw", "-F", "raw", "-o", f.idea.path, 'import "github.com/harehare/okf.mq" | .'], { input: authored, encoding: "utf8" });
  expect(written.status).toBe(0);
  const evidence = await research(f);
  const saved = await confirmed(f, ["keep"], "keep", [evidence]);
  expect(await resolve(f, saved)).toMatchObject({ ok: true, persisted: true, attached: true, publication: { status: shared ? "local-only" : "required" } });
  const idea = await readIdea(f);
  expect(idea.source).toContain("# authored concept comment");
  expect(idea.source).toContain("Authored body stays here.");
  expect(idea.record).toMatchObject({ original: f.idea.record.original, suggestions: ["Search later"], status: "open", concepts: [{ id: "keep", checked: false, coverage: { authored: "retain" }, evidence_links: [{ label: "CLARIFIED", ...evidence, grilling_results: [{ ref: saved.exploration.ref }] }] }, { id: "reopen", checked: false }] });
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ grilling_ready: false, concepts: [{ id: "keep", completed_grilling: true, grilling_ready: true }, { id: "reopen", completed_grilling: false }] });
  const later = await confirmed(f, ["reopen"], "later");
  await resolve(f, later);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ grilling_ready: true });
  expect((await readIdea(f)).record.concepts[0]).toEqual(idea.record.concepts[0]);
  const reopened = await explorationOperation(f, "read", { idea_ref: f.ref, id: saved.exploration.id });
  expect(reopened).toMatchObject({ exploration: { record: { status: "confirmed", conclusions: [{ confirmation: { answer: { source: "test-user-confirmation:keep:0" } } }] } } });
  expect((await fs.readdir(path.dirname(path.dirname(idea.path)))).sort()).toEqual(["explorations", "ideas"]);
});

test("whole-idea grilling requires answers and individual confirmation for every concept without research", async () => {
  const f = await fixture();
  const whole = await start(f);
  expect(whole.selection.scope).toBe("whole");
  const partial = await proposed(f, null, "whole");
  expect(partial.exploration.record.selection.scope).toBe("whole");
  const one = next(partial, "one-confirmed");
  one.conclusions[0]!.confirmation = { approved: true, question: "Do you confirm retention?", answer: { text: "Yes.", source: "test-user-message:approval-1" } };
  const saved = await persist(f, one);
  expect(await resolve(f, saved)).toMatchObject({ ok: false, attached: false });
  const invalid = next(saved, "premature"); invalid.status = "confirmed";
  await expect(persist(f, invalid)).rejects.toThrow("explicit user confirmation");
  const final = next(saved, "whole-confirmed"); final.status = "confirmed";
  final.conclusions[1]!.confirmation = { approved: true, question: "Do you confirm reopening?", answer: { text: "Yes.", source: "test-user-message:approval-2" } };
  expect(await resolve(f, await persist(f, final))).toMatchObject({ ok: true });
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ grilling_ready: true });
});

test("running, unconfirmed, failed and interrupted histories cannot resolve; resume retains actual answers", async () => {
  const f = await fixture();
  const link = await research(f);
  const saved = await proposed(f, ["keep"], "interrupted", [link]);
  const before = await readIdea(f);
  for (const status of ["proposed", "interrupted", "failed"] as const) {
    const record = next(saved, status); record.status = status;
    if (status === "failed") record.failure_reason = "Operator disconnected";
    const incomplete = await persist(f, record);
    expect(await resolve(f, incomplete)).toMatchObject({ ok: false, persisted: true, attached: false });
    expect((await readIdea(f)).source).toBe(before.source);
  }
  const stopped = await explorationOperation(f, "read", { idea_ref: f.ref, id: "interrupted" }) as Saved;
  const resumed = next(stopped, "resumed"); resumed.status = "running";
  const running = await persist(f, resumed);
  expect(running.exploration.record.turns).toEqual(saved.exploration.record.turns);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ grilling_ready: false });
});

test("one-question discipline, proposal binding and immutable answer provenance reject fabricated shortcuts", async () => {
  const f = await fixture();
  const initial = await persist(f, await start(f, ["keep"]));
  const batch = next(initial, "batch");
  batch.turns = [{ concept_id: "keep", question: "First?" }, { concept_id: "keep", question: "Second?" }];
  await expect(persist(f, batch)).rejects.toThrow();
  const jump = next(initial, "jump"); jump.status = "confirmed";
  jump.turns = [{ concept_id: "keep", question: "Rule?", answer: { text: "Yes", source: "test-message" } }];
  jump.conclusions = [{ concept_id: "keep", text: "Decided", resolves: [], confirmation: { approved: true, question: "Confirm?", answer: { text: "Yes", source: "test-message" } } }];
  await expect(persist(f, jump)).rejects.toThrow();
  const saved = await proposed(f);
  const altered = next(saved, "altered-answer"); altered.turns[0]!.answer!.text = "Agent guessed this";
  await expect(persist(f, altered)).rejects.toThrow("Preserve actual");
  const wrongProposal = next(saved, "wrong-proposal"); wrongProposal.status = "confirmed";
  wrongProposal.conclusions[0]!.text = "Unreviewed meaning";
  wrongProposal.conclusions[0]!.confirmation = { approved: true, question: "Confirm?", answer: { text: "Yes", source: "test-message" } };
  await expect(persist(f, wrongProposal)).rejects.toThrow("exact proposal");
  const noApproval = next(saved, "no-approval") as unknown as Record<string, unknown>;
  noApproval.status = "confirmed";
  await expect(explorationOperation(f, "persist", noApproval)).rejects.toThrow("explicit user confirmation");
});

test("meaning changes invalidate only affected confirmations, including a wording round trip", async () => {
  const f = await fixture();
  const link = await research(f);
  await resolve(f, await confirmed(f, ["keep"], "first", [link]));
  await resolve(f, await confirmed(f, ["reopen"], "second"));
  const original = await readIdea(f);
  await correct(f, "Keep notes for one day");
  const changed = await readIdea(f);
  expect(changed.record.concepts[0]!.evidence_links![0]!.label).toBe("NEEDS CLARIFICATION");
  expect(changed.record.concepts[1]).toEqual(original.record.concepts[1]);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ concepts: [{ completed_grilling: false }, { completed_grilling: true }] });
  await correct(f, "Keep notes");
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ concepts: [{ completed_grilling: false }, { completed_grilling: true }] });
  const old = await explorationOperation(f, "read", { idea_ref: f.ref, id: "first-confirmation0" }) as Saved;
  expect(await resolve(f, old)).toMatchObject({ ok: false, attached: false });
});

test("suggestions never change scope; explicit approved add/remove retains unrelated confirmations", async () => {
  const f = await fixture();
  await resolve(f, await confirmed(f, ["keep"]));
  const before = await readIdea(f);
  await expect(ideaOperation(f, "update", "note", { approved: false, expected_sha256: before.sha256, fields: { concept_changes: { add: [{ id: "search", text: "Search notes" }] } } })).rejects.toThrow("approval");
  expect((await readIdea(f)).source).toBe(before.source);
  const proposal = await proposed(f, ["reopen"], "suggestion");
  const suggestion = next(proposal, "suggestion-only"); suggestion.suggestions.push("Add a search concept");
  await persist(f, suggestion);
  expect((await readIdea(f)).source).toBe(before.source);
  const fields = { concept_changes: { add: [{ id: "search", text: "Search notes" }], remove: ["reopen"] } };
  await ideaOperation(f, "update", "note", { approved: true, expected_sha256: before.sha256, fields,
    confirmation: { approved: true, question: `Approve checklist update at ${before.sha256}: ${JSON.stringify(fields)}?`, answer: { text: "Approve this simulated scope update.", source: "simulated-scope-update" } } });
  const after = await readIdea(f);
  expect(after.record.concepts[0]).toEqual(before.record.concepts[0]);
  expect(after.record.concepts.map(item => item.id)).toEqual(["keep", "search"]);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ concepts: [{ completed_grilling: true }, { completed_grilling: false }] });
});

test("stale selections, invalid current references, locking and altered histories preserve publication truth", async () => {
  const f = await fixture();
  const pending = await start(f, ["keep"]);
  const before = await readIdea(f);
  await ideaOperation(f, "update", "note", { approved: true, expected_sha256: before.sha256, fields: { title: "New title" } });
  await expect(persist(f, pending)).rejects.toThrow("Idea changed");
  await expect(explorationOperation(f, "prepare", { idea_ref: "tracker/ideas/../ideas/note.md" })).rejects.toThrow("canonical");
  const saved = await confirmed(f);
  const idea = await readIdea(f);
  await fs.writeFile(`${idea.path}.lock`, "another writer");
  expect(await resolve(f, saved)).toMatchObject({ ok: false, persisted: true, attached: false, publication: null });
  expect((await readIdea(f)).source).toBe(idea.source);
  await fs.unlink(`${idea.path}.lock`);
  const broken = next(saved, "cannot-reuse-terminal");
  await expect(persist(f, broken)).rejects.toThrow("terminal");
  expect(await resolve(f, saved)).toMatchObject({ ok: true, publication: { status: "required" } });
  const missing = path.join(path.dirname(saved.exploration.path), "interview-proposal.md");
  await fs.rename(missing, `${missing}.held`);
  await expect(explorationOperation(f, "status", { idea_ref: f.ref })).rejects.toThrow();
  await fs.rename(`${missing}.held`, missing);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ concepts: [{ completed_grilling: true }, { completed_grilling: false }] });
});

test("missing research, failed persistence and old grilling never establish a resolved concept", async () => {
  const f = await fixture();
  const link = await research(f);
  const before = await readIdea(f);
  const invalid = await confirmed(f, ["keep"], "bad-resolution", [{ ...link, ref: "tracker/explorations/note/other.md" }]);
  expect(await resolve(f, invalid)).toMatchObject({ ok: false, persisted: true, attached: false });
  expect((await readIdea(f)).source).toBe(before.source);
  await expect(persist(f, invalid.exploration.record)).rejects.toThrow();
  const prepared = await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ["keep"] });
  const legacyRecord = { schemaVersion: "tracker-exploration/v1", id: "old-grilling", kind: "grilling", title: "Old completed interview", selection: prepared.selection, status: "completed", findings: [], questions: [{ concept_id: "keep", question: "Is this enough?" }] };
  await expect(explorationOperation(f, "persist", legacyRecord)).rejects.toThrow("historical v1 records are read-only");
  const legacyPath = path.join(path.dirname(invalid.exploration.path), "old-grilling.md");
  expect(await Bun.file(legacyPath).exists()).toBe(false);
  await fs.writeFile(legacyPath, `---\n${Bun.YAML.stringify(legacyRecord)}\n---\n`, { flag: "wx" });
  const legacy = await explorationOperation(f, "read", { idea_ref: f.ref, id: "old-grilling" }) as Saved;
  expect(legacy.ok).toBe(true);
  expect(legacy.exploration.record).toEqual(legacyRecord);
  expect(await resolve(f, legacy)).toMatchObject({ ok: false, attached: false });
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ concepts: [{ completed_grilling: false }, { completed_grilling: false }] });
  const forbidden = next(await proposed(f, ["keep"], "unapproved"), "false-approval");
  forbidden.status = "confirmed";
  forbidden.conclusions[0]!.confirmation = { approved: false as true, question: "Confirm?", answer: { text: "No.", source: "test-user-rejection" } };
  await expect(persist(f, forbidden)).rejects.toThrow("Invalid grilling");
  expect((await readIdea(f)).source).toBe(before.source);
});

test("real public CLI reopens confirmed results and current status without an application", async () => {
  const f = await fixture();
  const saved = await confirmed(f);
  await resolve(f, saved);
  for (const [operation, request] of [["read", { idea_ref: f.ref, id: saved.exploration.id }], ["status", { idea_ref: f.ref }]] as const) {
    const file = path.join(f.root, `${operation}.json`); await fs.writeFile(file, JSON.stringify(request));
    const result = spawnSync(cli, ["exploration", operation, "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", file], { encoding: "utf8", env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined } });
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout); assertTrackerResult(output);
    if (operation === "read") expect(output.exploration.record.status).toBe("confirmed");
    else expect(output.concepts).toMatchObject([{ id: "keep", completed_grilling: true }, { id: "reopen", completed_grilling: false }]);
  }
});
