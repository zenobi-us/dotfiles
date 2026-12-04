import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { strict as assert } from "node:assert";
const root = await mkdtemp("/tmp/cleanup-integration-"), repo = join(root, "repo"), source = process.cwd();
const cli = join(source, "mise/conf.d/devtools-agent/bundles/developer/skills/git/cleanup-merged/scripts/cleanup-merged.ts");
const env = { ...process.env, MISE_BUN_VERSION: "1.4.4", MISE_WORKTRUNK_VERSION: "0.80.0", XDG_CONFIG_HOME: join(root, "config"), XDG_STATE_HOME: join(root, "state"), GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.hooksPath", GIT_CONFIG_VALUE_0: "/dev/null", MUXER_SUBAGENT_DEPTH: "0" };
const commands = [], cases = [];
function run(argv, cwd = repo, stdin, dated = false) {
  const r = Bun.spawnSync(argv, { cwd, env: dated ? { ...env, GIT_AUTHOR_DATE: "2020-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2020-01-01T00:00:00Z" } : env, stdin: stdin === undefined ? "ignore" : Buffer.from(stdin), stdout: "pipe", stderr: "pipe" });
  const record = { argv, cwd, exit_code: r.exitCode, stdout: Buffer.from(r.stdout).toString(), stderr: Buffer.from(r.stderr).toString() };
  commands.push(record); assert.equal(r.exitCode, 0, record.stderr); return record;
}
const sha = bytes => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
try {
  await mkdir(repo); await mkdir(env.XDG_CONFIG_HOME);
  run(["git", "init", "--bare", "--initial-branch=main", join(root, "origin.git")], root, undefined, true);
  run(["git", "init", "--initial-branch=main", repo], root, undefined, true);
  await writeFile(join(repo, "seed.txt"), "Isolated cleanup observation fixture.\n");
  run(["git", "add", "--", "seed.txt"]);
  run(["git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", "test(skill-contract-manifests-33-cleanup-records): seed candidate inspection"], repo, undefined, true);
  run(["git", "remote", "add", "origin", join(root, "origin.git")]); run(["git", "push", "origin", "main"]);
  const branch = "fixture-integrated-observation"; run(["git", "branch", branch], repo, undefined, true);
  const refs = run(["git", "for-each-ref", "--format=%(refname) %(objectname)"]).stdout;
  const common = run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"]).stdout.trim();
  const file = join(env.XDG_STATE_HOME, "cleanup-merged", sha(common).slice(0, 16) + ".json");
  const listed = JSON.parse(run([cli, "list", "--json"]).stdout);
  assert.equal(listed.schemaVersion, "cleanup-list-result/v1"); assert.equal(listed.repo, repo);
  assert.ok(listed.removable.some(x => x.branch === branch && x.path === null && x.target === "main"));
  const hook = () => run([cli, "session-start"], repo, JSON.stringify({ cwd: repo, session_id: "integration-fixture", hook_event_name: "SessionStart" }));
  const initial = hook(); assert.equal(initial.stderr, ""); const native = JSON.parse(initial.stdout); assert.equal(native.continue, true); assert.equal(Object.hasOwn(native, "schemaVersion"), false);
  const current = JSON.parse(await readFile(file, "utf8")); assert.equal(current.schemaVersion, "cleanup-inspection-state/v2"); assert.equal(current.repo, common); assert.notEqual(current.repo, repo); assert.ok(Number.isSafeInteger(current.checkedAt) && current.checkedAt > 0);
  const recent = JSON.stringify({ checkedAt: Date.now(), repo: common, authored: { source: "source.integration", count: 7 } }) + "\n";
  await writeFile(file, recent); const throttled = hook(); assert.equal(throttled.stderr, ""); assert.equal(throttled.stdout, ""); assert.equal(await readFile(file, "utf8"), recent);
  cases.push({ case: "recent historical", before: sha(recent), after: sha(await readFile(file)) });
  await writeFile(file, JSON.stringify({ checkedAt: 0, repo: common, authored: { source: "source.integration", count: 7 } }));
  const upgraded = hook(); assert.equal(upgraded.stderr, ""); const updated = JSON.parse(await readFile(file, "utf8")); assert.equal(updated.schemaVersion, "cleanup-inspection-state/v2"); assert.equal(updated.repo, common); assert.deepEqual(updated.authored, { source: "source.integration", count: 7 }); assert.ok(updated.checkedAt > 0);
  for (const invalid of [{ schemaVersion: "cleanup-inspection-state/v999", checkedAt: Date.now(), repo: common }, { schemaVersion: "cleanup-inspection-state/v2", checkedAt: Date.now(), repo }]) {
    const before = JSON.stringify(invalid); await writeFile(file, before); const refused = hook(); assert.notEqual(refused.stderr, ""); assert.equal(refused.stdout, ""); assert.equal(await readFile(file, "utf8"), before); cases.push({ case: "invalid recent evidence", before: sha(before), after: sha(await readFile(file)) });
  }
  assert.equal(run(["git", "for-each-ref", "--format=%(refname) %(objectname)"]).stdout, refs);
  console.log(JSON.stringify({ status: "passed", actual_native_cleanup: true, common_identity_preserved: true, historical_update_and_throttle: true, invalid_recent_evidence_refused: true, no_branch_moved: true, cases, commands }));
} finally { await rm(root, { recursive: true, force: true }); }
