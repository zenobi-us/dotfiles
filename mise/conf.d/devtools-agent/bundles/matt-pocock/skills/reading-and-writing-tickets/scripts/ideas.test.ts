import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveSharedContext, resolveContextRecord, slugifyGitRemote } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { assertRecord } from "./record-schema.ts";
import { ideaOperation } from "./ideas.ts";
import { assertTrackerResult } from "./validate-result.ts";

const roots: string[] = [];
const cli = fileURLToPath(new URL("./records.ts", import.meta.url));
const origin = "https://github.com/idea-tests/capture.git";
const original = '  Keep “exact” text: # [notes]\nnext line.  ';
const input = { schemaVersion: "tracker-idea/v1", id: "note", title: "A note", original, expansion: "Keep the note.\n\nReopen its concepts later.", concepts: [{ id: "exact", text: "Keep exact text", custom: { label: "retain" } }, { id: "reopen", text: "Reopen concepts" }], suggestions: ["Explore a search interface"], relationships: [{ kind: "initiative", name: "Launch", ref: "tracker/initiatives/launch/index.md" }, { kind: "ticket", name: "Remote", ref: "https://example.com/issues/42" }, { kind: "initiative", name: "Moon Garden" }], custom: { nested: ["authored"] } };
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

async function fixture(store: "repository" | "shared" | "mixed" = "repository", external = false, historical = false) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ideas-test-")); roots.push(root);
  const repository = path.join(root, "repo");
  const sharedContextBase = path.join(root, "shared");
  const sharedRoot = path.join(sharedContextBase, slugifyGitRemote(origin));
  await fs.mkdir(repository); await fs.mkdir(sharedRoot, { recursive: true });
  execFileSync("git", ["init", "-q", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", origin]);
  const lines = [historical ? "schema = 2" : 'schemaVersion = "shared-context-routes/v3"', '# authored route comment', 'custom = "preserve"'];
  for (const kind of ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"]) {
    const adapter = kind === "tickets" ? (external ? "jira" : "local-markdown") : ["alignment", "initiatives"].includes(kind) ? "markdown" : "files";
    const selected = store === "shared" || (store === "mixed" && kind === "initiatives") ? "shared" : "repository";
    lines.push(`[records.${kind}]`, `adapter = "${adapter}"`, ...(kind === "tickets" && external ? [] : [`store = "${selected}"`]));
  }
  const config = lines.join("\n");
  await fs.writeFile(path.join(repository, ".context-routes.toml"), config);
  return { root, repository, sharedContextBase, sharedRoot, config };
}

async function call(f: { repository: string; sharedContextBase: string; root: string }, operation: string, request?: unknown, id = "note", format: "json" | "human" = "json") {
  const args = [operation, "--repository", f.repository, "--shared-context-base", f.sharedContextBase, ...(operation === "list" ? ["--ideas"] : ["--idea", id])];
  if (request !== undefined) { const file = path.join(f.root, "request.json"); await fs.writeFile(file, JSON.stringify(request)); args.push("--request", file); }
  args.push("--format", format);
  const process = spawnSync(cli, args, { encoding: "utf8" });
  if (process.error) throw process.error;
  if (format === "human") return { exit: process.status, result: null, text: process.stdout };
  const result = JSON.parse(process.stdout);
  const value: unknown = result;
  assertTrackerResult(value);
  return { exit: process.status, result, text: process.stdout };
}

for (const [store, external, historical] of [["repository", false, false], ["shared", false, true], ["mixed", true, false]] as const) {
  test(`public capture/read/list preserve content and existing ${store} routes, external=${external}`, async () => {
    const f = await fixture(store, external, historical);
    const exec = async (command: string, args: string[], cwd?: string) => { const p = spawnSync(command, args, { cwd: cwd ?? f.repository, encoding: "utf8" }); return { stdout: p.stdout, code: p.status ?? 1 }; };
    const context = (await resolveSharedContext(exec, f.repository, f.sharedContextBase))!;
    const collection = await resolveContextRecord(context, { kind: "ideas" });
    const target = await resolveContextRecord(context, { kind: "idea", id: "note" });
    expect(collection).toMatchObject({ schemaVersion: "shared-context-resolution/v1", kind: "ideas", adapter: "markdown", store: store === "repository" ? "repository" : "shared", publication: store === "repository" ? "repository" : "push-if-remote" });
    expect(target.path).toBe(path.join(store === "repository" ? f.repository : f.sharedRoot, "tracker/ideas/note.md"));
    expect((await call(f, "list")).result.ideas).toEqual([]);
    const saved = await call(f, "create", input);
    expect(saved.exit).toBe(0);
    expect(saved.result.ideas[0].record).toEqual({ ...input, repository: "github.com/idea-tests/capture", status: "open" });
    expect(saved.result.ideas[0].ref).toBe(store === "repository" ? "tracker/ideas/note.md" : "shared://tracker/ideas/note.md");
    expect(saved.result).toMatchObject({ schemaVersion: "tracker-result/v2", initiatives: [], tickets: [], changes: { fields: saved.result.ideas[0].record, dependency_edges_added: [], dependency_edges_removed: [] }, publication: { status: store === "repository" ? "required" : "local-only", store: target.store, rule: target.publication } });
    const reopened = await call(f, "read");
    expect(reopened.exit).toBe(0); expect(reopened.result.ideas[0].record.original).toBe(original);
    const listed = await call(f, "list");
    expect(listed.result.ideas[0].record).toEqual(reopened.result.ideas[0].record);
    for (const read of [reopened, listed]) expect(read.result).toMatchObject({ changes: null, publication: null });
    expect(await fs.readFile(target.path!, "utf8")).toBe(saved.result.ideas[0].source);
    const updated = await call(f, "update", { approved: true, expected_sha256: reopened.result.ideas[0].sha256, fields: { title: "Updated", expansion: input.expansion } });
    expect(updated.exit).toBe(0);
    expect(updated.result).toMatchObject({ changes: { fields: { title: "Updated" }, dependency_edges_added: [], dependency_edges_removed: [] }, publication: { status: store === "repository" ? "required" : "local-only" } });
    expect(updated.result.changes.fields).toEqual({ title: "Updated" });
    const unchanged = await call(f, "update", { approved: true, expected_sha256: updated.result.ideas[0].sha256, fields: { title: "Updated" } });
    expect(unchanged.result).toMatchObject({ changes: null, publication: null });
    expect(unchanged.result.ideas[0].source).toBe(updated.result.ideas[0].source);
    expect((await call(f, "check")).exit).toBe(0);
    expect(await fs.readFile(path.join(f.repository, ".context-routes.toml"), "utf8")).toBe(f.config);
    expect(await fs.stat(path.join(f.repository, "workflows")).catch(() => null)).toBeNull();
    expect(await fs.stat(path.join(f.sharedRoot, ".context-project.json")).catch(() => null)).toBeNull();
  });
}

for (const store of ["repository", "shared"] as const) test(`public human create/read/list show canonical ${store} idea references without mutating reads`, async () => {
  const f = await fixture(store);
  const prefix = store === "shared" ? "shared://" : "";
  for (const id of ["note", "second"]) {
    const created = await call(f, "create", { ...input, id }, id, "human");
    expect(created.exit).toBe(0);
    expect(created.text).toContain(`${prefix}tracker/ideas/${id}.md`);
    expect(created.text).toContain(`Publication: ${store === "repository" ? "required" : "local-only"}`);
  }
  const before = (await call(f, "list")).result.ideas;
  const read = await call(f, "read", undefined, "note", "human");
  expect(read.exit).toBe(0);
  expect(read.text).toContain(`${prefix}tracker/ideas/note.md`);
  expect(read.text).not.toContain("Publication:");
  const listed = await call(f, "list", undefined, "note", "human");
  expect(listed.exit).toBe(0);
  for (const idea of before) expect(listed.text).toContain(idea.ref);
  expect(listed.text).not.toContain("Publication:");
  expect((await call(f, "list")).result.ideas).toEqual(before);
});

test("public writes to a Git-backed shared store require publication without claiming a commit or push", async () => {
  const f = await fixture("shared");
  execFileSync("git", ["init", "-q", f.sharedRoot]);
  const created = await call(f, "create", input);
  expect(created.exit).toBe(0);
  expect(created.result.publication).toMatchObject({ status: "required", store: "shared", rule: "push-if-remote" });
  const updated = await call(f, "update", { approved: true, expected_sha256: created.result.ideas[0].sha256, fields: { title: "Changed" } });
  expect(updated.exit).toBe(0);
  expect(updated.result.changes.fields).toEqual({ title: "Changed" });
  expect(updated.result.publication.status).toBe("required");
});

test("approved update preserves original, concept identities, unknown metadata, comments and authored body", async () => {
  const f = await fixture();
  const saved = (await call(f, "create", input)).result.ideas[0];
  const source = saved.source.replace("schemaVersion:", "# authored comment\nschemaVersion:") + "\nAuthored body.  \n";
  execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], { input: source });
  const before = (await call(f, "read")).result.ideas[0];
  const update = { approved: true, expected_sha256: before.sha256, fields: { title: "Updated", concepts: [{ id: "reopen", text: "Open again" }, { id: "exact", text: "Preserve exact wording" }] } };
  const result = await call(f, "update", update);
  expect(result.exit).toBe(0);
  const after = result.result.ideas[0];
  expect(after.record.original).toBe(original);
  expect(after.record.custom).toEqual(input.custom);
  expect(after.record.concepts.map(({ meaning_revision, ...concept }: Record<string, unknown>) => concept)).toEqual([{ id: "reopen", text: "Open again" }, { id: "exact", text: "Preserve exact wording", custom: { label: "retain" } }]);
  expect(after.record.relationships).toEqual(input.relationships);
  expect(after.record.suggestions).toEqual(input.suggestions);
  expect(after.source).toContain("# authored comment"); expect(after.source).toEndWith("Authored body.  \n");
  for (const request of [update, { ...update, expected_sha256: after.sha256, approved: false }, { ...update, expected_sha256: after.sha256, fields: { original: "replace" } }, { ...update, expected_sha256: after.sha256, fields: { concepts: [{ id: "changed", text: "Wrong identity" }] } }, { ...update, expected_sha256: after.sha256, fields: { status: "done" } }]) {
    expect((await call(f, "update", request)).exit).toBe(1);
    expect((await call(f, "read")).result.ideas[0].sha256).toBe(after.sha256);
  }
});

