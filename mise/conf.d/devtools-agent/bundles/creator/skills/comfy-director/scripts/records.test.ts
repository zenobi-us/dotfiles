// Exercises the owning CLI against disposable records, never a Comfy service.
import { test, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, linkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const cli = join(import.meta.dir, 'records.ts');

function fixture(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'director-records-'));
  mkdirSync(join(root, 'qc'));
  for (const path of ['job_ids.txt', 'LOG.md', 'qc/QC_LOG.md']) writeFileSync(join(root, path), '');
  try { run(root); } finally { rmSync(root, { recursive: true, force: true }); }
}
function invoke(command: string, root: string, event?: Record<string, unknown>) {
  const args = [cli, command, root];
  if (event) { writeFileSync(join(root, 'input.json'), JSON.stringify(event)); args.push(join(root, 'input.json')); }
  return spawnSync(process.execPath, args, { encoding: 'utf8' });
}
function event(kind: string, fields: Record<string, unknown> = {}) {
  return { schemaVersion: 'director-event/v1', kind, at: '2026-12-04T12:00:00Z', jobName: 'shot', promptId: '27dd45b4', reason: 'Authored explanation', ...fields };
}
function snapshot(root: string) { return ['job_ids.txt', 'LOG.md', 'qc/QC_LOG.md'].map(path => readFileSync(join(root, path)).toString('hex')); }
function tree(root: string): unknown {
  return readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(entry =>
    [entry.name, entry.isDirectory() ? tree(join(root, entry.name)) : readFileSync(join(root, entry.name)).toString('hex')]);
}

test('resubmit retains identities; invalidation survives passing QC and forged source metadata', () => fixture(root => {
  expect(invoke('record', root, event('submit')).status).toBe(0);
  expect(invoke('record', root, event('resubmit', { jobName: 'shot_resubmit', promptId: 'next', previousPromptId: '27dd45b4' })).status).toBe(0);
  expect(invoke('record', root, event('canonical', { affectedPromptIds: ['27dd45b4'], reference: 'ref_ray.png', source: { project: 'forged' }, stale: false })).status).toBe(0);
  expect(invoke('record', root, event('qc', { verdict: 'pass', findings: 'Frame 12: face matches.' })).status).toBe(0);
  const before = snapshot(root);
  for (const command of ['resume', 'qc']) {
    const result = invoke(command, root);
    expect(result.status).toBe(0);
    const view = JSON.parse(result.stdout);
    expect(view.jobs.map((job: { promptId: string }) => job.promptId)).toEqual(['27dd45b4', 'next']);
    expect(view.jobs[0].stale).toBe(true);
    expect(view.jobs[0].lastQC.verdict).toBe('pass');
    expect(view.jobs[0].nativeStatus).toBe('unobserved');
    expect(view.source.project).toBe(root);
    expect(view.jobs[0].events[1].source.project).toBe('forged');
  }
  expect(snapshot(root)).toEqual(before);
}));

test('historical CRLF, short IDs and prose survive authorised appends byte-for-byte', () => fixture(root => {
  const oldMap = 'shot 27dd45b4\r\n\r\n';
  const oldLog = '17:50 DECISION recast -> vo2 stale; ref_ray.png canonical';
  writeFileSync(join(root, 'job_ids.txt'), oldMap);
  writeFileSync(join(root, 'LOG.md'), oldLog);
  writeFileSync(join(root, 'qc/QC_LOG.md'), 'Frame 5: background crawl.\r\n');
  const before = snapshot(root);
  const resumed = JSON.parse(invoke('resume', root).stdout);
  expect(resumed.jobs[0].requiresHistoricalReview).toBe(true);
  expect(resumed.notes[0].text).toBe(oldLog);
  expect(snapshot(root)).toEqual(before);
  expect(invoke('record', root, event('resubmit', { jobName: 'shot_resubmit', promptId: 'new-short', previousPromptId: '27dd45b4' })).status).toBe(0);
  expect(readFileSync(join(root, 'job_ids.txt'), 'utf8').startsWith(oldMap)).toBe(true);
  expect(readFileSync(join(root, 'LOG.md'), 'utf8').startsWith(oldLog + '\n')).toBe(true);
  expect(snapshot(root)[2]).toBe(before[2]);
}));

