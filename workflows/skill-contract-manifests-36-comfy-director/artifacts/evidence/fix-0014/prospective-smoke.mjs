import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const cli = join(process.cwd(), 'mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts');
const runs = [];
const tree = root => readdirSync(root, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).map(e => [e.name, e.isDirectory() ? tree(join(root,e.name)) : readFileSync(join(root,e.name)).toString('hex')]);
const base = mkdtempSync('/tmp/director-prospective-');
try {
  for (const ending of [null, '\n', '\r\n', '']) for (const kind of ['submit', 'resubmit']) {
    const root = join(base, `project-${runs.length}`); mkdirSync(root);
    if (ending !== null) { writeFileSync(join(root,'job_ids.txt'), `shot old${ending}`); writeFileSync(join(root,'LOG.md'), `Historical notes${ending}`); }
    const input = join(root,'event.json');
    const event = { schemaVersion:'director-event/v1', kind, at:'2026-12-04T12:00:00Z', jobName:'{"schemaVersion":', promptId:'"director-job-map/v999"}', previousPromptId:'old', reason:'Serialization boundary' };
    const run = (command, expected) => { const argv=[command,root,...(command==='record'?[input]:[])]; const p=spawnSync(cli,argv,{encoding:'utf8'}); runs.push({argv:[cli,...argv],exit:p.status,stdout:p.stdout,stderr:p.stderr}); assert.equal(p.status,expected,JSON.stringify(runs.at(-1))); return p.stdout ? JSON.parse(p.stdout) : null; };
    writeFileSync(input, ` \n${JSON.stringify(event)}\t\n`);
    const before=tree(root); run('record',1); assert.deepEqual(tree(root),before);
    run('resume',0); run('qc',0); assert.deepEqual(tree(root),before);
    if (kind==='resubmit' && ending===null) continue;
    event.promptId='{opaque}'; writeFileSync(input,JSON.stringify(event)); run('record',0);
    for (const command of ['resume','qc']) { const view=run(command,0); assert.equal(view.jobs.at(-1).promptId,'{opaque}'); assert.equal(view.jobs.at(-1).nativeStatus,'unobserved'); assert.equal(view.jobs.at(-1).line,ending===null?1:2); }
  }
  console.log(JSON.stringify({status:'passed',runs},null,2));
} finally { rmSync(base,{recursive:true,force:true}); }
