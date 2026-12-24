import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-18-manifest-coverage/mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore';
const router = '/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts';
const dir = mkdtempSync(join(tmpdir(), 'pixelcore-owner-check-'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const commands = [];
function run(argv) {
  const result = spawnSync(argv[0], argv.slice(1), { cwd: dir, encoding: 'utf8' });
  commands.push({ argv, cwd: dir, exit_code: result.status, stdout: result.stdout, stderr: result.stderr });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}
try {
  writeFileSync(join(dir, 'brief.json'), JSON.stringify({ size: [32, 32], shapes: [{ id: 'tile', box: [0.25, 0.5, 0.5, 0.25], tone: '#445566' }] }));
  run(['node', `${root}/scripts/refkit.mjs`, 'plan', '--brief', 'brief.json', '--out', 'plan.json']);
  run(['node', `${root}/scripts/refkit.mjs`, 'plan-check', 'plan.json']);
  const before = readFileSync(join(dir, 'plan.json'));
  const manifest = JSON.parse(run([router, 'validate', '--skill', root])).manifest;
  assert.ok(readFileSync(join(dir, 'plan.json')).equals(before));
  const definition = JSON.parse(run([router, 'resolve', '--skill', root, '--contract', 'pixelcore-plan/v1']));
  assert.ok(readFileSync(join(dir, 'plan.json')).equals(before));
  assert.equal(definition.content, readFileSync(`${root}/references/plan-v1.md`, 'utf8'));
  assert.deepEqual(manifest.produces, ['pixelcore-plan/v1']);
  assert.deepEqual(manifest.accepts, ['pixelcore-plan/v1']);
  const { validatePlan, blockoutScene } = await import(pathToFileURL(`${root}/assets/engine/world/blockout.js`));
  const plan = JSON.parse(before);
  assert.equal(plan.version, 1);
  assert.deepEqual(validatePlan(plan), []);
  const regions = [{ name: 'tile', shape: 'tile', box: [8, 16, 16, 8] }];
  assert.deepEqual(blockoutScene(plan).regions, regions);
  for (const version of [0, 2, '1', undefined]) {
    const other = { ...plan, version };
    if (version === undefined) delete other.version;
    assert.deepEqual(validatePlan(other), [`invalid: version is ${JSON.stringify(version)}, this loader reads 1`]);
    assert.deepEqual(blockoutScene(other).regions, regions);
  }
  assert.ok(readFileSync(join(dir, 'plan.json')).equals(before));
  console.log(JSON.stringify({ status: 'passed', cases: ['v1 produced, checked and loaded', '0 rejected', '2 rejected', 'string version rejected', 'missing version rejected', 'direct construction preserves owner behavior', 'public validation and resolution preserve plan bytes'], plan_sha256: sha(before), commands }, null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
