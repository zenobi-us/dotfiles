// Exercise conversion through public tracker owners, never source-text assertions.
import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ideaOperation } from "./ideas.ts";
import { explorationOperation, type Selection } from "./explorations.ts";
import type { Grilling } from "./grilling.ts";
import { coverageOperation } from "./coverage.ts";
import { destinationOperation, markdown, readDestination } from "./destinations.ts";

const roots: string[] = [];
const cli = fileURLToPath(new URL("./records.ts", import.meta.url));
type Fixture = { root: string; repository: string; sharedContextBase: string; ref: string; idea: Idea };
type Idea = { ref: string; path: string; sha256: string; source: string; status: string; counts: { covered: number; total: number }; record: { repository: string; status: string; original: string; suggestions: string[]; concepts: { id: string; text: string }[] } };
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "coverage-")); roots.push(root);
  const repository = path.join(root, "repository");
  await fs.mkdir(repository);
  execFileSync("git", ["init", "-q", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", "https://example.invalid/coverage/fixture.git"]);
  await fs.mkdir(path.join(repository, "docs/agents"), { recursive: true });
  markdown(["-I", "raw", "-F", "raw", "-o", path.join(repository, "docs/agents/issue-tracker.md"), 'import "github.com/harehare/okf.mq" | .'], "---\nbackend: local-markdown\nissue-root: tracker/tickets\ninitiative-root: tracker/initiatives\n---\n# Isolated tracker fixture\n");
  await fs.writeFile(path.join(repository, ".context-routes.toml"), 'schemaVersion = "shared-context-routes/v3"\n' + ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"].map(kind => `[records.${kind}]\nadapter = "markdown"\nstore = "${["tickets", "initiatives"].includes(kind) ? "shared" : "repository"}"`).join("\n"));
  const options = { repository, sharedContextBase: path.join(root, "shared") };
  const result = await ideaOperation(options, "create", "notes", { schemaVersion: "tracker-idea/v1", id: "notes", title: "Notes", original: "  Keep and reopen notes.  ", expansion: "Notes remain available.", concepts: [{ id: "keep", text: "Keep notes", checked: true }, { id: "reopen", text: "Reopen notes" }], suggestions: ["Search notes someday"], relationships: [{ kind: "initiative", name: "Notes", ref: "shared://tracker/initiatives/notes/index.md" }] });
  const idea = (result.ideas as Idea[])[0]!;
  return { ...options, root, ref: idea.ref, idea };
}
async function read(f: Fixture): Promise<Idea> {
  const result = await ideaOperation(f, "read", "notes");
  const ideas = result.ideas as Idea[];
  return ideas[0]!;
}
async function call(f: Fixture, operation: string, input: Record<string, unknown> = {}) {
  const idea = await read(f);
  return coverageOperation(f, operation, { idea_ref: f.ref, invocation: "/to-spec", expected_sha256: idea.sha256, ...input });
}
async function grill(f: Fixture, ids = ["keep", "reopen"], prefix = "grill") {
  const prepared = await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ids });
  let record: Grilling = { schemaVersion: "tracker-exploration/v2", id: `${prefix}-start`, kind: "grilling", title: "Deterministic simulated answers", selection: prepared.selection as Selection, meanings: prepared.meanings as Record<string, string>, status: "running", turns: [], conclusions: [], suggestions: [] };
  let sequence = 0;
  const save = async () => {
    const saved = (await explorationOperation(f, "persist", record)).exploration as { id: string; sha256: string; record: Grilling };
    record = { ...structuredClone(saved.record), id: `${prefix}-${++sequence}`, previous: { id: saved.id, sha256: saved.sha256 } };
    return saved;
  };
  await save();
  for (const id of ids) {
    record.turns.push({ concept_id: id, question: `What does ${id} require?` }); await save();
    record.turns.at(-1)!.answer = { text: "Preserve notes and reopen by canonical reference.", source: `simulated-test-answer:${prefix}:${id}` }; await save();
  }
  record.status = "proposed";
  record.conclusions = ids.map(concept_id => ({ concept_id, text: "The concept is confirmed.", resolves: [] })); await save();
  let saved;
  for (const [index, id] of ids.entries()) {
    record.conclusions[index]!.confirmation = { approved: true, question: "Confirm this simulated conclusion?", answer: { text: "Yes", source: `simulated-test-grilling-confirmation:${prefix}:${id}` } };
    if (index === ids.length - 1) record.status = "confirmed";
    saved = await save();
  }
  await explorationOperation(f, "resolve", { idea_ref: f.ref, id: saved!.id, expected_sha256: saved!.sha256 });
}
function destination(kind: "initiative" | "ticket" = "initiative") {
  return { operation: "create", kind, id: "notes", record: { schemaVersion: `tracker-${kind}/v2`, id: "notes", title: "Notes", ...(kind === "ticket" ? { work_status: "unclaimed", blocked_by: [] } : {}) }, body: "\n## Solution\n\nKeep notes and reopen by canonical reference.\n\n## Out of Scope\n\nSearch is not required.\n\n## Tickets\n\n## Comments\n\nPreserve this discussion.\n" };
}
async function propose(f: Fixture, ids = ["keep", "reopen"], kind: "initiative" | "ticket" = "initiative") {
  const saved = await readDestination(f, kind, "notes");
  return call(f, "propose", { mappings: ids.map(concept_id => ({ concept_id, explanation: `The saved Solution covers ${concept_id}.`, destinations: [{ kind, id: "notes", ref: saved.ref }] })) });
}
async function confirm(f: Fixture, proposed: Record<string, unknown>) {
  return call(f, "confirm", { proposal_id: (proposed.proposal as { id: string }).id, confirmation: { approved: true, question: "Do these exact saved records cover these concepts?", answer: { text: "Yes, all mappings in this proposal.", source: "simulated-test-coverage-confirmation" } } });
}

