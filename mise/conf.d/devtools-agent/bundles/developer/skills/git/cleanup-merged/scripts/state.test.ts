// Exercises the hook's persisted evidence boundary without invoking removal or Worktrunk hooks.
import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeFixture } from "./fixture.ts";

async function sessionStart(input: { cwd: string; stateDir: string; env: Record<string, string> }): Promise<undefined> {
  const child = Bun.spawn([process.execPath, "run", "--install=fallback", join(import.meta.dir, "cleanup-merged.ts"), "session-start"], {
    cwd: input.cwd, stdin: "pipe", stdout: "pipe", stderr: "pipe",
    env: { ...process.env, ...input.env, MUXER_SUBAGENT_DEPTH: "0", XDG_STATE_HOME: join(input.stateDir, "..") },
  });
  child.stdin.write(JSON.stringify({ cwd: input.cwd }));
  child.stdin.end();
  const [, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code || stderr) throw new Error(stderr || `Hook exit ${code}`);
  return undefined;
}

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "cleanup-state-"));
  roots.push(root);
  const { repo } = await makeFixture(root);
  const stateDir = join(root, "cleanup-merged");
  await mkdir(stateDir);
  const common = join(repo, ".git");
  const file = join(stateDir, `${createHash("sha256").update(common).digest("hex").slice(0, 16)}.json`);
  return { repo, stateDir, common, file };
}

test("historical and current recent observations retain their exact bytes", async () => {
  const f = await fixture();
  for (const identity of ["", '"schemaVersion":"cleanup-inspection-state/v2",']) {
    const original = `{ ${identity} "checkedAt":${Date.now()}, "repo":${JSON.stringify(f.common)}, "metadata":{"count":1e3} }\n`;
    await writeFile(f.file, original);
    expect(await sessionStart({ cwd: f.repo, stateDir: f.stateDir, env: {} })).toBeUndefined();
    expect(await readFile(f.file, "utf8")).toBe(original);
  }
});

test("completed inspection upgrades historical state and preserves all authored metadata", async () => {
  const f = await fixture();
  const metadata = { note: "keep", count: 1000, nested: [true, null, { title: "authored" }] };
  await writeFile(f.file, JSON.stringify({ checkedAt: 0, repo: f.common, metadata }));
  await sessionStart({ cwd: f.repo, stateDir: f.stateDir, env: {} });
  const state = JSON.parse(await readFile(f.file, "utf8"));
  expect(state.schemaVersion).toBe("cleanup-inspection-state/v2");
  expect(state.repo).toBe(f.common);
  expect(state.checkedAt).toBeGreaterThan(Date.now() - 60_000);
  expect(state.metadata).toEqual(metadata);
});

test("unsupported state refuses interpretation and preserves evidence bytes", async () => {
  const f = await fixture();
  const valid = { checkedAt: 0, repo: f.common };
  const invalid = [
    { ...valid, schemaVersion: "cleanup-inspection-state/v99" },
    { ...valid, schemaVersion: null },
    { ...valid, schemaVersion: "cleanup-inspection-state/v2", version: "cleanup-inspection-state/v1" },
    { ...valid, schema: null },
    { ...valid, checkedAt: "0" }, { ...valid, checkedAt: null },
    { ...valid, repo: f.repo },
  ].map(value => JSON.stringify(value));
  invalid.push(`{"checkedAt":0,"repo":${JSON.stringify(f.common)},"count":9007199254740993}`);
  invalid.push(`{"schemaVersion":"unknown/v1","schemaVersion":"cleanup-inspection-state/v2","checkedAt":0,"repo":${JSON.stringify(f.common)}}`);
  invalid.push("{malformed");
  for (const content of invalid) {
    await writeFile(f.file, content);
    await expect(sessionStart({ cwd: f.repo, stateDir: f.stateDir, env: {} })).rejects.toThrow();
    expect(await readFile(f.file, "utf8")).toBe(content);
  }
});
