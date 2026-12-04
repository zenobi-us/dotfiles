// Exercise consumer-visible refusal and exact persisted bytes through the real CLI.
import { expect, test } from "bun:test";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const router = fileURLToPath(new URL("router.ts", import.meta.url));
function run(...args: string[]) {
  return Bun.spawnSync(["mise", "exec", "--", "bun", "run", "--install=fallback", router, ...args], { stdout: "pipe", stderr: "pipe" });
}

test("identity refusal and historical read-only support preserve source bytes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "world-test-"));
  try {
    const current = await readFile(new URL("../examples/current-place.md", import.meta.url), "utf8");
    const historical = await readFile(new URL("../examples/historical-place.md", import.meta.url), "utf8");
    const record = join(directory, "world.md");
    const request = join(directory, "note.json");
    await writeFile(request, JSON.stringify({ note: "The bridge closes." }));
    for (const content of [historical, current.replace("narrative-facet/v1", "narrative-facet/v99"), historical.replace("id:", "schema: narrative-facet/v1\nid:"), current.replace("id:", "contract: narrative-facet/v1\nid:")]) {
      await writeFile(record, content);
      const result = run("read", record);
      expect(result.exitCode).toBe(content === historical ? 0 : 1);
      expect(run("append-note", record, request).exitCode).toBe(1);
      expect(await readFile(record, "utf8")).toBe(content);
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
}, 20000);

test("additive changes retain exact metadata and reject malformed new Unicode", async () => {
  const directory = await mkdtemp(join(tmpdir(), "world-test-"));
  try {
    const current = await readFile(new URL("../examples/current-place.md", import.meta.url), "utf8");
    const content = "\uFEFF" + current.replace("source:", "# comment\nextensions: {large: 9007199254740993, zero: -0, contract: unrelated/v9}\nsource:").replaceAll("\n", "\r\n");
    const record = join(directory, "world.md");
    const request = join(directory, "note.json");
    await writeFile(record, content);
    const read = run("read", record);
    expect(read.exitCode).toBe(0);
    const result = JSON.parse(read.stdout.toString());
    expect(result.contract).toBe("narrative-facet/v1");
    expect(result.metadataYaml).toContain("9007199254740993, zero: -0");
    await writeFile(request, JSON.stringify({ note: "The river freezes. 😀" }));
    expect(run("append-note", record, request).exitCode).toBe(0);
    const expected = content + "\r\nThe river freezes. 😀\r\n";
    expect(await readFile(record, "utf8")).toBe(expected);
    await writeFile(request, JSON.stringify({ note: "\ud800" }));
    expect(run("append-note", record, request).exitCode).toBe(1);
    expect(await readFile(record, "utf8")).toBe(expected);
  } finally { await rm(directory, { recursive: true, force: true }); }
}, 20000);