for (const kind of ["initiative", "ticket"] as const) test(`all-concept gate blocks ${kind} writes and partial selections without destination mutation`, async () => {
  const f = await fixture();
  const input = destination(kind);
  expect(await call(f, "write", { invocation: kind === "ticket" ? "/to-tickets" : "/to-spec", destination: input })).toMatchObject({ ok: false, persisted: false, affected_concepts: ["keep", "reopen"] });
  await expect(readDestination(f, kind, "notes")).rejects.toThrow();
  await grill(f, ["keep"]);
  expect(await call(f, "write", { invocation: kind === "ticket" ? "/to-tickets" : "/to-spec", destination: input })).toMatchObject({ ok: false, affected_concepts: ["reopen"] });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
  await expect(readDestination(f, kind, "notes")).rejects.toThrow();
}, 30_000);

test("unresolved research still blocks writes after all grilling; no automatic interview or partial initiative", async () => {
  const f = await fixture(); await grill(f);
  const selection = (await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ["keep"] })).selection;
  const saved = (await explorationOperation(f, "persist", { schemaVersion: "tracker-exploration/v1", id: "question", kind: "research", title: "Clarify retention", selection, status: "completed", findings: [], questions: [{ concept_id: "keep", question: "Who deletes notes?" }] })).exploration as { sha256: string };
  await explorationOperation(f, "attach", { idea_ref: f.ref, id: "question", expected_sha256: saved.sha256 });
  const before = await read(f);
  expect(await call(f, "write", { destination: destination() })).toMatchObject({ ok: false, affected_concepts: ["keep"] });
  expect((await read(f)).source).toBe(before.source);
  await expect(readDestination(f, "initiative", "notes")).rejects.toThrow();
}, 30_000);

