#!/usr/bin/env -S mise exec -- bun run --install=fallback
// Runs reader regressions in the same dependency-aware runtime as the owning CLI.
import assert from "node:assert/strict";
import { formatHuman } from "./commands/threads.ts";
import { formatHuman as formatMeta } from "./commands/meta.ts";
import { assess, watch } from "./commands/watch.ts";
import { assertResult, RESULT } from "./results.ts";

const reviews = () => ({ schemaVersion: RESULT.reviews, prNumber: 7, total: 0, unresolved: 0, threads: [], comments: [] });
const snapshot = () => ({
  pr: { number: 7, url: "https://github.com/fixture/repo/pull/7", state: "OPEN", isDraft: true, baseRefName: "main", headRefName: "feature/fixture", headRefOid: "a".repeat(40), createdAt: "2026-11-01T00:00:00Z" },
  checks: [{ name: "test", bucket: "pass", workflow: "CI", link: "https://example.com/check" }],
  threads: reviews(), localHead: "a".repeat(40), headCommittedAt: "2026-11-30T00:00:00Z",
});
const options = { maxWait: 1, interval: 1, copilotWait: 1, copilotBases: [], ignoreAuthors: [] };
const metadata = {
  schemaVersion: RESULT.metadata, currentBranch: "feature/fixture", defaultBranch: "main", targetBranch: "main",
  workingTreeShort: "", upstreamRef: "NO_UPSTREAM", fetchOk: true, branchOk: true, upstreamOk: false,
  changedFilesCount: 1, changedFiles: ["a.ts"], shortstat: "1 file changed", commitsOneline: ["abc fixture"],
  hasExistingPr: false, prNumber: null, prTitle: null, prUrl: null, remoteHeadSha: null, remoteOnlyCommits: [],
};
assert.match(formatMeta(metadata), /changedFiles:\na.ts/);
let refused = 0;
for (const change of [
  { schemaVersion: undefined }, { schemaVersion: null }, { schemaVersion: "unknown/v99" },
  ...["schema", "version", "schema_version", "contract", "contractVersion", "$schema"].map(key => ({ [key]: null })),
]) {
  for (const [value, read] of [[{ ...reviews(), ...change }, formatHuman], [{ ...metadata, ...change }, formatMeta]] as const) {
    const before = JSON.stringify(value);
    assert.throws(() => read(value));
    assert.equal(JSON.stringify(value), before);
    refused++;
  }
  assert.throws(() => assess({ ...snapshot(), threads: { ...reviews(), ...change } }, Date.now(), options));
}
for (const change of [{ total: 2 }, { unresolved: 1 }, { threads: [{ id: "missing-fields" }] }]) {
  assert.throws(() => formatHuman({ ...reviews(), ...change }));
  refused++;
}
assert.throws(() => formatMeta({ ...metadata, prTitle: "not absent" }));
assert.throws(() => formatMeta({ ...metadata, changedFilesCount: 0 }));
assert.throws(() => assess({ ...snapshot(), threads: { ...reviews(), prNumber: 8 } }, Date.now(), options));
const extended = { ...reviews(), authored: { schemaVersion: "opaque/v9", body: "keep" } };
const before = JSON.stringify(extended);
formatHuman(extended);
assert.equal(JSON.stringify(extended), before);
const events: string[] = [];
for (const [event, setup, polls] of [
  ["done", () => snapshot(), 2],
  ["action-needed", () => ({ ...snapshot(), checks: [{ name: "test", bucket: "fail", workflow: "CI", link: "https://example.com/check" }] }), 2],
  ["closed", () => ({ ...snapshot(), pr: { ...snapshot().pr, state: "MERGED" } }), 1],
  ["timeout", () => ({ ...snapshot(), localHead: "b".repeat(40) }), 61],
] as const) {
  let now = Date.parse("2026-12-04T00:00:00Z"), fetched = 0;
  const result = await watch(options, { fetchSnapshot: async () => { fetched++; return setup(); }, now: () => now, wait: async ms => { now += ms; }, log: () => {} });
  assertResult(result, RESULT.watch);
  assert.equal(result.event, event);
  assert.equal(fetched, polls);
  assert.equal(result.headRefOid, "a".repeat(40));
  if (event === "action-needed") assert.deepEqual(result.checks.failed, [{ name: "test", bucket: "fail", workflow: "CI", link: "https://example.com/check" }]);
  events.push(result.event);
}
console.log(JSON.stringify({ refused, events, inputUnchanged: true }));