test("public concept wording and display order preserve authored item comments", async () => {
  const f = await fixture();
  const saved = (await call(f, "create", input)).result.ideas[0];
  const source = saved.source
    .replace("concepts:\n", "concepts: # checklist comment\n")
    .replace("  - id: exact", "  # exact block comment\n  - id: exact # exact identity comment")
    .replace("text: Keep exact text", "text: Keep exact text # exact wording comment")
    .replace("label: retain", "# nested metadata block comment\n      label: retain # nested metadata value comment")
    .replace("text: Reopen concepts", "text: Reopen concepts # reopen wording comment") + "\nAuthored body.  \n";
  execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], { input: source });
  let before = (await call(f, "read")).result.ideas[0];
  for (const concepts of [
    [{ id: "exact", text: "Preserve exact wording" }, { id: "reopen", text: "Reopen concepts" }],
    [{ id: "reopen", text: "Reopen concepts" }, { id: "exact", text: "Preserve exact wording" }],
  ]) {
    const result = await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { concepts } });
    expect(result.exit).toBe(0);
    const after = (await call(f, "read")).result.ideas[0];
    expect({ ...after.record, concepts: after.record.concepts.map(({ meaning_revision, ...concept }: Record<string, unknown>) => concept) }).toEqual({ ...saved.record, concepts: concepts.map(concept => ({ ...input.concepts.find(item => item.id === concept.id), text: concept.text })) });
    for (const comment of ["checklist comment", "exact block comment", "exact identity comment", "exact wording comment", "nested metadata block comment", "nested metadata value comment", "reopen wording comment"]) {
      expect(before.source).toContain(`# ${comment}`);
      expect(after.source).toContain(`# ${comment}`);
    }
    expect(after.source).toContain("text: Preserve exact wording # exact wording comment");
    expect(after.source).toContain("label: retain # nested metadata value comment");
    expect(after.source).toEndWith("Authored body.  \n");
    before = after;
  }
});

