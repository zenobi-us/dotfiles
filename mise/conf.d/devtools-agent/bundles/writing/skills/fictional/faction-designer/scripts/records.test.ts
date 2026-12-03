// Exercise owning commands so identity and preservation failures remain consumer-visible.
import { test, expect, afterEach } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const temporary: string[] = [];
afterEach(() => { for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true }); });
function fixture(): { directory: string; historical: string; current: string } {
  const directory = mkdtempSync(join(tmpdir(), "faction-record-"));
  temporary.push(directory);
  return { directory, historical: readFileSync(join(root, "examples/historical.md"), "utf8"), current: readFileSync(join(root, "examples/current.md"), "utf8") };
}
function run(...args: string[]): { exit: number; output: string; error: string } {
  const result = Bun.spawnSync([process.execPath, "--install=fallback", join(root, "scripts/router.ts"), ...args]);
  return { exit: result.exitCode, output: result.stdout.toString(), error: result.stderr.toString() };
}

test("create/read preserve authored YAML and source identity despite foreign extension metadata", () => {
  const { directory, current } = fixture();
  const draft = join(directory, "draft.md");
  const destination = join(directory, "faction.md");
  const content = current.replace("custom:\n", "contractSource: foreign\nmetadata: {contract: another-family/v99}\ncustom:\n");
  writeFileSync(draft, content);
  expect(run("create", draft, destination).exit).toBe(0);
  expect(readFileSync(destination, "utf8")).toBe(content);
  const result = run("read", destination);
  expect(result.exit).toBe(0);
  const record = JSON.parse(result.output);
  expect(record.contract).toBe("faction-record/v2");
  expect(`---\n${record.metadataYaml}\n---\n${record.body}`).toBe(content);
  expect(record.metadataYaml).toContain("ledger: 9007199254740993\n  balance: -0");
  expect(readFileSync(destination, "utf8")).toBe(content);
  expect(run("create", draft, destination).exit).not.toBe(0);
  expect(readFileSync(destination, "utf8")).toBe(content);
});

test("historical reads are inert; authorised mutation preserves all original bytes through upgrade", () => {
  const { directory, historical } = fixture();
  const path = join(directory, "faction.md");
  const request = join(directory, "note.json");
  const content = "\uFEFF" + historical.replaceAll("\n", "\r\n");
  writeFileSync(path, content);
  writeFileSync(request, JSON.stringify({ note: "Approved: repair crews retain independent contracts." }));
  expect(JSON.parse(run("read", path).output).contract).toBe("faction-record/v1");
  expect(readFileSync(path, "utf8")).toBe(content);
  expect(run("append-note", path, request).exit).toBe(0);
  const expected = content.replace("---\r\n", "---\r\nschemaVersion: faction-record/v2\r\n") + "\r\nApproved: repair crews retain independent contracts.\r\n";
  expect(readFileSync(path, "utf8")).toBe(expected);
  expect(run("upgrade", path).exit).toBe(0);
  expect(readFileSync(path, "utf8")).toBe(expected);
});

test("append-note rejects ill-formed Unicode atomically and preserves valid supplementary text", () => {
  const { directory, current, historical } = fixture();
  const request = join(directory, "note.json");
  const malformed = ["\uD800", "\uDC00", "\uD800x", "x\uDC00", "\uD800\uD800", "\uDC00\uD800", "\uD834\uDD1E\uDFFF"];
  for (const [name, content] of [
    ["current", current],
    ["historical", "\uFEFF" + historical.replaceAll("\n", "\r\n")],
  ] as const) {
    const path = join(directory, `${name}.md`);
    writeFileSync(path, content);
    const original = readFileSync(path);
    for (const note of malformed) {
      writeFileSync(request, JSON.stringify({ note }));
      expect(run("append-note", path, request).exit).not.toBe(0);
      expect(readFileSync(path)).toEqual(original);
    }
    const note = "Approved: \uD834\uDD1E \uD840\uDC00 e\u0301 \uFFFD retain their exact text.";
    writeFileSync(request, JSON.stringify({ note }));
    expect(run("append-note", path, request).exit).toBe(0);
    const newline = content.includes("\r\n") ? "\r\n" : "\n";
    const upgraded = name === "historical"
      ? content.replace("---\r\n", "---\r\nschemaVersion: faction-record/v2\r\n")
      : content;
    expect(readFileSync(path)).toEqual(Buffer.from(upgraded + newline + note + newline));
  }
});

test("unknown, conflicting, malformed and unsupported identities cannot fall back or mutate", () => {
  const { directory, historical, current } = fixture();
  const path = join(directory, "faction.md");
  const request = join(directory, "note.json");
  writeFileSync(request, '{"note":"Approved note."}');
  const cases = [
    ...["faction-record/v1", "faction-record/v99", "other-record/v2", "null", "[]", "{}", "1", "''"].map(value => historical.replace("---\n", `---\nschemaVersion: ${value}\n`)),
    ...["schema", "schema_version", "contract", "contractVersion"].flatMap(field => [historical, current].map(content => content.replace("---\n", `---\n${field}: faction-record/v2\n`))),
    historical.replace("kind: faction", "kind: place"),
    historical.replace("era: red\n", ""),
    historical.replace("status: draft", "status: draft\nstatus: final"),
    historical.replace("name: Grayline Compact", "name: &name Grayline Compact\nalias: *name"),
  ];
  for (const content of cases) {
    writeFileSync(path, content);
    expect(run("read", path).exit).not.toBe(0);
    expect(run("append-note", path, request).exit).not.toBe(0);
    expect(readFileSync(path, "utf8")).toBe(content);
  }
  writeFileSync(path, historical);
  expect(run("create", path, join(directory, "new.md")).exit).not.toBe(0);
  writeFileSync(request, '{"note":"Approved note.","agenda":"replace"}');
  expect(run("append-note", path, request).exit).not.toBe(0);
  expect(readFileSync(path, "utf8")).toBe(historical);
}, 30_000);

test("immutable content and ancestor aliases refuse writes while retaining readable history", () => {
  const { directory, historical, current } = fixture();
  const immutable = historical.replace("---\n", "---\nimmutable: true\n");
  const path = join(directory, "immutable.md");
  writeFileSync(path, immutable);
  expect(run("read", path).exit).toBe(0);
  expect(run("upgrade", path).exit).not.toBe(0);
  expect(readFileSync(path, "utf8")).toBe(immutable);
  const evidence = join(directory, "evidence");
  mkdirSync(evidence);
  const alias = join(directory, "mutable-alias");
  symlinkSync(evidence, alias);
  const stored = join(evidence, "faction.md");
  writeFileSync(stored, historical);
  expect(run("upgrade", join(alias, "faction.md")).exit).not.toBe(0);
  expect(readFileSync(stored, "utf8")).toBe(historical);
  const draft = join(directory, "draft.md");
  writeFileSync(draft, current);
  expect(run("create", draft, join(alias, "new.md")).exit).not.toBe(0);
});
