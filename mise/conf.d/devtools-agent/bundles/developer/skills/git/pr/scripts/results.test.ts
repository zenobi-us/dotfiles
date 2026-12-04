// Covers review completeness, strict interpretation, and watch decisions without GitHub writes.
import { afterEach, expect, test } from "bun:test";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { makeFixture } from "./fixture.ts";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

test("thread CLI reads every connection and nested comment page, preserving author and body", async () => {
  const f = await makeFixture();
  roots.push(f.root);
  const child = Bun.spawn([join(import.meta.dir, "pr.ts"), "threads", "list", "7", "--json", "--ignore-author", "custom"], {
    cwd: f.repo, env: { ...process.env, ...f.env }, stdout: "pipe", stderr: "pipe",
  });
  const [text, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code !== 0) throw new Error(`CLI exit ${code}: ${error}`);
  const result = JSON.parse(text);
  expect(result.schemaVersion).toBe("pr-review-state/v1");
  expect([result.total, result.unresolved]).toEqual([2, 1]);
  expect(result.threads.map((thread: { id: string }) => thread.id)).toEqual(["T1", "T2"]);
  expect(result.threads[0].comments.map((comment: { body: string }) => comment.body)).toEqual(
    Array.from({ length: 101 }, (_, i) => `  Authored **body**\n\nkeep trailing spaces  ${i}`),
  );
  expect(result.threads[0].comments[100].author).toBe("reviewer");
  expect(result.comments.map((item: { id: string; author: string; kind: string; body: string }) => [item.id, item.author, item.kind, item.body])).toEqual([
    ["C2", "reviewer", "comment", "  Authored **body**\n\nkeep trailing spaces  "],
    ["R1", "reviewer", "review", "  Authored **body**\n\nkeep trailing spaces  "],
  ]);
  expect(result.threads[0].schemaVersion).toBeUndefined();
  const requests = (await readFile(f.env.PR_FIXTURE_LOG, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  expect(requests.filter(args => args.some((arg: string) => arg.startsWith("cursor="))).map(args => args.find((arg: string) => arg.startsWith("cursor="))).sort()).toEqual(["cursor=C1", "cursor=C2", "cursor=T2"]);
}, 60_000);

test("owned readers reject unsafe inputs and preserve watch decisions", async () => {
  const child = Bun.spawn([join(import.meta.dir, "reader-scenarios.ts")], { stdout: "pipe", stderr: "pipe" });
  const [text, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code !== 0) throw new Error(`Reader scenarios exit ${code}: ${error}`);
  expect(JSON.parse(text)).toEqual({ refused: 21, events: ["done", "action-needed", "closed", "timeout"], inputUnchanged: true });
}, 60_000);
