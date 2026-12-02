// Guard consumer-visible triage interpretation and persisted mutation boundaries.
import { test, expect } from "bun:test";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readRecord, createRecord } from "./records.ts";
import { safeUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));
const example = (name: string) => readFile(join(skill, "examples", name), "utf8");

test("current briefs require explicit unresolved questions; legacy absence does not invent answers", async () => {
  const legacy = await example("agent-brief-legacy.md");
  expect((await readRecord(legacy)).contract).toBe("triage-agent-brief-legacy/v1");
  await expect(createRecord("agent-brief", legacy)).rejects.toThrow("content contract");
  const draft = `${legacy}\n**Unresolved questions:**\n- Which operating system reproduces the failure?\n`;
  const created = await createRecord("agent-brief", draft);
  expect((await readRecord(created)).content).toContain("Which operating system reproduces the failure?");
  expect(created).toContain("https://example.org/issues/42#issuecomment-1");
}, 30000);

test("notes cannot silently drop outstanding questions", async () => {
  const notes = await example("needs-info.md");
  expect((await readRecord(notes)).contract).toBe("triage-needs-info/v1");
  const empty = notes.replace("- Which operating system and version reproduce the failure?", "");
  await expect(readRecord(empty)).rejects.toThrow("content contract");
  const duplicate = `${notes}\n**What we still need from you (@another):**\n- Which version?\n`;
  await expect(readRecord(duplicate)).rejects.toThrow("content contract");
}, 30000);

test("unknown, malformed and conflicting explicit identities never fall back to legacy", async () => {
  const record = await example("out-of-scope.md");
  for (const content of [
    record.replace("triage-out-of-scope/v1", "triage-out-of-scope/v99"),
    record.replace("schemaVersion:", "schema:"),
    record.replace("schemaVersion: triage-out-of-scope/v1", "schemaVersion: null"),
    record.replace("schemaVersion: triage-out-of-scope/v1", "schemaVersion null"),
    `<!-- schemaVersion: triage-out-of-scope/v1 -->\n${record}`,
    `---\nschemaVersion: triage-out-of-scope/v99\n---\n${record}`,
  ]) await expect(readRecord(content)).rejects.toThrow();
}, 30000);

test("ambiguous historical rejection shapes are not selected by preference", async () => {
  const relaxed = await example("out-of-scope-legacy.md");
  const fields = await example("out-of-scope-fields-legacy.md");
  const combined = relaxed.replace("## Why this is out of scope", `${fields.slice(fields.indexOf("**Decision:**"))}\n## Why this is out of scope`);
  await expect(readRecord(combined)).rejects.toThrow("ambiguous");
}, 30000);

test("append preserves authored decision and evidence; unsupported and historical writes preserve all bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "triage-contract-test-"));
  const directory = join(root, ".out-of-scope");
  await mkdir(directory);
  const artifact = join(directory, "dark-mode.md");
  const original = await example("out-of-scope.md");
  const operation = { skill, owner: "file:scripts/records.ts", artifact, operation: "append-request", request: { request: "#87: Night theme" } };
  try {
    await writeFile(artifact, original);
    expect((await safeUpgrade(operation)).changed).toBe(true);
    expect(await readFile(artifact, "utf8")).toBe(`${original}- #87: Night theme\n`);
    for (const name of ["out-of-scope-legacy.md", "out-of-scope-fields-legacy.md"]) {
      const legacy = await example(name);
      await writeFile(artifact, legacy);
      await expect(safeUpgrade(operation)).rejects.toThrow("No declared upgrade path");
      expect(await readFile(artifact, "utf8")).toBe(legacy);
    }
    const future = original.replace("triage-out-of-scope/v1", "triage-out-of-scope/v99");
    await writeFile(artifact, future);
    await expect(safeUpgrade(operation)).rejects.toThrow();
    expect(await readFile(artifact, "utf8")).toBe(future);
    await writeFile(artifact, original);
    await expect(safeUpgrade({ ...operation, request: { request: "#87: Night theme", decision: "Override authored decision" } })).rejects.toThrow("only a nonempty");
    expect(await readFile(artifact, "utf8")).toBe(original);
    const evidence = join(root, "artifacts", ".out-of-scope");
    await mkdir(evidence, { recursive: true });
    const snapshot = join(evidence, "dark-mode.md");
    await writeFile(snapshot, original);
    await expect(safeUpgrade({ ...operation, artifact: snapshot })).rejects.toThrow("Immutable artifact");
    expect(await readFile(snapshot, "utf8")).toBe(original);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);