test('unknown identities, mismatched QC and unsafe records refuse before append', () => fixture(root => {
  expect(invoke('record', root, event('submit')).status).toBe(0);
  for (const invalid of [event('qc', { schemaVersion: 'director-event/v999' }), event('qc', { schema: 'future/v1' }), event('qc', { verdict: 'pass' }), event('resubmit', { promptId: 'other', previousPromptId: 'absent' }), event('submit'), event('invalidate', { affectedPromptIds: ['unknown'] }), event('failure', { code: 'error', at: '2026-02-31T00:00:00Z' }), event('submit', { jobName: 'schemaVersion:', promptId: 'new' })]) {
    const before = snapshot(root);
    expect(invoke('record', root, invalid).status).toBe(1);
    expect(snapshot(root)).toEqual(before);
  }
  writeFileSync(join(root, 'qc/QC_LOG.md'), '<!-- director-record {bad} -->\n');
  const before = snapshot(root);
  for (const command of ['resume', 'qc', 'record']) {
    expect(invoke(command, root, command === 'record' ? event('failure', { code: 'transient_auth' }) : undefined).status).toBe(1);
    expect(snapshot(root)).toEqual(before);
  }
}));

test('symlink and hardlink destinations cannot redirect appends', () => fixture(root => {
  const target = join(root, 'original.txt');
  writeFileSync(target, 'unchanged');
  rmSync(join(root, 'LOG.md'));
  symlinkSync(target, join(root, 'LOG.md'));
  expect(invoke('record', root, event('submit')).status).toBe(1);
  expect(readFileSync(target, 'utf8')).toBe('unchanged');
  expect(readFileSync(join(root, 'job_ids.txt'), 'utf8')).toBe('');
  rmSync(join(root, 'LOG.md'));
  linkSync(target, join(root, 'LOG.md'));
  expect(invoke('record', root, event('submit')).status).toBe(1);
  expect(readFileSync(target, 'utf8')).toBe('unchanged');
}));

test('JSON mapping representations refuse resume, qc and record without changing any fixture bytes', () => {
  const envelopes = [
    ...['schemaVersion', 'schema', 'schema_version', 'contract', 'contractVersion'].flatMap(key =>
      ['director-job-map/v1', 'director-job-map/v999'].flatMap(identity => [
        JSON.stringify({ [key]: identity }),
        JSON.stringify({ [key]: identity }, null, 2),
        ` \t{ "${key}" \t: "${identity}" }\r\n`,
      ])),
    '{"\\u0073chemaVersion": "director-job-map/v999"}',
    '{"jobs": []}',
    '[{"schemaVersion": "director-job-map/v1"}]',
    'shot old\n{"schemaVersion": "director-job-map/v999"}\n',
  ];
  for (const mapping of envelopes) fixture(root => {
    writeFileSync(join(root, 'job_ids.txt'), mapping);
    writeFileSync(join(root, 'LOG.md'), 'Historical production notes.\r\n');
    // Missing QC paths must remain missing on refusal.
    rmSync(join(root, 'qc'), { recursive: true });
    const input = join(root, 'input.json');
    writeFileSync(input, ` \n${JSON.stringify(event('submit'))}\t\n`);
    const before = tree(root);
    for (const command of ['resume', 'qc', 'record']) {
      const args = [cli, command, root, ...(command === 'record' ? [input] : [])];
      const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('');
      expect(tree(root)).toEqual(before);
    }
  });
});

test('headerless repeated names and opaque IDs retain every identity and byte prefix', () => {
  for (const separator of ['\n', '\r\n']) for (const finalNewline of ['', separator]) fixture(root => {
    const mapping = `shot short${separator}shot {opaque}${finalNewline}`;
    writeFileSync(join(root, 'job_ids.txt'), mapping);
    const before = snapshot(root);
    for (const command of ['resume', 'qc']) {
      const result = invoke(command, root);
      expect(result.status).toBe(0);
      const view = JSON.parse(result.stdout);
      expect(view.jobs.map((job: { jobName: string; promptId: string; nativeStatus: string }) =>
        [job.jobName, job.promptId, job.nativeStatus])).toEqual([
        ['shot', 'short', 'unobserved'], ['shot', '{opaque}', 'unobserved'],
      ]);
      expect(snapshot(root)).toEqual(before);
    }
    expect(invoke('record', root, event('resubmit', { promptId: 'next', previousPromptId: '{opaque}' })).status).toBe(0);
    expect(readFileSync(join(root, 'job_ids.txt'), 'utf8')).toBe(`${mapping}${finalNewline ? '' : '\n'}shot next\n`);
    const resumed = JSON.parse(invoke('resume', root).stdout);
    expect(resumed.jobs.map((job: { promptId: string }) => job.promptId)).toEqual(['short', '{opaque}', 'next']);
  });
});