test("public suggestion list edits preserve comments and match duplicate occurrences in saved order", async () => {
  const f = await fixture();
  const suggestions = ["Search", "Compare", "Search"];
  const saved = (await call(f, "create", { ...input, suggestions })).result.ideas[0];
  const source = saved.source.replace(
    "suggestions:\n  - Search\n  - Compare\n  - Search\n",
    "suggestions: # suggestions sequence\n  # first search block\n  - Search # first search inline\n  # compare block\n  - Compare # compare inline\n  # second search block\n  - Search # second search inline\n"
  ).replace("nested:\n", "nested: # unrelated metadata\n") + "\nSuggestion body.  \n";
  execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], { input: source });
  let before = (await call(f, "read")).result.ideas[0];
  expect(before.source).toBe(source);
  const operations = [
    { fields: { title: "Suggestion note" }, suggestions, second: true },
    { fields: { suggestions: ["Search", "Compare", "Search", "Discuss"] }, suggestions: ["Search", "Compare", "Search", "Discuss"], second: true },
    { fields: { suggestions: ["Compare", "Search", "Discuss", "Search"] }, suggestions: ["Compare", "Search", "Discuss", "Search"], second: true },
    { fields: { suggestions: ["Compare", "Search", "Discuss"] }, suggestions: ["Compare", "Search", "Discuss"], second: false },
  ];
  for (const operation of operations) {
    const updated = await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: operation.fields });
    expect(updated.exit).toBe(0);
    expect(updated.result.changes.fields).toEqual(operation.fields);
    expect(updated.result.publication).toMatchObject({ status: "required", ref: saved.ref });
    const reopened = await call(f, "read");
    expect(reopened.exit).toBe(0);
    expect(reopened.result).toMatchObject({ changes: null, publication: null });
    const after = reopened.result.ideas[0];
    expect(after.record).toEqual({ ...saved.record, title: "Suggestion note", suggestions: operation.suggestions });
    expect(after.source).toBe(updated.result.ideas[0].source);
    expect(await fs.readFile(saved.path, "utf8")).toBe(after.source);
    for (const comment of ["suggestions sequence", "first search block", "first search inline", "compare block", "compare inline", "unrelated metadata"]) {
      expect(after.source).toContain(`# ${comment}`);
    }
    expect(after.source).toContain("- Search # first search inline");
    expect(after.source).toContain("- Compare # compare inline");
    for (const comment of ["second search block", "second search inline"]) expect(after.source.includes(`# ${comment}`)).toBe(operation.second);
    if (operation.second) expect(after.source.indexOf("# first search inline")).toBeLessThan(after.source.indexOf("# second search inline"));
    expect(after.source).toEndWith("Suggestion body.  \n");
    before = after;
  }
  const unchanged = await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { suggestions: before.record.suggestions } });
  expect(unchanged.exit).toBe(0);
  expect(unchanged.result).toMatchObject({ changes: null, publication: null });
  expect(unchanged.result.ideas[0].source).toBe(before.source);
  const reopened = await call(f, "read");
  expect(reopened.result.ideas[0]).toEqual(before);
  expect(await fs.readFile(saved.path, "utf8")).toBe(before.source);
});

