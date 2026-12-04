import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const root = mkdtempSync('/tmp/director-fixed-envelope-');
const cli = process.cwd() + '/mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts';
const snapshot = () => readdirSync(root).sort().map(name => [name, readFileSync(root + '/' + name).toString('hex')]);
const runs = [];
try {
  writeFileSync(root + '/job_ids.txt', '{"schemaVersion": "director-job-map/v999"}\n');
  writeFileSync(root + '/LOG.md', 'Historical notes.\r\n');
  writeFileSync(root + '/input.json', ' \n' + JSON.stringify({schemaVersion:'director-event/v1',kind:'submit',at:'2026-12-04T10:00:00Z',jobName:'shot',promptId:'short-id',reason:'approved'}) + '\t\n');
  const before = snapshot();
  for (const command of ['resume', 'qc', 'record']) {
    const argv = [cli, command, root, ...(command === 'record' ? [root + '/input.json'] : [])];
    const result = spawnSync(argv[0], argv.slice(1), {encoding:'utf8'});
    runs.push({argv,cwd:process.cwd(),exit_code:result.status,stdout:result.stdout,stderr:result.stderr,before,after:snapshot()});
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.deepEqual(snapshot(), before);
  }
  console.log(JSON.stringify({passed:true,complete_directory_and_event_bytes_preserved:true,runs},null,2));
} finally { rmSync(root,{recursive:true,force:true}); }
