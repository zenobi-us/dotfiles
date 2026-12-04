// Disposable acceptance driver. No media, network or native job commands.
import { mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync, linkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const source = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-36-comfy-director';
const output = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/implementation-0002';
const cli = join(source, 'mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts');
mkdirSync(output, { recursive: true });
const sourceCommit = '6ccba64352ecf09615890becb2e67512eeca79c2';
const sourceTree = '4cc6a61cc6b16727ae143042d682064d9cfdcf7e';
const checks: object[] = [];
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const snapshot = (root: string) => Object.fromEntries(['job_ids.txt', 'LOG.md', 'qc/QC_LOG.md', 'event.json'].map(file => { const path = join(root, file); return [file, existsSync(path) ? { bytes: readFileSync(path).length, sha256: hash(readFileSync(path)) } : null]; }));
function fixture(name: string, mapping = '', log = '', qc?: string): string {
  const root = join(output, 'fixtures', name);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'job_ids.txt'), mapping);
  writeFileSync(join(root, 'LOG.md'), log);
  if (qc !== undefined) { mkdirSync(join(root, 'qc')); writeFileSync(join(root, 'qc/QC_LOG.md'), qc); }
  return root;
}
function invoke(root: string, command: string, event?: object, expected = 0) {
  const argv = [cli, command, root];
  if (event) { writeFileSync(join(root, 'event.json'), JSON.stringify(event)); argv.push(join(root, 'event.json')); }
  const before = snapshot(root);
  const result = spawnSync(argv[0], argv.slice(1), { cwd: source, encoding: 'utf8' });
  const after = snapshot(root);
  checks.push({ argv, cwd: source, exit_code: result.status, source_commit: sourceCommit, source_tree: sourceTree, stdout: result.stdout, stderr: result.stderr, before, after });
  assert.equal(result.status, expected, result.stderr);
  if (command !== 'record' || expected !== 0) assert.deepEqual(after, before, 'Read/refusal changed original bytes');
  return result.status === 0 ? JSON.parse(result.stdout) : null;
}
const event = (kind: string, fields: object = {}) => ({ schemaVersion: 'director-event/v1', kind, at: '2026-12-04T12:00:00Z', jobName: 'shot_s3', promptId: '27dd45b4', reason: 'Authored reason — retain this text', ...fields });
const current = fixture('current');
invoke(current, 'resume');
assert.equal(existsSync(join(current, 'qc')), false);
invoke(current, 'record', event('submit', { source: { project: 'forged' }, nativeStatus: 'completed', stale: false, authored: { keep: ['one', 'two'] } }));
invoke(current, 'record', event('failure', { code: 'transient_auth' }));
invoke(current, 'record', event('resubmit', { jobName: 'shot_s3_resubmit', promptId: 'next-short', previousPromptId: '27dd45b4' }));
invoke(current, 'record', event('qc', { verdict: 'fail', findings: 'Frame 12: background crawl.', reason: 'Same keyframe, new seed; recut if second take fails' }));
invoke(current, 'record', event('canonical', { reference: 'ref_ray.png', affectedPromptIds: ['27dd45b4'], reason: 'Recast; original shot stale' }));
invoke(current, 'record', event('qc', { verdict: 'pass', findings: 'Frame 12: face matches.' }));
invoke(current, 'record', event('invalidate', { promptId: 'next-short', jobName: 'shot_s3_resubmit', affectedPromptIds: ['next-short'], reason: 'Prompt changed; reroll required' }));
for (const command of ['resume', 'qc']) {
  const view = invoke(current, command);
  assert.deepEqual(view.jobs.map((job: { promptId: string }) => job.promptId), ['27dd45b4', 'next-short']);
  assert.ok(view.jobs.every((job: { stale: boolean; nativeStatus: string }) => job.stale && job.nativeStatus === 'unobserved'));
  assert.equal(view.jobs[0].lastQC.verdict, 'pass');
  assert.equal(view.source.project, current);
  assert.equal(view.jobs[0].events[0].source.project, 'forged');
  assert.deepEqual(view.jobs[0].events[0].authored, { keep: ['one', 'two'] });
}
for (const [name, mapping, log, qc] of [
  ['historical-lf', 'shot_s3 27dd45b4\nshot_s3 old-other\n', '17:50 DECISION recast protagonist -> ref_ray.png canonical; vo2 stale\n', 'Frame 12: background crawl.\n'],
  ['historical-crlf-no-final-newline', 'shot_s3 27dd45b4\r\n\r\nshot_s3 old-other', '17:36 ERROR shot_s3 transient_auth -> RESUBMIT 27dd45b4', 'Frame 12: background crawl.\r\n']
]) {
  const root = fixture(name, mapping, log, qc);
  for (const command of ['resume', 'qc']) {
    const view = invoke(root, command);
    assert.equal(view.jobs[0].requiresHistoricalReview, true);
    assert.equal(view.notes[0].text, log);
    assert.equal(view.notes[1].text, qc);
  }
  invoke(root, 'record', event('resubmit', { jobName: 'shot_s3_resubmit', promptId: 'new-short', previousPromptId: '27dd45b4' }));
  invoke(root, 'record', event('qc', { verdict: 'fail', findings: 'Frame 12: old casting', reason: 'Stale context needs human review' }));
  assert.ok(readFileSync(join(root, 'job_ids.txt'), 'utf8').startsWith(mapping));
  assert.ok(readFileSync(join(root, 'LOG.md'), 'utf8').startsWith(log));
  assert.ok(readFileSync(join(root, 'qc/QC_LOG.md'), 'utf8').startsWith(qc));
  invoke(root, 'resume');
  invoke(root, 'qc');
}
for (const bad of [event('failure', { schemaVersion: 'director-event/v999', code: 'bad' }), event('failure', { schema: 'director-event/v1', code: 'bad' }), event('failure', { schemaVersion: undefined, code: 'bad' }), event('qc', { verdict: 'pass' }), event('failure', { code: 'bad', at: '2026-02-31T12:00:00Z' }), event('resubmit', { promptId: 'other', previousPromptId: 'missing' }), event('submit'), event('invalidate', { affectedPromptIds: ['missing'] })]) invoke(current, 'record', bad, 1);
for (const [name, mapping, log, qc] of [
  ['unknown-map-identity', 'schemaVersion: director-job-map/v999\n', '', ''],
  ['malformed-map', 'shot_s3 id extra\n', '', ''],
  ['duplicate-map', 'shot_s3 id\nother id\n', '', ''],
  ['unknown-event-identity', 'shot_s3 27dd45b4\n', '<!-- director-record '+JSON.stringify(event('submit', { schemaVersion: 'director-event/v999' }))+' -->\n', ''],
  ['conflicting-event-identity', 'shot_s3 27dd45b4\n', '<!-- director-record '+JSON.stringify(event('submit', { schema: 'director-event/v1' }))+' -->\n', ''],
  ['malformed-envelope', 'shot_s3 27dd45b4\n', '<!-- director-record {broken} -->\n', ''],
  ['mismatched-qc', 'shot_s3 27dd45b4\n', '<!-- director-record '+JSON.stringify(event('qc', { verdict: 'pass', findings: 'Frame 2: good' }))+' -->\n', '']
]) {
  const root = fixture(name, mapping, log, qc);
  invoke(root, 'resume', undefined, 1);
  invoke(root, 'qc', undefined, 1);
  invoke(root, 'record', event('failure', { code: 'error' }), 1);
}
for (const kind of ['symlink', 'hardlink']) {
  const root = fixture(kind, '', '', '');
  const target = join(root, 'protected.txt');
  writeFileSync(target, 'unchanged personal-equivalent fixture');
  rmSync(join(root, 'LOG.md'));
  if (kind === 'symlink') symlinkSync(target, join(root, 'LOG.md')); else linkSync(target, join(root, 'LOG.md'));
  invoke(root, 'record', event('submit'), 1);
  assert.equal(readFileSync(target, 'utf8'), 'unchanged personal-equivalent fixture');
  rmSync(join(root, 'LOG.md'));
  // Keep ordinary evidence files, not live links, for safe artifact publication.
  writeFileSync(join(root, 'LOG.md'), readFileSync(target));
}
const router = '/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts';
for (const args of [['validate', '--skill', join(source, 'mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director')], ...['director-job-map/v1', 'director-event/v1', 'director-view/v1'].map(contract => ['resolve', '--skill', join(source, 'mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director'), '--contract', contract])]) {
  const result = spawnSync(router, args, { cwd: '/tmp', encoding: 'utf8' });
  checks.push({ argv: [router, ...args], cwd: '/tmp', exit_code: result.status, source_commit: sourceCommit, source_tree: sourceTree, stdout: result.stdout, stderr: result.stderr });
  assert.equal(result.status, 0, result.stderr);
}
const tests = ['mise', 'exec', '--', 'bun', 'test', 'mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.test.ts'];
const result = spawnSync(tests[0], tests.slice(1), { cwd: source, encoding: 'utf8' });
checks.push({ argv: tests, cwd: source, exit_code: result.status, source_commit: sourceCommit, source_tree: sourceTree, stdout: result.stdout, stderr: result.stderr });
assert.equal(result.status, 0, result.stderr);
writeFileSync(join(output, 'checks.json'), JSON.stringify({ source_commit: sourceCommit, source_tree: sourceTree, no_native_service_access: true, checks }, null, 2)+'\n');
console.log(JSON.stringify({ sourceCommit, sourceTree, checks: checks.length, outcome: 'passed', report: join(output, 'checks.json') }));
