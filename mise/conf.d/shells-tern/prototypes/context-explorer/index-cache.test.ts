import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rename, rm, stat, truncate, unlink, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { refreshIndex } from "./index-cache";

type IndexFixture = {
  temporary: string; sources: string; document: string; database: string; files: string[]; statePath: string;
  run: (argv: string[]) => Promise<string>;
  refresh: (execute?: IndexFixture["run"]) => Promise<string[]>;
  rows: () => Promise<{ path: string; title: string }[]>;
  grow: (size: number, compactedSize?: number) => Promise<void>;
};

async function fixture(): Promise<IndexFixture> {
  const temporary = await mkdtemp(resolve(tmpdir(), "tern-index-cache-"));
  const sources = resolve(temporary, "sources");
  await mkdir(sources);
  const document = resolve(sources, "idea.md");
  await Bun.write(document, "---\ntype: idea\ntitle: Before\n---\n\n# Before\n");
  const database = resolve(temporary, "context.db");
  const files = [document];
  const run = async (argv: string[]): Promise<string> => {
    const child = Bun.spawn(argv, { stdout: "pipe", stderr: "pipe" });
    const [out, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code !== 0) throw new Error(`${argv[0]} exited ${code}: ${error || out}`);
    return out;
  };
  const source = { database, paths: [sources], files, directories: [sources] };
  const refresh = (execute = run) => refreshIndex(source, execute);
  const rows = async () => JSON.parse(await run(["mq-db", "sql", "SELECT path, title FROM documents ORDER BY path", "--db", database, "--format", "json"])) as { path: string; title: string }[];
  const statePath = `${database}.state.json`;
  // Seed historical file growth without writing megabytes of fixture content.
  const grow = async (size: number, compactedSize?: number) => {
    await truncate(database, size);
    const value = await stat(database, { bigint: true });
    const state = await Bun.file(statePath).json();
    state.database = { device: String(value.dev), inode: String(value.ino), size: Number(value.size), modified: String(value.mtimeNs), changed: String(value.ctimeNs) };
    if (compactedSize !== undefined) state.compactedSize = compactedSize;
    await Bun.write(statePath, JSON.stringify(state));
  };
  return { temporary, sources, document, database, files, run, refresh, rows, statePath, grow };
}

async function withIndex(body: (value: IndexFixture) => Promise<void>): Promise<void> {
  const value = await fixture();
  try { await body(value); }
  finally { await rm(value.temporary, { recursive: true, force: true }); }
}

test("unchanged sources and timestamps do not grow the index or rewrite cache state", () => withIndex(async value => {
  await value.refresh();
  const expected = await value.rows();
  const before = await stat(value.database, { bigint: true });
  const state = await stat(value.statePath, { bigint: true });
  await utimes(value.document, new Date(), new Date());
  for (let index = 0; index < 4; index++) expect(await value.refresh()).toEqual([]);
  expect(await value.rows()).toEqual(expected);
  expect((await stat(value.database, { bigint: true })).size).toBe(before.size);
  expect((await stat(value.database, { bigint: true })).mtimeNs).toBe(before.mtimeNs);
  expect((await stat(value.statePath, { bigint: true })).mtimeNs).toBe(state.mtimeNs);
  expect(Number(state.mode & 0o777n)).toBe(0o600);
}));

test("same-size content edits, additions, moves, and deletions reconcile the index", () => withIndex(async value => {
  await value.refresh();
  const before = await stat(value.document);
  await Bun.write(value.document, "---\ntype: idea\ntitle: After!\n---\n\n# After!\n");
  await utimes(value.document, before.atime, before.mtime);
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "After!" }]);
  const added = resolve(value.sources, "research.markdown");
  await Bun.write(added, "# Research\n");
  value.files.push(added);
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "After!" }, { path: added, title: "Research" }]);
  const moved = resolve(value.sources, "moved.md");
  await rename(added, moved);
  value.files[1] = moved;
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "After!" }, { path: moved, title: "Research" }]);
  await unlink(value.document);
  value.files.shift();
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: moved, title: "Research" }]);
}));