test("public relationship add, update and remove preserve retained authored comments", async () => {
  const f = await fixture();
  const relationships = [
    { kind: "ticket", name: "Canonical", ref: "tracker/tickets/linked.md", custom: { source: "canonical" } },
    { kind: "initiative", name: "Unresolved", custom: { source: "unresolved" } },
    { kind: "ticket", name: "Remove me" },
  ];
  const saved = (await call(f, "create", { ...input, relationships })).result.ideas[0];
  const source = saved.source
    .replace("relationships:\n", "relationships: # relationships comment\n")
    .replace("name: Canonical", "# canonical name block comment\n    name: Canonical # canonical name comment")
    .replace("source: canonical", "source: canonical # canonical metadata comment")
    .replace("name: Unresolved", "name: Unresolved # unresolved name comment")
    .replace("source: unresolved", "# unresolved metadata block comment\n      source: unresolved # unresolved metadata comment")
    .replace("name: Remove me", "name: Remove me # selected removal comment") + "\nRelationship body.  \n";
  execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], { input: source });
  let before = (await call(f, "read")).result.ideas[0];
  const addition = { kind: "ticket", name: "Added", custom: { source: "added" } };
  const corrected = [{ ...relationships[0], name: "Corrected canonical" }, { ...relationships[1], name: "Corrected unresolved" }];
  const operations = [
    { edits: { add: [addition] }, expected: [...relationships, addition] },
    {
      edits: {
        update: [
          { match: { kind: "ticket", ref: "tracker/tickets/linked.md" }, fields: { name: "Corrected canonical" } },
          { match: { kind: "initiative", name: "Unresolved" }, fields: { name: "Corrected unresolved" } },
        ]
      }, expected: [...corrected, relationships[2], addition]
    },
    { edits: { remove: [{ kind: "ticket", name: "Remove me" }] }, expected: [...corrected, addition] },
  ];
  for (const { edits, expected } of operations) {
    const result = await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { relationships: edits } });
    expect(result.exit).toBe(0);
    const after = (await call(f, "read")).result.ideas[0];
    expect(after.record).toEqual({ ...saved.record, relationships: expected });
    for (const comment of ["relationships comment", "canonical name block comment", "canonical name comment", "canonical metadata comment", "unresolved name comment", "unresolved metadata block comment", "unresolved metadata comment"]) {
      expect(before.source).toContain(`# ${comment}`);
      expect(after.source).toContain(`# ${comment}`);
    }
    expect(after.source.includes("# selected removal comment")).toBe(!edits.remove);
    expect(after.source).toEndWith("Relationship body.  \n");
    before = after;
  }
});

