// Exercise owning commands at the citation and preservation boundaries, not prose wording.
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const router = fileURLToPath(new URL("./router.ts", import.meta.url));
const directories: string[] = [];
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))); });

async function fixture(): Promise<{ directory: string; source: string; other: string; conflict: string }> {
  const directory = await mkdtemp(join(tmpdir(), "canon-records-"));
  directories.push(directory);
  const names = ["current-source.md", "other-source.md", "current-conflict.md", "historical-source.md", "historical-conflict.md"];
  for (const name of names) await writeFile(join(directory, name), await readFile(new URL(`../examples/${name}`, import.meta.url)));
  return { directory, source: join(directory, names[0]!), other: join(directory, names[1]!), conflict: join(directory, names[2]!) };
}

function run(...args: string[]): { code: number; stdout: string; stderr: string } {
  const result = Bun.spawnSync([process.execPath, "--install=fallback", router, ...args], { stdout: "pipe", stderr: "pipe" });
  return { code: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
}

test("conflict check retains both source boundaries, citations and uncertainty", async () => {
  const { source, other, conflict } = await fixture();
  const before = await Promise.all([source, other, conflict].map(path => readFile(path)));
  const result = run("check-conflict", conflict, source, other);
  expect(result.code).toBe(0);
  const report = JSON.parse(result.stdout);
  expect(report.status).toBe("unresolved");
  expect(report.selected).toBeNull();
  expect(report.claims.map((claim: { source: string; canon: string; locator: string; uncertainty: string | null }) => [claim.source, claim.canon, claim.locator, claim.uncertainty])).toEqual([
    ["source.harbour-register", "official-primary", "page 4", null],
    ["source.harbour-guide", "secondary", "section Gate hours", "The guide does not identify its primary evidence."],
  ]);
  expect(await Promise.all([source, other, conflict].map(path => readFile(path)))).toEqual(before);
});

test("claim extensions cannot replace resolved citation identity or attribution", async () => {
  const { directory, source, other, conflict } = await fixture();
  const original = (await readFile(source, "utf8")).replace("    text:", "    source: source.forged\n    claim: invented\n    title: Forged title\n    publisher: Forged publisher\n    url: https://forged.example\n    file: forged.txt\n    accessed: '1900-01-01'\n    extra: {translator: Example}\n    text:");
  await writeFile(source, original);
  const before = JSON.parse(run("read", source).stdout);
  const result = run("check-conflict", conflict, source, other);
  expect(result.code).toBe(0);
  const claim = JSON.parse(result.stdout).claims[0];
  expect([claim.source, claim.claim]).toEqual(["source.harbour-register", "gate-closure"]);
  for (const field of ["title", "publisher", "url", "file", "accessed"]) {
    expect(claim[field]).toEqual(before.metadata[field]);
  }
  expect([claim.id, claim.text, claim.canon, claim.locator, claim.uncertainty]).toEqual([
    "gate-closure", before.metadata.claims[0].text, "official-primary", "page 4", null,
  ]);
  expect(claim.extra).toBeUndefined();
  expect(await readFile(source, "utf8")).toBe(original);
  const request = join(directory, "request.json");
  await writeFile(request, JSON.stringify({ note: "Keep authored extensions." }));
  expect(run("append-note", source, request).code).toBe(0);
  expect(await readFile(source, "utf8")).toBe(`${original}\nKeep authored extensions.\n`);
  expect(JSON.parse(run("read", source).stdout).metadata).toEqual(before.metadata);
});

test("obsolete identity fields reject current and historical records without changing bytes", async () => {
  const { directory, source, conflict } = await fixture();
  const request = join(directory, "request.json");
  await writeFile(request, JSON.stringify({ note: "Must not be appended." }));
  for (const path of [source, conflict, join(directory, "historical-source.md"), join(directory, "historical-conflict.md")]) {
    const original = await readFile(path, "utf8");
    for (const identity of ["unexpected-record/v999", "canon-source-record/v2", "null", "''"]) {
      const content = original.startsWith("---\n")
        ? original.replace("---\n", `---\nschema: ${identity}\n`)
        : `---\nschema: ${identity}\n---\n${original}`;
      await writeFile(path, content);
      expect(run("read", path).code).toBe(1);
      expect(run("append-note", path, request).code).toBe(1);
      expect(await readFile(path, "utf8")).toBe(content);
    }
  }
});

test("missing citations and duplicate source IDs cannot establish a conflict decision", async () => {
  const { source, other, conflict } = await fixture();
  expect(run("check-conflict", conflict, source, source).code).toBe(1);
  const missing = (await readFile(conflict, "utf8")).replace("claim: gate-closure", "claim: absent");
  await writeFile(conflict, missing);
  expect(run("check-conflict", conflict, source, other).code).toBe(1);
  expect(await readFile(conflict, "utf8")).toBe(missing);
});

test("a selected claim requires preserved competing claims and project evidence", async () => {
  const { conflict } = await fixture();
  const original = await readFile(conflict, "utf8");
  const resolved = original.replace("status: unresolved", "status: resolved").replace("selected: null", "selected: {source: source.harbour-register, claim: gate-closure}").replace("handling: null", "handling: Use the register for night access.");
  await writeFile(conflict, resolved);
  expect(run("read", conflict).code).toBe(1);
  await writeFile(conflict, resolved.replace("evidence: []", "evidence: ['CONTEXT.md#gate-policy']"));
  const supported = JSON.parse(run("read", conflict).stdout);
  expect(supported.metadata.selected).toEqual({ source: "source.harbour-register", claim: "gate-closure" });
  expect(supported.metadata.claims).toEqual([
    { source: "source.harbour-register", claim: "gate-closure" },
    { source: "source.harbour-guide", claim: "gate-closure" },
  ]);
  await writeFile(conflict, resolved.replace("claim: gate-closure}", "claim: absent}").replace("evidence: []", "evidence: ['CONTEXT.md#gate-policy']"));
  expect(run("read", conflict).code).toBe(1);
});

test("uncertainty and original additions cannot become unsupported official facts", async () => {
  const { source } = await fixture();
  const original = await readFile(source, "utf8");
  for (const content of [
    original.replace("kind: source-claim", "kind: original-addition"),
    original.replace("locator: 'page 4'", "locator: null"),
    original.replace("canon: official-primary\n    kind: source-claim", "canon: secondary\n    kind: source-claim"),
  ]) {
    await writeFile(source, content);
    expect(run("read", source).code).toBe(1);
  }
});

test("authorised commentary retains all preexisting bytes and cannot replace metadata", async () => {
  const { directory, source } = await fixture();
  const original = (await readFile(source, "utf8")).replace("title: Harbour Register", "# Authored attribution comment\nextra: {translator: Example, order: [b, a]}\ntitle: Harbour Register");
  await writeFile(source, original);
  const request = join(directory, "request.json");
  await writeFile(request, JSON.stringify({ note: "## Project interpretation\nThe council motive remains uncertain." }));
  const before = JSON.parse(run("read", source).stdout);
  expect(run("append-note", source, request).code).toBe(0);
  const changed = await readFile(source, "utf8");
  expect(changed).toBe(`${original}\n## Project interpretation\nThe council motive remains uncertain.\n`);
  expect(JSON.parse(run("read", source).stdout).metadata).toEqual(before.metadata);
  await writeFile(request, JSON.stringify({ note: "Replace evidence", claims: [] }));
  expect(run("append-note", source, request).code).toBe(1);
  expect(await readFile(source, "utf8")).toBe(changed);
});

test("both historical templates read without conversion and reject mutation", async () => {
  const { directory } = await fixture();
  const request = join(directory, "request.json");
  await writeFile(request, JSON.stringify({ note: "Unauthorised conversion" }));
  for (const [name, contract] of [["historical-source.md", "canon-source-record/v1"], ["historical-conflict.md", "canon-reconciliation/v1"]]) {
    const path = join(directory, name!);
    const original = await readFile(path);
    const result = run("read", path);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).contract).toBe(contract);
    expect(run("append-note", path, request).code).toBe(1);
    expect(await readFile(path)).toEqual(original);
    expect(run("create", path, join(directory, `copy-${name}`)).code).toBe(1);
  }
});