test('unrepresentable submit and resubmit refuse without changing the project tree or event input', () => {
  for (const kind of ['submit', 'resubmit']) for (const ending of [null, '\n', '\r\n', '']) {
    for (const [jobName, promptId] of [
      ['{"schemaVersion":', '"director-job-map/v999"}'],
      ['{"jobs":', '[]}'],
      ['["first",', '"second"]'],
    ]) fixture(root => {
      if (ending === null) {
        for (const path of ['job_ids.txt', 'LOG.md']) rmSync(join(root, path));
      } else {
        writeFileSync(join(root, 'job_ids.txt'), `shot old${ending}`);
        writeFileSync(join(root, 'LOG.md'), `Historical notes.${ending}`);
      }
      rmSync(join(root, 'qc'), { recursive: true });
      const input = join(root, 'input.json');
      writeFileSync(input, ` \n${JSON.stringify(event(kind, { jobName, promptId, previousPromptId: 'old' }))}\t\n`);
      const before = tree(root);
      const result = spawnSync(process.execPath, [cli, 'record', root, input], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe('');
      expect(tree(root)).toEqual(before);
      for (const command of ['resume', 'qc']) expect(invoke(command, root).status).toBe(0);
      expect(tree(root)).toEqual(before);
    });
  }
});

test('every accepted event remains readable by resume and qc across historical line endings', () => {
  for (const ending of [null, '\n', '\r\n', '']) fixture(root => {
    const originals = ending === null ? ['', '', ''] : [`shot old${ending}`, `Production notes.${ending}`, `Frame notes.${ending}`];
    for (const [index, path] of ['job_ids.txt', 'LOG.md', 'qc/QC_LOG.md'].entries()) writeFileSync(join(root, path), originals[index]);
    const submitted = event('submit', { jobName: '{"schemaVersion":', promptId: '{opaque}' });
    const resubmitted = event('resubmit', { jobName: '{"schemaVersion":', promptId: 's', previousPromptId: '{opaque}' });
    const events = [
      submitted, resubmitted,
      event('failure', { ...submitted, kind: 'failure', code: 'transient_auth' }),
      event('invalidate', { ...submitted, kind: 'invalidate', affectedPromptIds: ['{opaque}'] }),
      event('canonical', { ...submitted, kind: 'canonical', affectedPromptIds: ['{opaque}'], reference: 'ref.png' }),
      event('qc', { ...submitted, kind: 'qc', verdict: 'pass', findings: 'Frame 12 matches.' }),
    ];
    for (const [index, value] of events.entries()) {
      expect(invoke('record', root, value).status).toBe(0);
      const before = snapshot(root);
      for (const command of ['resume', 'qc']) {
        const result = invoke(command, root);
        expect(result.status).toBe(0);
        const view = JSON.parse(result.stdout);
        expect(view.jobs.map((job: { jobName: string; promptId: string; line: number }) => [job.jobName, job.promptId, job.line])).toEqual([
          ...(ending === null ? [] : [['shot', 'old', 1]]),
          ['{"schemaVersion":', '{opaque}', ending === null ? 1 : 2],
          ...(index ? [['{"schemaVersion":', 's', ending === null ? 2 : 3]] : []),
        ]);
        expect(view.jobs.every((job: { nativeStatus: string }) => job.nativeStatus === 'unobserved')).toBe(true);
        expect(view.jobs[ending === null ? 0 : 1].stale).toBe(index >= 3);
        expect(view.events).toEqual(command === 'qc' ? (index === 5 ? [events[5]] : []) : events.slice(0, index + 1));
        expect(snapshot(root)).toEqual(before);
      }
      for (const [fileIndex, path] of ['job_ids.txt', 'LOG.md', 'qc/QC_LOG.md'].entries()) {
        expect(readFileSync(join(root, path), 'utf8').startsWith(originals[fileIndex])).toBe(true);
      }
    }
  });
});