test("public wording and order corrections cannot replace or add unknown concept metadata", async () => {
  const f = await fixture();
  expect((await call(f, "create", input)).exit).toBe(0);
  const saved = (await call(f, "read")).result.ideas[0];
  let before = saved;
  for (const [index, metadata] of [
    { custom: null },
    { custom: { label: "replacement", nested: { source: "submitted" } } },
    { submitted: { source: "new" } },
  ].entries()) {
    const exact = { id: "exact", text: `Corrected wording ${index}`, ...metadata };
    const reopen = { id: "reopen", text: "Reopen concepts", ...metadata };
    const concepts = index % 2 === 0 ? [reopen, exact] : [exact, reopen];
    const result = await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { concepts } });
    expect(result.exit).toBe(0);
    const after = (await call(f, "read")).result.ideas[0];
    const expected = concepts.map(concept => ({
      ...input.concepts.find(item => item.id === concept.id),
      text: concept.text,
    }));
    expect({ ...after.record, concepts: after.record.concepts.map(({ meaning_revision, ...concept }: Record<string, unknown>) => concept) }).toEqual({ ...saved.record, concepts: expected });
    expect(result.result.ideas[0].record).toEqual(after.record);
    before = after;
  }
});

for (const relationship of [
  { kind: "ticket", name: "Authored ticket", ref: "tracker/tickets/authored.md", custom: { source: "authored" } },
  { kind: "initiative", name: "Unknown initiative", custom: { source: "authored" } },
]) {
  test(`public relationship correction preserves metadata for ${relationship.ref ? "canonical" : "unresolved"} relationships`, async () => {
    const f = await fixture();
    const saved = await call(f, "create", { ...input, relationships: [relationship] });
    expect(saved.exit).toBe(0);
    const before = (await call(f, "read")).result.ideas[0];
    const match = relationship.ref ? { kind: relationship.kind, ref: relationship.ref } : { kind: relationship.kind, name: relationship.name };
    expect((await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { relationships: { update: [{ match, fields: { name: "Corrected name" } }] } } })).exit).toBe(0);
    const after = (await call(f, "read")).result.ideas[0];
    expect(after.record).toEqual({ ...before.record, relationships: [{ ...relationship, name: "Corrected name" }] });
  });
}

test("public ambiguous and unmatched relationship corrections reject without changing saved bytes", async () => {
  const f = await fixture();
  const relationship = { kind: "initiative", name: "Same name", custom: { source: "authored" } };
  const canonical = { ...relationship, ref: "tracker/initiatives/same/index.md" };
  expect((await call(f, "create", { ...input, relationships: [relationship, { ...relationship, custom: { source: "other" } }, canonical, { ...canonical, name: "Other name" }] })).exit).toBe(0);
  const before = (await call(f, "read")).result.ideas[0];
  for (const relationships of [
    { update: [{ match: { kind: "initiative", name: "Same name" }, fields: { name: "Corrected" } }] },
    { update: [{ match: { kind: "initiative", ref: canonical.ref }, fields: { name: "Corrected" } }] },
    { update: [{ match: { kind: "initiative", name: "New name" }, fields: { name: "Corrected" } }] },
    [{ kind: "initiative", name: "Corrected" }],
  ]) {
    expect((await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { title: "Must not save", relationships } })).exit).toBe(1);
    expect((await call(f, "read")).result.ideas[0].source).toBe(before.source);
  }
});

