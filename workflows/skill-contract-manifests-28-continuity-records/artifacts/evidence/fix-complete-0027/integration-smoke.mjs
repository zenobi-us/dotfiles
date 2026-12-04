import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = process.cwd(), owner = join(root, "mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper"), cli = join(owner, 'scripts/router.ts'), scratch = mkdtempSync(join(tmpdir(), 'continuity-final-cli-')), checks = [];
const hash = p => createHash('sha256').update(readFileSync(p)).digest('hex');
function command(label, argv, expected = 0) { const p = Bun.spawnSync(argv, { cwd: scratch, stdout: 'pipe', stderr: 'pipe' }); const r = { label, argv, exit_code: p.exitCode, stdout: p.stdout.toString(), stderr: p.stderr.toString(), expected }; checks.push(r); assert.equal(expected === 0 ? p.exitCode === 0 : p.exitCode !== 0, true, JSON.stringify(r)); return r; }
const run = (label, args, expected = 0) => command(label, [process.execPath, '--install=fallback', cli, ...args], expected);
const mq = (source, target, query = 'import "github.com/harehare/okf.mq" | .') => command('fixture-markdown', ['mq', '--allow-http-import', '-I', 'raw', '-F', 'raw', '--atomic-output', 'always', '-o', target, query, source]);
try {
  for (const name of ['review.json', 'promise.json']) copyFileSync(join(owner, 'examples', name), join(scratch, name));
  mq(join(owner, 'examples/story.md'), join(scratch, 'story.md'));
  assert.deepEqual(readFileSync(join(scratch, 'story.md')), readFileSync(join(owner, 'examples/story.md')));
  const originalStory = readFileSync(join(scratch, 'story.md'));
  const rawReview = readFileSync(join(scratch, 'review.json'), 'utf8').trimEnd().replace(/}$/, ',"authoredNumber":9007199254740993,"negativeZero":-0}');
  writeFileSync(join(scratch, 'review-draft.json'), rawReview);
  assert.equal(run('read-current-exact', ['read', 'review-draft.json']).stdout, rawReview);
  run('record-review', ['record', 'review-draft.json', 'prior-review.json']);
  assert.equal(readFileSync(join(scratch, 'prior-review.json'), 'utf8'), rawReview);
  run('record-promise', ['record', 'promise.json', 'promise-record.json']);
  assert.deepEqual(readFileSync(join(scratch, 'promise-record.json')), readFileSync(join(scratch, 'promise.json')));
  assert.deepEqual(readFileSync(join(scratch, 'story.md')), originalStory);
  mq(join(scratch, 'story.md'), join(scratch, 'before.md'));
  mq(join(scratch, 'story.md'), join(scratch, 'story.md'), 'import "github.com/harehare/okf.mq" | replace(., "Ava speaks", "A recording of Ava speaks")');
  const changedStory = readFileSync(join(scratch, 'story.md')); assert.notDeepEqual(changedStory, originalStory);
  const approval = { schemaVersion: 'continuity-approved-change/v1', review: { path: 'prior-review.json', sha256: hash(join(scratch, 'prior-review.json')) }, finding: 0, authority: 'Story owner', decision: 'Synthetic fixture owner approves the recording explanation.', chronology: 'Death and appearance dates remain unchanged.', correction: 'Identify the later speech as a recording.', changes: [{ before: { path: 'before.md', sha256: hash(join(scratch, 'before.md')) }, after: { path: 'story.md', sha256: hash(join(scratch, 'story.md')) } }] };
  writeFileSync(join(scratch, 'change.json'), JSON.stringify(approval));
  run('refuse-missing-caller-authority', ['record-change', 'change.json', 'blocked.json'], 1); assert.equal(existsSync(join(scratch, 'blocked.json')), false);
  run('refuse-mismatched-caller-authority', ['record-change', 'change.json', 'blocked.json', '--authority', 'Another owner', '--decision', approval.decision], 1); assert.equal(existsSync(join(scratch, 'blocked.json')), false);
  run('record-approved-change', ['record-change', 'change.json', 'approved.json', '--authority', approval.authority, '--decision', approval.decision]);
  assert.deepEqual(JSON.parse(readFileSync(join(scratch, 'approved.json'), 'utf8')).changes, approval.changes);
  assert.equal(readFileSync(join(scratch, 'prior-review.json'), 'utf8'), rawReview); assert.equal(JSON.parse(rawReview).verdict, 'FAIL');
  for (const [label, value] of [['future', { ...JSON.parse(rawReview), schemaVersion: 'continuity-review/v999' }], ['alias', { ...JSON.parse(rawReview), schema: 'continuity-review/v1' }], ['stale', { ...JSON.parse(rawReview), sources: [{ path: 'story.md', sha256: '0'.repeat(64) }] }]]) { const bytes = JSON.stringify(value); writeFileSync(join(scratch, 'rejected.json'), bytes); run('refuse-' + label, ['record', 'rejected.json', 'rejected-output.json'], 1); assert.equal(existsSync(join(scratch, 'rejected-output.json')), false); assert.equal(readFileSync(join(scratch, 'rejected.json'), 'utf8'), bytes); assert.equal(readFileSync(join(scratch, 'prior-review.json'), 'utf8'), rawReview); }
  run('refuse-existing-output', ['record', 'promise.json', 'prior-review.json'], 1);
  run('refuse-conversion', ['upgrade', 'prior-review.json', 'converted.json'], 1); assert.equal(existsSync(join(scratch, 'converted.json')), false);
  assert.equal(run('read-retained-verdict', ['read', 'prior-review.json']).stdout, rawReview); assert.deepEqual(readFileSync(join(scratch, 'story.md')), changedStory);
  console.log(JSON.stringify({ status: 'passed', checks: checks.length, exact_reads: true, raw_numeric_lexemes_preserved: true, evidence_checked_creation: true, suggestions_preserve_story: true, separate_approval_required: true, approved_change_recorded: true, prior_FAIL_and_bytes_retained: true, refusal_preserves_bytes: true }));
} finally { rmSync(scratch, { recursive: true, force: true }); console.log(JSON.stringify({ checks, scratch_removed: true })); }