for (const invalidState of ["missing", "truncated", "unknown-version"] as const) {
  test(`${invalidState} cache state reconciles an existing database without losing records`, () => withIndex(async value => {
    await value.refresh();
    const expected = await value.rows();
    if (invalidState === "missing") await unlink(value.statePath);
    else await Bun.write(value.statePath, invalidState === "truncated" ? "{\"version\":" : '{"version":99}');
    await value.refresh();
    expect(await value.rows()).toEqual(expected);
    const stable = (await stat(value.database)).size;
    await value.refresh();
    expect((await stat(value.database)).size).toBe(stable);
  }));
}

test("a replaced database is reconciled even when its size and timestamp match", () => withIndex(async value => {
  await value.refresh();
  const before = await stat(value.database);
  const replacement = resolve(value.temporary, "replacement.db");
  const other = resolve(value.temporary, "other.md");
  await Bun.write(other, "# Other!\n");
  await value.run(["mq-db", "index", other, "--output", replacement]);
  expect((await stat(replacement)).size).toBe(before.size);
  await utimes(replacement, before.atime, before.mtime);
  await rename(replacement, value.database);
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "Before" }]);
  const stable = (await stat(value.database)).size;
  await value.refresh();
  expect((await stat(value.database)).size).toBe(stable);
}));

test("an interrupted index is not marked complete", () => withIndex(async value => {
  await value.refresh();
  await Bun.write(value.document, "# Changed\n");
  const interrupted = async (argv: string[]) => {
    const result = await value.run(argv);
    if (argv[1] === "index") throw new Error("Index process interrupted before its result was accepted");
    return result;
  };
  await expect(value.refresh(interrupted)).rejects.toThrow("interrupted");
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "Changed" }]);
  const stable = (await stat(value.database)).size;
  await value.refresh();
  expect((await stat(value.database)).size).toBe(stable);
}));

test("partial indexing failures do not certify missing records", () => withIndex(async value => {
  await value.refresh();
  const invalid = resolve(value.sources, "invalid.md");
  await Bun.write(invalid, new Uint8Array([0xff, 0xfe]));
  value.files.push(invalid);
  await expect(value.refresh()).rejects.toThrow("Markdown indexing failed");
  await Bun.write(invalid, "# Recovered\n");
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "Before" }, { path: invalid, title: "Recovered" }]);
}));

test("a source changed during indexing is reconciled before its fingerprint is trusted", () => withIndex(async value => {
  const changing = async (argv: string[]) => {
    const result = await value.run(argv);
    if (argv[1] === "index") await Bun.write(value.document, "# Newest\n");
    return result;
  };
  await expect(value.refresh(changing)).rejects.toThrow("sources changed during indexing");
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "Newest" }]);
}));

test("an edit restored to its original bytes during indexing is not certified", () => withIndex(async value => {
  const original = await Bun.file(value.document).text();
  const changing = async (argv: string[]) => {
    if (argv[1] === "index") await Bun.write(value.document, "# Transient content\n");
    const result = await value.run(argv);
    if (argv[1] === "index") await Bun.write(value.document, original);
    return result;
  };
  await expect(value.refresh(changing)).rejects.toThrow("sources changed during indexing");
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "Before" }]);
}));

test("transient Markdown discovered during recursive indexing is not certified", () => withIndex(async value => {
  const transient = resolve(value.sources, "transient.md");
  const changing = async (argv: string[]) => {
    if (argv[1] === "index") await Bun.write(transient, "# Transient document\n");
    const result = await value.run(argv);
    if (argv[1] === "index") await unlink(transient);
    return result;
  };
  await expect(value.refresh(changing)).rejects.toThrow("sources changed during indexing");
  await value.refresh();
  expect(await value.rows()).toEqual([{ path: value.document, title: "Before" }]);
}));

