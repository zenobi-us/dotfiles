// Immutable implementation evidence: exercise actual owner commands against isolated synthetic units.
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync, symlinkSync, linkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const source = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-38-research-records";
const skill = join(source, "mise/conf.d/devtools-agent/bundles/agent-core/skills/research");
const cli = join(skill, "scripts/records.ts");
const publicCli = "/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts";
const evidence = import.meta.dir;
const scratch = mkdtempSync(join(tmpdir(), "research-owner-smoke-"));
const checks: unknown[] = [];
const snapshots: unknown[] = [];
const git = (args: string[]) => new TextDecoder().decode(Bun.spawnSync(["git", "-C", source, ...args], { stdout: "pipe" }).stdout).trim();
const source_commit = git(["rev-parse", "HEAD"]);
const source_tree = git(["rev-parse", "HEAD^{tree}"]);
function run(label: string, argv: string[], expected = 0, cwd = scratch) {
  const result = Bun.spawnSync(argv, { cwd, stdout: "pipe", stderr: "pipe" });
  const row = { label, argv, cwd, exit_code: result.exitCode, expected_exit: expected === 0 ? "zero" : "nonzero", source_commit, source_tree, stdout: new TextDecoder().decode(result.stdout), stderr: new TextDecoder().decode(result.stderr) };
  checks.push(row);
  assert.equal(expected === 0 ? result.exitCode === 0 : result.exitCode !== 0, true, JSON.stringify(row));
  return row;
}
function snapshot(name: string, path: string) {
  const bytes = readFileSync(path);
  writeFileSync(join(evidence, name), bytes, { flag: "wx" });
  snapshots.push({ name, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length });
}
try {
  run("owner-regressions", ["mise", "exec", "--", "bun", "test", join(skill, "scripts/owner.test.ts")], 0, source);
  run("public-manifest", [publicCli, "validate", "--skill", skill]);
  for (const contract of ["structured-research-record/v1", "structured-research-record/v2", "research-synthesis-request/v1"]) run(`resolve-${contract}`, [publicCli, "resolve", "--skill", skill, "--contract", contract]);
  const candidate = join(skill, "examples/research-demo-parent-child.md");
  const current = join(scratch, "research-current-parent-child.md");
  const originalCandidate = readFileSync(candidate);
  run("create-current", [cli, "create", "--input", candidate, "--artifact", current]);
  assert.deepEqual(readFileSync(current), originalCandidate);
  snapshot("current-before.md", current);
  const loaded = run("load-current", [cli, "load", "--artifact", current]);
  assert.deepEqual(Buffer.from(loaded.stdout), originalCandidate);
  assert.deepEqual(readFileSync(current), originalCandidate);
  run("refuse-existing-output", [cli, "create", "--input", candidate, "--artifact", current], 1);
  assert.deepEqual(readFileSync(current), originalCandidate);
  assert.deepEqual(readFileSync(candidate), originalCandidate);
  const request = join(scratch, "synthesis.json");
  const synthesis = { schemaVersion: "research-synthesis-request/v1", insights: "Synthetic appended conclusion.", summary: "Synthetic appended summary.", reason: "Synthetic manually authorised reassessment; not source verification.", confidence: [{ claim: "comparison", level: "HIGH" }] };
  writeFileSync(request, JSON.stringify(synthesis));
  run("synthesize-current", [cli, "synthesize", "--artifact", current, "--request", request]);
  const updated = readFileSync(current, "utf8");
  // Both documents have passed the owning CLI validator before this comparison.
  type Metadata = { research: { sources: unknown[]; claims: { confidence: string; statement: string }[] }; extensions: unknown };
  const beforeMetadata = Bun.YAML.parse(originalCandidate.toString().split("---")[1]) as Metadata;
  const afterMetadata = Bun.YAML.parse(updated.split("---")[1]) as Metadata;
  assert.deepEqual(afterMetadata.research.sources, beforeMetadata.research.sources);
  assert.deepEqual(afterMetadata.extensions, beforeMetadata.extensions);
  assert.equal(afterMetadata.research.claims[0].confidence, "HIGH");
  assert.equal(afterMetadata.research.claims[0].statement, beforeMetadata.research.claims[0].statement);
  assert(updated.includes('"from":"LOW","to":"HIGH"'));
  assert(updated.includes("Retain this authored conclusion during synthesis."));
  assert(updated.includes("Synthetic appended conclusion."));
  assert(updated.includes("Synthetic appended summary."));
  snapshot("current-after.md", current);
  run("load-synthesized-current", [cli, "load", "--artifact", current]);
  const legacySource = readFileSync(join(skill, "examples/research-legacy-parent-child.md"));
  for (const [name, bytes] of [["unversioned", legacySource], ["explicit-v1", Buffer.from("---\nschemaVersion: structured-research-record/v1\n---\n" + legacySource)]] as const) {
    const path = join(scratch, `research-${name}-parent-child.md`);
    writeFileSync(path, bytes);
    const read = run(`load-${name}`, [cli, "load", "--artifact", path]);
    assert.deepEqual(Buffer.from(read.stdout), bytes);
    run(`refuse-${name}-mutation`, [cli, "synthesize", "--artifact", path, "--request", request], 1);
    run(`refuse-${name}-production`, [cli, "create", "--input", path, "--artifact", current], 1);
    assert.deepEqual(readFileSync(path), bytes);
    assert.equal(readFileSync(current, "utf8"), updated);
    snapshot(`${name}-retained.md`, path);
  }
  const rejects: Record<string, string> = {
    unknown: updated.replace("structured-research-record/v2", "future-research/v99"),
    malformed: updated.replace("schemaVersion: structured-research-record/v2", "schemaVersion: null"),
    conflicting: updated.replace("schemaVersion:", "schema: structured-research-record/v1\nschemaVersion:"),
    duplicate: updated.replace("schemaVersion:", "schemaVersion: structured-research-record/v2\nschemaVersion:"),
    unidentified: "## Thinking\nOnly one section\n",
    immutable: updated.replace("research:\n", "immutable: true\nresearch:\n"),
    unresolved: updated.replace("sources: [primary]", "sources: [missing]"),
    calendar: updated.replace("2026-12-05", "2026-02-30"),
  };
  for (const [name, bytes] of Object.entries(rejects)) {
    const path = join(scratch, `research-${name}-parent-child.md`);
    writeFileSync(path, bytes);
    if (name !== "immutable") run(`refuse-${name}-read`, [cli, "load", "--artifact", path], 1);
    else run("load-immutable", [cli, "load", "--artifact", path]);
    run(`refuse-${name}-write`, [cli, "synthesize", "--artifact", path, "--request", request], 1);
    assert.equal(readFileSync(path, "utf8"), bytes);
    assert.equal(readFileSync(current, "utf8"), updated);
  }
  for (const [name, change] of Object.entries({ unknownClaim: { ...synthesis, confidence: [{ claim: "missing", level: "LOW" }] }, unsafe: { ...synthesis, insights: "```\nunterminated fenced block" }, evidenceEdit: { ...synthesis, sources: [] }, requestIdentity: { ...synthesis, schemaVersion: "future-request/v9" } })) {
    writeFileSync(request, JSON.stringify(change));
    run(`refuse-request-${name}`, [cli, "synthesize", "--artifact", current, "--request", request], 1);
    assert.equal(readFileSync(current, "utf8"), updated);
  }
  writeFileSync(request, JSON.stringify(synthesis));
  for (const kind of ["symlink", "hardlink"]) {
    const alias = join(scratch, `research-${kind}-parent-child.md`);
    if (kind === "symlink") symlinkSync(current, alias); else linkSync(current, alias);
    run(`refuse-${kind}-mutation`, [cli, "synthesize", "--artifact", alias, "--request", request], 1);
    assert.equal(readFileSync(current, "utf8"), updated);
    if (kind === "hardlink") rmSync(alias);
  }
  const historicalPath = join(scratch, "history");
  mkdirSync(historicalPath);
  const immutablePath = join(historicalPath, "research-history-parent-child.md");
  writeFileSync(immutablePath, updated);
  run("refuse-history-path", [cli, "synthesize", "--artifact", immutablePath, "--request", request], 1);
  assert.equal(readFileSync(immutablePath, "utf8"), updated);
  run("refuse-undeclared-operation", [cli, "upgrade", "--artifact", current], 1);
  const files = git(["diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD"]).split("\n");
  writeFileSync(join(evidence, "changed-files.json"), JSON.stringify(files, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({ status: "passed", checks: checks.length, source_commit, source_tree, byte_preservation: "current read, retained outputs, both historical readers, all refused writes", scratch_removed: true }));
} finally {
  rmSync(scratch, { recursive: true, force: true });
  writeFileSync(join(evidence, "commands.json"), JSON.stringify({ source_commit, source_tree, checks, snapshots }, null, 2) + "\n", { flag: "wx" });
}
