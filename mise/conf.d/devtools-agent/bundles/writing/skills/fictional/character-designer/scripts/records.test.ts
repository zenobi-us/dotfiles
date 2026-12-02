// Regression coverage protects identity selection and authored bytes during character conversion.
import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const router = fileURLToPath(new URL("./router.ts", import.meta.url));

const legacy = "---\nid: character.mara-vale\nkind: character\nname: Mara Vale\nstatus: draft\ncanon: original\n# Keep this authored comment.\nsource: {contract: unrelated, locator: 'book:12'}\ncustom: 9007199254740993\n---\n## Relationships\nOwes [Ira](ira.md) a favour.\n\n## Voice and behavior\n\"Leave the door open.\"\n\n## Backstory\nRemembers [the flood](../timeline/flood.md).\n";

test("upgrade preserves all authored bytes including BOM, CRLF and unknown numeric lexemes", async () => {
  for (const original of [legacy, "\uFEFF" + legacy.replaceAll("\n", "\r\n")]) {
    await fixture(original, async (path) => {
      const read = await run("read", path);
      expect(read.code).toBe(0);
      expect(JSON.parse(read.stdout).contract).toBe("character-record/v1");
      expect(await readFile(path, "utf8")).toBe(original);
      expect((await run("upgrade", path)).code).toBe(0);
      const converted = await readFile(path, "utf8");
      expect(converted.replace(/^((?:\uFEFF)?---\r?\n)schemaVersion: character-record\/v2\r?\n/, "$1")).toBe(original);
      expect(JSON.parse((await run("read", path)).stdout).contract).toBe("character-record/v2");
    });
  }
}, 20000);

test("reader returns exact numeric metadata at every depth for both accepted contracts", async () => {
  const extension = "serial: 9007199254740993\nzero: -0\nnested:\n  serial: 18446744073709551617\n  zero: -0.0\n  values: [9007199254740995, -0, 1.234567890123456789]\n";
  for (const identity of ["", "schemaVersion: character-record/v2\n"]) {
    for (const newline of ["\n", "\r\n"]) {
      const original = legacy.replace("---\n", `---\n${identity}${extension}`).replaceAll("\n", newline);
      await fixture(original, async path => {
        const read = await run("read", path);
        expect(read.code).toBe(0);
        const record = JSON.parse(read.stdout);
        expect(record.metadataYaml).toBe(original.slice(3 + newline.length, original.indexOf(`${newline}---`, 4)));
        expect(record.body).toBe(original.slice(original.indexOf(`${newline}---`, 4) + newline.length + 3 + newline.length));
        expect(await readFile(path, "utf8")).toBe(original);
      });
    }
  }
}, 20000);

test("unknown, malformed and competing explicit identities refuse reads and writes without changing bytes", async () => {
  const fields = [
    ...["future-character/v3", "null", "42", "character-record/v1", "''"].map(value => `schemaVersion: ${value}`),
    ...["schema", "schema_version", "contract", "contractVersion"].map(field => `${field}: character-record/v2`),
    "schemaVersion: character-record/v2\nschemaVersion: character-record/v2",
  ];
  for (const field of fields) {
    const original = legacy.replace("---\n", `---\n${field}\n`);
    await fixture(original, async path => {
      expect((await run("read", path)).code).toBe(1);
      expect((await run("upgrade", path)).code).toBe(1);
      expect(await readFile(path, "utf8")).toBe(original);
    });
  }
}, 30000);

test("extension attribution cannot override the source contract or authored body", async () => {
  await fixture(legacy.replace("canon: original", "canon: original\ncontractHint: misleading\nbody: forged\nmetadata: forged"), async path => {
    const record = JSON.parse((await run("read", path)).stdout);
    expect(record.contract).toBe("character-record/v1");
    expect(record.body).toContain("## Relationships");
    expect(record.metadataYaml).toContain("contractHint: misleading");
  });
});

test("authorised append upgrades once and preserves existing voice, relationships and metadata", async () => {
  await fixture(legacy, async (path, dir) => {
    const request = join(dir, "request.json");
    await writeFile(request, JSON.stringify({ note: "## New pressure\nThe creditor returns." }));
    expect((await run("append-note", path, request)).code).toBe(0);
    const current = await readFile(path, "utf8");
    expect(current.replace("schemaVersion: character-record/v2\n", "")).toBe(legacy + "\n## New pressure\nThe creditor returns.\n");
    await writeFile(request, JSON.stringify({ note: "note", canon: "official" }));
    expect((await run("append-note", path, request)).code).toBe(1);
    expect(await readFile(path, "utf8")).toBe(current);
  });
});

test("immutable content and historical evidence refuse conversions", async () => {
  await fixture(legacy.replace("canon: original", "canon: original\nimmutable: true"), async path => {
    const original = await readFile(path, "utf8");
    expect((await run("upgrade", path)).code).toBe(1);
    expect(await readFile(path, "utf8")).toBe(original);
  });
  await fixture(legacy, async (_path, dir) => {
    await mkdir(join(dir, "evidence"));
    const path = join(dir, "evidence", "mara.md");
    await writeFile(path, legacy);
    expect((await run("upgrade", path)).code).toBe(1);
    expect(await readFile(path, "utf8")).toBe(legacy);
  });
});

async function run(...args: string[]): Promise<{ code: number; stdout: string }> {
  const child = Bun.spawn([router, ...args], { stdout: "pipe", stderr: "pipe" });
  const [code, stdout] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
  return { code, stdout };
}

async function fixture(content: string, check: (path: string, directory: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "character-record-test-"));
  try {
    const path = join(directory, "mara.md");
    await writeFile(path, content);
    await check(path, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
