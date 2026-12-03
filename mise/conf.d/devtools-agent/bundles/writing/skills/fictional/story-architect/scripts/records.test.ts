// Real commands protect authoritative attribution and exact authored bytes across story revisions.
import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const router = fileURLToPath(new URL("./router.ts", import.meta.url));
const current = "\uFEFF---\r\nschemaVersion: narrative-facet/v1\r\nid: story.dry-run\r\ntype: story\r\nname: Dry Run\r\nstatus: draft\r\ncanon: original\r\nera: unknown\r\n# Keep this comment\r\nlarge: 9007199254740993\r\nzero: -0\r\ncontractLabel: forged-output\r\n---\r\n\r\nTrigger → choice → consequence. [Event](../timeline/event.md)\r\n";

test("reader preserves YAML lexemes and authoritative attribution", async () => {
  await fixture(current, async path => {
    const read = run("read", path);
    expect(read.code).toBe(0);
    const result = JSON.parse(read.stdout);
    expect(result.contract).toBe("narrative-facet/v1");
    expect(result.metadataYaml).toContain("large: 9007199254740993\r\nzero: -0");
    expect(result.metadataYaml).toContain("# Keep this comment");
    expect(result.body).toBe("\r\nTrigger → choice → consequence. [Event](../timeline/event.md)\r\n");
    expect(await readFile(path, "utf8")).toBe(current);
  });
});

test("future, conflicting and malformed identities refuse reads and writes without fallback", async () => {
  for (const line of ["schemaVersion: narrative-facet/v99", "schemaVersion: null", "schemaVersion: narrative-facet/v1\r\nschema: story-record/v1", "schemaVersion: narrative-facet/v1\r\nschemaVersion: narrative-facet/v1"]) {
    const original = current.replace("schemaVersion: narrative-facet/v1", line);
    await fixture(original, async path => {
      expect(run("read", path).code).toBe(1);
      expect(run("upgrade", path).code).toBe(1);
      expect(await readFile(path, "utf8")).toBe(original);
    });
  }
}, 20000);

test("historical readers do not authorize undeclared identity conversion", async () => {
  const historical = "---\ntitle: The Dry Run\nstatus: idea\npov: Mara Vale\ntime: 2045\nlocation: Arroyo\n---\n";
  for (const [original, contract] of [[historical, "story-record/v1"], [current.replace("schemaVersion: narrative-facet/v1\r\n", ""), "narrative-facet/v1"]]) {
    await fixture(original!, async (path, directory) => {
      expect(JSON.parse(run("read", path).stdout).contract).toBe(contract);
      const request = join(directory, "request.json");
      await writeFile(request, JSON.stringify({ note: "New consequence." }));
      expect(run("append-note", path, request).code).toBe(1);
      expect(await readFile(path, "utf8")).toBe(original);
    });
  }
});

test("authorised additions preserve every existing narrative and metadata byte", async () => {
  await fixture(current, async (path, directory) => {
    const request = join(directory, "request.json");
    await writeFile(request, JSON.stringify({ note: "Consequence: Mara accepts restricted access." }));
    expect(run("append-note", path, request).code).toBe(0);
    expect(await readFile(path, "utf8")).toBe(current + "\r\nConsequence: Mara accepts restricted access.\r\n");
    expect(JSON.parse(run("read", path).stdout).contract).toBe("narrative-facet/v1");
  });
});

test("malformed Unicode and extra revision fields refuse persistence", async () => {
  await fixture(current, async (path, directory) => {
    const requestPath = join(directory, "request.json");
    for (const request of [{ note: "\ud800" }, { note: "valid", replace: true }, { note: " " }]) {
      await writeFile(requestPath, JSON.stringify(request));
      expect(run("append-note", path, requestPath).code).toBe(1);
      expect(await readFile(path, "utf8")).toBe(current);
    }
  });
});

async function fixture(content: string, action: (path: string, directory: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "story-record-test-"));
  const path = join(directory, "story.md");
  try { await writeFile(path, content); await action(path, directory); }
  finally { await rm(directory, { recursive: true, force: true }); }
}
function run(...args: string[]): { code: number; stdout: string } {
  const result = Bun.spawnSync([router, ...args], { stdout: "pipe", stderr: "pipe" });
  return { code: result.exitCode, stdout: result.stdout.toString() };
}