test("unknown, ambiguous, relabelled and immutable inputs preserve bytes", async () => {
  const { directory, source } = await fixture();
  const current = await readFile(source, "utf8");
  const historical = await readFile(join(directory, "historical-source.md"), "utf8");
  const oldConflict = await readFile(join(directory, "historical-conflict.md"), "utf8");
  const request = join(directory, "request.json");
  await writeFile(request, JSON.stringify({ note: "Keep history" }));
  for (const content of [current.replace("/v2", "/v99"), current.replace("schemaVersion: canon-source-record/v2", "schemaVersion: null"), historical.replace("---\n", "---\nschemaVersion: canon-source-record/v2\n"), historical + "\n" + oldConflict, current.replace("schemaVersion:", "immutable: true\nschemaVersion:")]) {
    await writeFile(source, content);
    expect(run("append-note", source, request).code).toBe(1);
    expect(await readFile(source, "utf8")).toBe(content);
  }
  const evidence = join(directory, "evidence");
  await mkdir(evidence);
  const path = join(evidence, "source.md");
  await writeFile(path, current);
  expect(run("append-note", path, request).code).toBe(1);
  expect(await readFile(path, "utf8")).toBe(current);
});

test("create publishes current bytes exclusively and refuses existing records", async () => {
  const { directory, source } = await fixture();
  const destination = join(directory, "new-source.md");
  const original = await readFile(source);
  expect(run("create", source, destination).code).toBe(0);
  expect(await readFile(destination)).toEqual(original);
  expect(run("create", source, destination).code).toBe(1);
  expect(await readFile(destination)).toEqual(original);
});