test("public relationship removal is explicit and additions preserve retained metadata", async () => {
  const f = await fixture();
  const relationships = input.relationships.map(item => ({ ...item, custom: { source: "authored" } }));
  expect((await call(f, "create", { ...input, relationships })).exit).toBe(0);
  const before = (await call(f, "read")).result.ideas[0];
  const match = { kind: "initiative", name: "Moon Garden" };
  const addition = { kind: "ticket", name: "Added", custom: { source: "new" } };
  expect((await call(f, "update", { approved: true, expected_sha256: before.sha256, fields: { relationships: { remove: [match], add: [addition] } } })).exit).toBe(0);
  const after = (await call(f, "read")).result.ideas[0];
  expect(after.record.relationships).toEqual([...relationships.slice(0, 2), addition]);
  expect((await call(f, "update", { approved: true, expected_sha256: after.sha256, fields: { relationships: { update: [{ match: { kind: "ticket", name: "Added" }, fields: { name: "Corrected" } }], remove: [{ kind: "ticket", name: "Added" }] } } })).exit).toBe(1);
  expect((await call(f, "read")).result.ideas[0].source).toBe(after.source);
  expect((await call(f, "update", { approved: true, expected_sha256: after.sha256, fields: { relationships: { remove: [...relationships.slice(0, 2).map(item => ({ kind: item.kind, ref: item.ref })), { kind: "ticket", name: "Added" }] } } })).exit).toBe(0);
  expect((await call(f, "read")).result.ideas[0].record.relationships).toEqual([]);
});

test("public writes reject schemas, duplicate concepts, execution fields, identity changes and unsafe references", async () => {
  const f = await fixture();
  const invalid = [
    { ...input, schemaVersion: "tracker-idea/v99" }, { ...input, schema: "tracker-idea/v1" },
    { ...input, concepts: [{ id: "same", text: "First" }, { id: "same", text: "Second" }] },
    { ...input, id: "different" }, { ...input, repository: "github.com/other/repo" }, { ...input, status: "done" },
    { ...input, expansion: "One\n\nTwo\n\nThree" },
    { ...input, relationships: [{ kind: "ticket", name: "Escape", ref: "shared://../outside.md" }] },
    ...["work_status", "blocked_by", "triage", "parent", "sequence", "claim", "claims", "claimed_by", "receipt", "receipts", "workflow", "coverage"].map(field => ({ ...input, [field]: "forbidden" }))
  ];
  for (const request of invalid) {
    await expect(ideaOperation(f, "create", "note", request)).rejects.toThrow();
    expect(await fs.stat(path.join(f.repository, "tracker/ideas/note.md")).catch(() => null)).toBeNull();
  }
  expect((await call(f, "create", input)).exit).toBe(0);
  const before = (await call(f, "read")).result.ideas[0];
  expect((await call(f, "create", input)).exit).toBe(1);
  expect((await call(f, "read")).result.ideas[0].sha256).toBe(before.sha256);
  expect(() => assertRecord({ ...input, repository: "github.com/idea-tests/capture", status: "open", work_status: "claimed" }, "idea")).toThrow();
});

test("typed resolver and record APIs reject traversal and escaping symlinks", async () => {
  const f = await fixture();
  for (const id of ["../outside", "/absolute", "..", "a/b", "a\\b", "C:drive"]) expect((await call(f, "read", undefined, id)).exit).toBe(1);
  await expect(ideaOperation(f, "read", "bad\0id")).rejects.toThrow("Invalid id");
  await fs.mkdir(path.join(f.repository, "tracker"));
  const outside = path.join(f.root, "outside"); await fs.mkdir(outside);
  await fs.symlink(outside, path.join(f.repository, "tracker/ideas"));
  expect((await call(f, "list")).exit).toBe(1);
  expect((await call(f, "create", input)).exit).toBe(1);
  expect(await fs.readdir(outside)).toEqual([]);
});

test("public read and list reject persisted unknown schemas without rewriting", async () => {
  const f = await fixture();
  const saved = (await call(f, "create", input)).result.ideas[0];
  const bad = saved.source.replace("tracker-idea/v1", "tracker-idea/v99");
  execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], { input: bad });
  expect((await call(f, "read")).exit).toBe(1); expect((await call(f, "list")).exit).toBe(1);
  const preserved = execFileSync("mq", ["--allow-http-import", "--no-lockfile", "-I", "raw", "-F", "raw", 'import "github.com/harehare/okf.mq" | .', saved.path], { encoding: "utf8" });
  expect(preserved).toBe(bad);
});
