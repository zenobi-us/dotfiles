import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { explorationOperation, type Exploration, type Selection } from "./explorations.ts";
import { ideaOperation } from "./ideas.ts";
import { assertTrackerResult } from "./validate-result.ts";
import { resolveContextRecord, resolveSharedContext, slugifyGitRemote } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";

type Idea = { path: string; source: string; sha256: string; record: { status: string; concepts: { id: string; text: string; checked?: boolean; custom?: string; evidence_links?: { label: string; ref: string; exploration_id?: string; custom?: string }[] }[] } };
type Fixture = { repository: string; sharedContextBase: string; root: string; idea: Idea; ref: string; store: string };
type Saved = { exploration: { sha256: string; ref: string; path: string; record: Exploration }; attached: boolean };
const roots: string[] = [];
const origin = "https://github.com/exploration-tests/ideas.git";
const ideaRef = "tracker/ideas/note.md";
const cli = fileURLToPath(new URL("./records.ts", import.meta.url));
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

async function fixture(shared = false): Promise<Fixture> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "explorations-")); roots.push(root);
  const repository = path.join(root, "repo");
  const sharedContextBase = path.join(root, "shared");
  await fs.mkdir(repository);
  execFileSync("git", ["init", "-q", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", origin]);
  const lines = ['schemaVersion = "shared-context-routes/v3"'];
  for (const kind of ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"]) {
    lines.push(`[records.${kind}]`, `adapter = "${kind === "tickets" ? "jira" : "markdown"}"`, ...(kind === "tickets" ? [] : [`store = "${shared && kind === "initiatives" ? "shared" : "repository"}"`]));
  }
  await fs.writeFile(path.join(repository, ".context-routes.toml"), lines.join("\n"));
  const options = { repository, sharedContextBase };
  const created = await ideaOperation(options, "create", "note", { schemaVersion: "tracker-idea/v1", id: "note", title: "Notes", original: "Keep notes and reopen them", expansion: "Keep notes. Reopen them later.", concepts: [{ id: "keep", text: "Keep notes", checked: false, custom: "retain" }, { id: "reopen", text: "Reopen notes", evidence_links: [{ label: "NEEDS CLARIFICATION", ref: "existing.md", custom: "retain" }] }], suggestions: ["Search later"], relationships: [] });
  const idea = (created.ideas as Idea[])[0]!;
  return { ...options, root, idea, ref: shared ? `shared://${ideaRef}` : ideaRef, store: shared ? path.join(sharedContextBase, slugifyGitRemote(origin)) : repository };
}
async function record(f: Fixture, selected?: string[]): Promise<Exploration> {
  const prepared = await explorationOperation(f, "prepare", { idea_ref: f.ref, ...(selected ? { concept_ids: selected } : {}) });
  const selection = prepared.selection as Selection;
  return { schemaVersion: "tracker-exploration/v1", id: "research-1", kind: "research", title: "Research notes", selection, status: "completed", findings: selection.concepts.map(concept => ({ concept_id: concept.id, summary: `Finding about ${concept.text}`, citations: [{ title: "Official source", url: "https://www.w3.org/TR/WCAG22/" }] })), questions: [] };
}
async function readIdea(f: Fixture): Promise<Idea[]> { return (await ideaOperation(f, "read", "note")).ideas as Idea[]; }

for (const shared of [false, true]) test(`selected and whole records resolve independently; shared=${shared}`, async () => {
  const f = await fixture(shared);
  const exec = async (command: string, args: string[], cwd?: string) => { const p = spawnSync(command, args, { cwd: cwd ?? f.repository, encoding: "utf8" }); return { code: p.status ?? 1, stdout: p.stdout }; };
  const context = (await resolveSharedContext(exec, f.repository, f.sharedContextBase))!;
  const target = await resolveContextRecord(context, { kind: "exploration", idea: "note", id: "research-1" });
  expect(target).toMatchObject({ schemaVersion: "shared-context-resolution/v1", kind: "exploration", store: shared ? "shared" : "repository", path: path.join(f.store, "tracker/explorations/note/research-1.md"), ref: `${shared ? "shared://" : ""}tracker/explorations/note/research-1.md` });
  expect((await resolveContextRecord(context, { kind: "explorations", idea: "note" })).path).toBe(path.dirname(target.path!));
  const selected = await record(f, ["keep"]);
  selected.questions = [{ concept_id: "keep", question: "Which retention period applies?" }];
  const persisted = await explorationOperation(f, "persist", selected) as Saved;
  expect(persisted).toMatchObject({ ok: true, persisted: true, attached: false, publication: { status: shared ? "local-only" : "required" } });
  const before = (await readIdea(f))[0];
  expect(before.sha256).toBe(f.idea.sha256);
  const attached = await explorationOperation(f, "attach", { idea_ref: f.ref, id: selected.id, expected_sha256: persisted.exploration.sha256 }) as Saved;
  expect(attached.attached).toBe(true);
  const after = (await readIdea(f))[0];
  const links = after.record.concepts[0].evidence_links!;
  expect(links).toEqual(["CITATION", "NEEDS CLARIFICATION"].map(label => ({ label, ref: target.ref, exploration_id: selected.id })));
  delete after.record.concepts[0].evidence_links;
  expect(after.record).toEqual(before.record);
  const whole = await record(f);
  expect(whole.selection).toMatchObject({ scope: "whole", concepts: [{ id: "keep", text: "Keep notes" }, { id: "reopen", text: "Reopen notes" }] });
  whole.id = "research-whole";
  const wholeSaved = await explorationOperation(f, "persist", whole) as Saved;
  const reopened = await explorationOperation(f, "read", { idea_ref: f.ref, id: whole.id }) as Saved;
  expect(reopened.exploration.record).toEqual(whole);
  expect(reopened.exploration.sha256).toBe(wholeSaved.exploration.sha256);
  expect(await explorationOperation(f, "attach", { idea_ref: f.ref, id: whole.id, expected_sha256: wholeSaved.exploration.sha256 })).toMatchObject({ ok: true, attached: true });
  const fresh = (await readIdea(f))[0];
  expect(fresh.record.concepts[1].evidence_links![0]).toEqual(before.record.concepts[1].evidence_links![0]);
  expect(fresh.record.status).toBe("open");
});

test("public CLI round-trip prepares, persists, reads and attaches real records", async () => {
  const f = await fixture();
  const invoke = async (operation: string, request: unknown) => {
    const file = path.join(f.root, "request.json"); await fs.writeFile(file, JSON.stringify(request));
    const p = spawnSync(cli, ["exploration", operation, "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", file], { encoding: "utf8" });
    expect(p.status).toBe(0);
    const result = JSON.parse(p.stdout); assertTrackerResult(result); return result;
  };
  const prepared = await invoke("prepare", { idea_ref: f.ref, concept_ids: ["reopen"] });
  const input = await record(f, ["reopen"]); input.selection = prepared.selection as Selection;
  const saved = await invoke("persist", input) as Saved;
  const reopened = await invoke("read", { idea_ref: f.ref, id: input.id }) as Saved;
  expect(reopened.exploration.record.findings[0].citations[0].url).toBe("https://www.w3.org/TR/WCAG22/");
  expect(await invoke("attach", { idea_ref: f.ref, id: input.id, expected_sha256: saved.exploration.sha256 })).toMatchObject({ persisted: true, attached: true });
});

test("invalid and stale selections cannot redirect research or mutate idea bytes", async () => {
  const f = await fixture();
  for (const input of [{ concept_ids: [] }, { concept_ids: ["missing"] }, { concept_ids: ["keep", "keep"] }, { concept_ids: [0] }, { expected_sha256: "0".repeat(64) }, { approved: true }]) {
    await expect(explorationOperation(f, "prepare", { idea_ref: f.ref, ...input })).rejects.toThrow();
  }
  for (const ref of ["../ideas/note.md", "/tracker/ideas/note.md", "tracker/tickets/note.md", "shared://tracker/ideas/note.md", "https://example.com/note.md", "tracker/ideas/%2e%2e.md", "tracker/ideas/../note.md"]) await expect(explorationOperation(f, "prepare", { idea_ref: ref })).rejects.toThrow();
  const input = await record(f, ["keep"]);
  for (const change of [{ repository: "github.com/other/repo" }, { idea_ref: "tracker/ideas/other.md" }, { idea_id: "other" }, { concepts: [{ id: "keep", text: "Changed wording" }] }, { concepts: [{ id: "missing", text: "Keep notes" }] }, { scope: "whole" }]) {
    await expect(explorationOperation(f, "persist", { ...input, selection: { ...input.selection, ...change } })).rejects.toThrow();
  }
  expect((await readIdea(f))[0].sha256).toBe(f.idea.sha256);
  await ideaOperation(f, "update", "note", { approved: true, expected_sha256: f.idea.sha256, fields: { title: "Updated" } });
  await expect(explorationOperation(f, "persist", input)).rejects.toThrow("changed");
});

test("attachment accepts supporting links only and preserves authored comments and scope", async () => {
  const f = await fixture();
  const input = await record(f, ["keep"]);
  const saved = await explorationOperation(f, "persist", input) as Saved;
  const selector = { idea_ref: f.ref, id: input.id, expected_sha256: saved.exploration.sha256 };
  for (const extra of [{ approved: true }, { fields: { status: "done" } }, { label: "CLARIFIED" }, { concepts: [] }]) await expect(explorationOperation(f, "attach", { ...selector, ...extra })).rejects.toThrow();
  expect(await explorationOperation(f, "attach", { ...selector, expected_sha256: "0".repeat(64) })).toMatchObject({ ok: false, persisted: true, attached: false });
  expect((await readIdea(f))[0].sha256).toBe(f.idea.sha256);
  const source = f.idea.source.replace("concepts:", "# authored concept comment\nconcepts:") + "\nAuthored body.\n";
  // Use the Markdown interface for authored fixture content too.
  const p = spawnSync("mq", ["--allow-http-import", "--lockfile", fileURLToPath(new URL("../mq.lock", import.meta.url)), "-I", "raw", "-F", "raw", "-o", f.idea.path, 'import "github.com/harehare/okf.mq" | .'], { input: source, encoding: "utf8" });
  expect(p.status).toBe(0);
  const current = await record(f, ["keep"]); current.id = "current";
  const persisted = await explorationOperation(f, "persist", current) as Saved;
  expect(await explorationOperation(f, "attach", { idea_ref: f.ref, id: current.id, expected_sha256: persisted.exploration.sha256 })).toMatchObject({ attached: true });
  const fresh = (await readIdea(f))[0];
  expect(fresh.source).toContain("# authored concept comment"); expect(fresh.source).toEndWith("Authored body.\n");
  expect(fresh.record.concepts[0]).toMatchObject({ id: "keep", text: "Keep notes", checked: false, custom: "retain" });
  expect(fresh.record.concepts[1]).toEqual(f.idea.record.concepts[1]);
});

test("missing, failed, invalid and out-of-scope results never gain success links", async () => {
  const f = await fixture(); const input = await record(f, ["keep"]);
  await expect(explorationOperation(f, "attach", { idea_ref: f.ref, id: "missing", expected_sha256: "0".repeat(64) })).rejects.toThrow();
  for (const fields of [{ schemaVersion: "tracker-exploration/v99" }, { findings: [] }, { findings: [{ ...input.findings[0], concept_id: "reopen" }] }, { questions: [{ concept_id: "reopen", question: "Outside scope?" }] }, { findings: [{ ...input.findings[0], citations: [] }] }, { findings: [{ ...input.findings[0], citations: [{ title: "Unsafe", url: "https://secret@example.com/doc" }] }] }, { status: "failed" }, { coverage: [] }]) await expect(explorationOperation(f, "persist", { ...input, ...fields })).rejects.toThrow();
  const saved = await explorationOperation(f, "persist", { ...input, status: "failed", failure_reason: "Primary source unavailable" }) as Saved;
  expect(await explorationOperation(f, "attach", { idea_ref: f.ref, id: input.id, expected_sha256: saved.exploration.sha256 })).toMatchObject({ ok: false, attached: false, persisted: true });
  expect((await readIdea(f))[0].sha256).toBe(f.idea.sha256);
});

test("partial persistence reports the saved record when locking or freshness prevents attachment", async () => {
  const f = await fixture(); const input = await record(f);
  const saved = await explorationOperation(f, "persist", input) as Saved;
  const selector = { idea_ref: f.ref, id: input.id, expected_sha256: saved.exploration.sha256 };
  const lock = await fs.open(`${f.idea.path}.lock`, "wx");
  try { expect(await explorationOperation(f, "attach", selector)).toMatchObject({ ok: false, persisted: true, attached: false, exploration: { ref: saved.exploration.ref } }); }
  finally { await lock.close(); await fs.unlink(`${f.idea.path}.lock`); }
  expect((await readIdea(f))[0].sha256).toBe(f.idea.sha256);
  await ideaOperation(f, "update", "note", { approved: true, expected_sha256: f.idea.sha256, fields: { title: "Changed after research" } });
  expect(await explorationOperation(f, "attach", selector)).toMatchObject({ ok: false, persisted: true, attached: false });
  expect((await explorationOperation(f, "read", { idea_ref: f.ref, id: input.id }) as Saved).exploration.record).toEqual(input);
  await expect(explorationOperation(f, "persist", { ...await record(f), id: input.id })).rejects.toThrow();
});

test("question-only research adds clarification without a citation or resolution", async () => {
  const f = await fixture();
  const input = await record(f, ["keep"]);
  input.findings = [];
  input.questions = [{ concept_id: "keep", question: "Which retention period is required?" }];
  const saved = await explorationOperation(f, "persist", input) as Saved;
  expect(await explorationOperation(f, "attach", { idea_ref: f.ref, id: input.id, expected_sha256: saved.exploration.sha256 })).toMatchObject({ ok: true, attached: true });
  const fresh = (await readIdea(f))[0];
  expect(fresh.record.concepts[0].evidence_links).toEqual([{ label: "NEEDS CLARIFICATION", ref: saved.exploration.ref, exploration_id: input.id }]);
  expect(fresh.record.status).toBe("open");
});

test("an unavailable idea leaves persisted research readable and attachment reports partial state", async () => {
  const f = await fixture();
  const input = await record(f);
  const saved = await explorationOperation(f, "persist", input) as Saved;
  await fs.unlink(f.idea.path);
  expect(await explorationOperation(f, "attach", { idea_ref: f.ref, id: input.id, expected_sha256: saved.exploration.sha256 })).toMatchObject({ ok: false, persisted: true, attached: false });
  const reopened = await explorationOperation(f, "read", { idea_ref: f.ref, id: input.id }) as Saved;
  expect(reopened.exploration.record).toEqual(input);
});

test("unsafe exploration paths and persisted identity changes reject without links", async () => {
  const f = await fixture(); const input = await record(f);
  for (const id of ["../escape", "/absolute", "x/y", "x\\y", "%2e%2e"]) await expect(explorationOperation(f, "persist", { ...input, id })).rejects.toThrow();
  const outside = path.join(f.root, "outside"); await fs.mkdir(outside);
  await fs.symlink(outside, path.join(f.repository, "tracker/explorations"));
  await expect(explorationOperation(f, "persist", input)).rejects.toThrow("symlink");
  expect(await fs.readdir(outside)).toEqual([]);
  await fs.unlink(path.join(f.repository, "tracker/explorations"));
  const saved = await explorationOperation(f, "persist", input) as Saved;
  await fs.rename(saved.exploration.path, path.join(path.dirname(saved.exploration.path), "renamed.md"));
  await expect(explorationOperation(f, "read", { idea_ref: f.ref, id: "renamed" })).rejects.toThrow("identity");
  expect((await readIdea(f))[0].sha256).toBe(f.idea.sha256);
});
