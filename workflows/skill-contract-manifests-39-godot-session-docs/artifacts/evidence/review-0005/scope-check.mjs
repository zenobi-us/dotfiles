import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const source = process.argv[2];
const out = dirname(fileURLToPath(import.meta.url));
const commit = 'bac950b3660d2079c898d475f7fc43a6cf6a215c';
const tree = '2cc2b89c786c0229e175bb51b66c5d156ebb92eb';
const base = '324144cbaf74537eed6f19efe06dadb0f9b2eaf4';
const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' });
const identity = git('rev-parse', 'HEAD', 'HEAD^{tree}').trim().split('\n');
assert.deepEqual(identity, [commit, tree]);
assert.equal(git('status', '--porcelain'), '');
const scope = git('diff', '--name-only', base, commit).trim().split('\n');
const godot = 'mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/';
const releases = [
  'mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json',
  'mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json',
];
assert.deepEqual(scope.slice().sort(), [...releases, godot + 'project/SKILL.md', godot + 'godot-mentor/SKILL.md'].sort());
for (const path of releases) {
  const before = JSON.parse(git('show', `${base}:${path}`));
  const after = JSON.parse(git('show', `${commit}:${path}`));
  const oldVersion = path.endsWith('marketplace.json') ? before.plugins.find(x => x.name === 'developer') : before;
  const newVersion = path.endsWith('marketplace.json') ? after.plugins.find(x => x.name === 'developer') : after;
  assert.equal(oldVersion.version, '0.2.122');
  assert.equal(newVersion.version, '0.2.123');
  oldVersion.version = newVersion.version;
  assert.deepEqual(before, after);
}
const original = JSON.parse(readFileSync(join(out, '../implementation-0001/before.json')));
const probe = JSON.parse(readFileSync(join(out, 'hook-probe.json')));
assert.deepEqual(probe.after.excluded, original.excluded);
assert.equal(probe.all_passed, true);
assert.equal(probe.records.length, 78);
assert.equal(Object.keys(probe.checks).length, 18);
const result = { source_commit: commit, source_tree: tree, source_clean: true, original_base: base, changed_files: scope, release_versions_only: true, excluded_files: Object.keys(original.excluded).length, original_pre_edit_hashes_bytes_modes_preserved: true, probe_cases: 78, probe_assertions: 18, all_passed: true };
writeFileSync(join(out, 'scope-check.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(result, null, 2));
