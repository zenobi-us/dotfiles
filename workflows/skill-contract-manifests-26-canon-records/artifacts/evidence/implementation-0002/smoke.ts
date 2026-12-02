// Reproduce public manifest resolution and owning record operations on isolated fixtures.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';
const [owner, shared, logPath] = process.argv.slice(2);
if (!owner || !shared || !logPath) throw Error('Supply owner, public shared router and log path.');
const temporary = await mkdtemp(join(tmpdir(), 'canon-cli-smoke-'));
const transcript: unknown[] = [];
function run(argv: string[], expected = 0) {
  const p = Bun.spawnSync(argv, { cwd: temporary, stdout: 'pipe', stderr: 'pipe' });
  const result = { argv, cwd: temporary, exit_code: p.exitCode, expected_exit: expected, stdout: p.stdout.toString(), stderr: p.stderr.toString() };
  transcript.push(result);
  assert.equal(result.exit_code, expected, JSON.stringify(result));
  return result.stdout;
}
const command = (name: string, ...args: string[]) => [join(owner, 'scripts/router.ts'), name, ...args];
const equal = async (path: string, original: Buffer) => assert.deepEqual(await readFile(path), original);
try {
  run([shared, 'validate', '--skill', owner]);
  for (const id of ['canon-source-record/v1','canon-source-record/v2','canon-reconciliation/v1','canon-reconciliation/v2']) run([shared,'resolve','--skill',owner,'--contract',id]);
  const names=['current-source.md','other-source.md','current-conflict.md','historical-source.md','historical-conflict.md'];
  for (const name of names) {
    const bytes=await readFile(join(owner,'examples',name));
    const path=join(temporary,name);
    await writeFile(path,bytes);
    run(command('read',path));
    await equal(path,bytes);
  }
  const source=join(temporary,names[0]);
  const other=join(temporary,names[1]);
  const conflict=join(temporary,names[2]);
  const original=await readFile(source);
  const report=JSON.parse(run(command('check-conflict',conflict,source,other)));
  assert.equal(report.status,'unresolved');
  assert.equal(report.claims[0].canon,'official-primary');
  assert.equal(report.claims[1].canon,'secondary');
  assert.equal(report.claims[1].locator,'section Gate hours');
  assert.equal(report.claims[1].uncertainty,'The guide does not identify its primary evidence.');
  await equal(source,original);
  const created=join(temporary,'created.md');
  run(command('create',source,created));
  await equal(created,original);
  run(command('create',other,created),1);
  await equal(created,original);
  const request=join(temporary,'request.json');
  await writeFile(request,JSON.stringify({note:'## Interpretation\nThe council motive remains uncertain.'}));
  run(command('append-note',created,request));
  const after=await readFile(created);
  assert.deepEqual(after.subarray(0,original.length),original);
  const persisted=JSON.parse(run(command('read',created)));
  const before=JSON.parse(run(command('read',source)));
  assert.deepEqual(persisted.metadata,before.metadata);
  for (const name of names.slice(3)) {
    const path=join(temporary,name); const bytes=await readFile(path);
    run(command('append-note',path,request),1); await equal(path,bytes);
    run([shared,'safe-upgrade','--skill',owner,'--owner','file:scripts/owner.ts','--artifact',path,'--operation','upgrade'],1); await equal(path,bytes);
  }
  const unknown=join(temporary,'unknown.md');
  const unknownBytes=Buffer.from(original.toString().replace('/v2','/v99'));
  await writeFile(unknown,unknownBytes);
  run(command('read',unknown),1); run(command('append-note',unknown,request),1); await equal(unknown,unknownBytes);
  const relabelled=join(temporary,'relabelled.md');
  const relabelledBytes=Buffer.from((await readFile(join(temporary,'historical-source.md'),'utf8')).replace('---\n','---\nschemaVersion: canon-source-record/v2\n'));
  await writeFile(relabelled,relabelledBytes); run(command('append-note',relabelled,request),1); await equal(relabelled,relabelledBytes);
  const immutable=join(temporary,'immutable.md');
  const immutableBytes=Buffer.from(original.toString().replace('schemaVersion:','immutable: true\nschemaVersion:'));
  await writeFile(immutable,immutableBytes); run(command('append-note',immutable,request),1); await equal(immutable,immutableBytes);
  const selected=join(temporary,'selected.json');
  await writeFile(selected,JSON.stringify([source,join(temporary,'historical-source.md'),immutable]));
  const historicalBefore=await readFile(join(temporary,'historical-source.md'));
  const bulk=JSON.parse(run([shared,'bulk-upgrade','--skill',owner,'--owner','file:scripts/owner.ts','--artifacts',selected],1));
  assert.equal(bulk.status,'partial');
  assert.deepEqual(bulk.results.map((result: {status:string;changed:boolean})=>[result.status,result.changed]),[['completed',false],['failed',false],['failed',false]]);
  await equal(source,original); await equal(join(temporary,'historical-source.md'),historicalBefore); await equal(immutable,immutableBytes);
  transcript.push({assertions:'Verified persisted fields, both conflicting citations, commentary prefix preservation, historical read-only bytes and rejected current/legacy/unknown/immutable conversion bytes.'});
  console.log(JSON.stringify({status:'passed',commands:transcript.length-1}));
} finally {
  await writeFile(logPath,JSON.stringify(transcript,null,2)+'\n');
  await rm(temporary,{recursive:true,force:true});
}