for (const existing of [false, true]) {
  test(`database replacement during a ${existing ? "warm" : "cold"} index cannot certify unrelated records`, () => withIndex(async value => {
    if (existing) await value.refresh();
    await Bun.write(value.document, "# Expected content\n");
    const other = resolve(value.temporary, "other.md");
    await Bun.write(other, "# Unrelated content\n");
    const replacing = async (argv: string[]) => {
      const result = await value.run(argv);
      if (argv[1] === "index") {
        const replacement = resolve(value.temporary, "replacement.db");
        await value.run(["mq-db", "index", other, "--output", replacement]);
        await rename(replacement, value.database);
      }
      return result;
    };
    if (existing) await expect(value.refresh(replacing)).rejects.toThrow("database changed during indexing");
    else await value.refresh(replacing);
    await value.refresh();
    expect(await value.rows()).toEqual([{ path: value.document, title: "Expected content" }]);
  }));
}

test("legacy caches compact obsolete pages and preserve query results", () => withIndex(async value => {
  await value.run(["mq-db", "index", value.sources, "--recursive", "--output", value.database]);
  const expected = await value.rows();
  await truncate(value.database, (await stat(value.database)).size + 8 * 1024 * 1024);
  const bloated = (await stat(value.database)).size;
  expect(await value.refresh()).toEqual([]);
  expect(await value.rows()).toEqual(expected);
  expect((await stat(value.database)).size).toBeLessThan(bloated);
}));

for (const baseline of [undefined, 160 * 1024 * 1024]) {
  test(`compaction waits for the ${baseline === undefined ? "minimum" : "proportional"} growth threshold`, () => withIndex(async value => {
    await value.refresh();
    const expected = await value.rows();
    const compacted = baseline ?? (await stat(value.database)).size;
    const allowance = Math.max(64 * 1024 * 1024, compacted / 2);
    await value.grow(compacted + allowance, compacted);
    await value.refresh();
    expect((await stat(value.database)).size).toBe(compacted + allowance);
    await value.grow(compacted + allowance + 8192);
    expect(await value.refresh()).toEqual([]);
    expect((await stat(value.database)).size).toBeLessThan(compacted + allowance);
    expect(await value.rows()).toEqual(expected);
  }));
}

test("database replacement during compaction cannot certify unrelated records", () => withIndex(async value => {
  await value.refresh();
  const expected = await value.rows();
  const baseline = (await stat(value.database)).size;
  await value.grow(baseline + 64 * 1024 * 1024 + 8192);
  const other = resolve(value.temporary, "other.md");
  await Bun.write(other, "# Unrelated records\n");
  const replacing = async (argv: string[]) => {
    const result = await value.run(argv);
    if (argv[1] === "vacuum") {
      const replacement = resolve(value.temporary, "replacement.db");
      await value.run(["mq-db", "index", other, "--output", replacement]);
      await rename(replacement, value.database);
    }
    return result;
  };
  expect(await value.refresh(replacing)).toEqual([]);
  expect(await value.rows()).toEqual(expected);
  const stable = (await stat(value.database)).size;
  await value.refresh();
  expect((await stat(value.database)).size).toBe(stable);
  expect(await value.rows()).toEqual(expected);
}));

test("failed maintenance stays pending without repeatedly indexing unchanged sources", () => withIndex(async value => {
  await value.run(["mq-db", "index", value.sources, "--recursive", "--output", value.database]);
  const expected = await value.rows();
  const unavailable = (argv: string[]) => argv[1] === "vacuum" ? Promise.reject(new Error("No temporary disk space")) : value.run(argv);
  expect((await value.refresh(unavailable))[0]).toContain("compaction is pending");
  const pendingSize = (await stat(value.database)).size;
  expect((await value.refresh(unavailable))[0]).toContain("compaction is pending");
  expect((await stat(value.database)).size).toBe(pendingSize);
  expect(await value.rows()).toEqual(expected);
  expect(await value.refresh()).toEqual([]);
  expect((await Bun.file(value.statePath).json()).compactedSize).toBe((await stat(value.database)).size);
  expect(await value.rows()).toEqual(expected);
}));