for (const kind of ["initiative", "ticket"] as const) test(`${kind}-only confirmation completes conversion; partial coverage and later CLI reads stay authoritative`, async () => {
  const f = await fixture(); await grill(f);
  expect(await call(f, "write", { invocation: kind === "ticket" ? "/to-tickets" : "/to-spec", destination: destination(kind) })).toMatchObject({ ok: true, persisted: true });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
  const partial = await propose(f, ["keep"], kind);
  expect(await confirm(f, partial)).toMatchObject({ ok: true, coverage: { status: "open", counts: { covered: 1, total: 2 } } });
  expect((await ideaOperation(f, "list")).ideas).toHaveLength(1);
  const full = await propose(f, ["reopen"], kind);
  expect(await confirm(f, full)).toMatchObject({ ok: true, coverage: { status: "done", counts: { covered: 2, total: 2 } } });
  const idea = await read(f);
  expect(idea.record).toMatchObject({ original: f.idea.record.original, suggestions: ["Search notes someday"], status: "done" });
  expect((await ideaOperation(f, "list")).ideas).toEqual([]);
  expect((await ideaOperation(f, "list", undefined, { status: "done" })).ideas).toHaveLength(1);
  const reopened = spawnSync(cli, ["read", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--idea", "notes"], { encoding: "utf8" });
  expect(reopened.status).toBe(0);
  expect(JSON.parse(reopened.stdout).ideas[0]).toMatchObject({ status: "done", counts: { covered: 2, total: 2 } });
}, 30_000);

test("related links, unapproved checkboxes, missing consent and stale destination proof cannot establish coverage", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  expect((await call(f, "status")).coverage).toMatchObject({ status: "open", counts: { covered: 0 }, concepts: [{ checked: false }, { checked: false }] });
  await expect(call(f, "write", { invocation: "Ask Matt", destination: destination() })).rejects.toThrow("explicit");
  const proposal = await propose(f);
  await expect(call(f, "confirm", { proposal_id: (proposal.proposal as { id: string }).id, confirmation: { approved: false } })).rejects.toThrow("explicit positive");
  const before = await readDestination(f, "initiative", "notes");
  await destinationOperation(f, "update", { kind: "initiative", id: "notes", expected_sha256: before.sha256, sections: { Solution: "Changed destination scope." } });
  await expect(confirm(f, proposal)).rejects.toThrow("Destination changed");
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
}, 30_000);

test("meaning changes and wording round trips invalidate only affected confirmations", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  await confirm(f, await propose(f));
  let idea = await read(f);
  await ideaOperation(f, "update", "notes", { approved: true, expected_sha256: idea.sha256, fields: { concepts: [{ id: "keep", text: "Keep notes forever" }, { id: "reopen", text: "Reopen notes" }] } });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1, total: 2 } });
  idea = await read(f);
  await ideaOperation(f, "update", "notes", { approved: true, expected_sha256: idea.sha256, fields: { concepts: f.idea.record.concepts } });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
}, 30_000);

test("normal initiative update preserves unrelated sections, authored metadata, discussion and discovered children", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  let saved = await readDestination(f, "initiative", "notes");
  const child = path.resolve(path.dirname(saved.path), "../../tickets/child.md"); await fs.mkdir(path.dirname(child), { recursive: true });
  markdown(["-I", "raw", "-F", "raw", "-o", child, 'import "github.com/harehare/okf.mq" | .'], "---\nschemaVersion: tracker-ticket/v2\nid: child\ntitle: Child\nparent: notes\nwork_status: unclaimed\nblocked_by: []\n---\nKeep this child.\n");
  markdown(["-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], saved.source.replace("title: Notes", "title: Notes # authored title\ncustom: retain").replace("## Tickets\n", "## Tickets\n\n- [Child](../../tickets/child.md)\n"));
  saved = await readDestination(f, "initiative", "notes");
  const result = await call(f, "write", { destination: { operation: "update", kind: "initiative", id: "notes", expected_sha256: saved.sha256, sections: { Solution: "Keep every note until explicit deletion. Reopen by canonical reference." } } });
  expect(result).toMatchObject({ ok: true, initiatives: [{ children: [{ id: "child" }] }] });
  const after = await readDestination(f, "initiative", "notes");
  for (const text of ["custom: retain", "# authored title", "## Out of Scope\n\nSearch is not required.", "- [Child](../../tickets/child.md)", "Preserve this discussion."]) expect(after.source).toContain(text);
  expect(after.source).toContain("Keep every note until explicit deletion.");
}, 30_000);

test("public write results retain the selected conversion operation identity", async () => {
  const f = await fixture();
  await grill(f);
  const idea = await read(f);
  const request = path.join(f.root, "conversion-request.json");
  await fs.writeFile(request, JSON.stringify({ idea_ref: f.ref, invocation: "/to-spec", expected_sha256: idea.sha256, destination: destination() }));
  const written = spawnSync(cli, ["coverage", "write", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
  expect(written.status).toBe(0);
  expect(JSON.parse(written.stdout)).toMatchObject({ schemaVersion: "tracker-result/v2", operation: "coverage write", ok: true, persisted: true, initiatives: [{ id: "notes" }] });
}, 30_000);

test("failed public conversion commands retain their full selected operation identity", async () => {
  const f = await fixture();
  const request = path.join(f.root, "invalid-request.json");
  await fs.writeFile(request, "{}");
  for (const operation of ["coverage confirm", "destination update"]) {
    const result = spawnSync(cli, [...operation.split(" "), "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({ schemaVersion: "tracker-result/v2", operation, ok: false, validation: { status: "failed" } });
  }
}, 30_000);

test("candidate membership failure leaves destinations unchanged before persistence", async () => {
  const f = await fixture();
  await grill(f);
  const input = destination();
  input.body = input.body.replace("## Tickets\n", "## Tickets\n\n- [Missing](../../tickets/missing.md)\n");
  const before = await read(f);
  await expect(call(f, "write", { destination: input })).rejects.toThrow();
  await expect(readDestination(f, "initiative", "notes")).rejects.toThrow();
  expect((await read(f)).source).toBe(before.source);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
}, 30_000);

for (const blockers of [["notes"], ["missing"]]) test(`candidate ticket dependencies ${blockers.join(",")} reject before persistence`, async () => {
  const f = await fixture();
  await grill(f);
  const original = destination("ticket");
  const input = { ...original, record: { ...original.record, blocked_by: blockers } };
  const before = await read(f);
  await expect(call(f, "write", { invocation: "/to-tickets", destination: input })).rejects.toThrow(/dependency cycle|not found/);
  await expect(readDestination(f, "ticket", "notes")).rejects.toThrow();
  expect((await read(f)).source).toBe(before.source);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
}, 30_000);

test("required publication through a shared-store alias preserves pending state and prior coverage after a failed push", async () => {
  const original = await fixture();
  const alias = path.join(original.root, "shared-alias");
  await fs.symlink(original.sharedContextBase, alias, "dir");
  const f = { ...original, sharedContextBase: alias };
  await grill(f);
  await call(f, "write", { destination: destination() });
  const saved = await readDestination(f, "initiative", "notes");
  const remote = path.join(f.root, "publication.git"); execFileSync("git", ["init", "--bare", "-q", remote]);
  const git = (...args: string[]) => execFileSync("git", ["-C", saved.root, ...args], { env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/usr/bin/false", SSH_ASKPASS: "/usr/bin/false", GCM_INTERACTIVE: "never" }, stdio: "pipe" });
  git("init", "-q"); git("config", "user.email", "fixture@example.invalid"); git("config", "user.name", "Fixture");
  git("add", "."); git("commit", "-qm", "fixture before coverage"); git("remote", "add", "publish", remote); git("push", "-qu", "publish", "HEAD:main");
  const partial = await propose(f, ["keep"]); await confirm(f, partial);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  git("add", "."); git("commit", "-qm", "publish partial confirmation"); git("push", "-q", "publish", "HEAD:main");
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  await confirm(f, await propose(f, ["reopen"]));
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  await fs.writeFile(path.join(remote, "hooks/pre-receive"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  git("add", "."); git("commit", "-qm", "pending full confirmation");
  expect(() => git("push", "-q", "publish", "HEAD:main")).toThrow();
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  await fs.rm(path.join(remote, "hooks/pre-receive")); git("push", "-q", "publish", "HEAD:main");
  expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2 } });
}, 30_000);
