// Capture real owner CLI behavior and byte-preservation controls for CK-001.
import { readFileSync, writeFileSync, copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const source = process.argv[2];
const evidence = import.meta.dir;
const fixtures = join(evidence, 'fixtures');
mkdirSync(fixtures, { recursive: true });
const owner = join(source, 'mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper');
const cli = join(owner, 'scripts/router.ts');
const checks: unknown[] = [];
const git = Bun.spawnSync(['git','rev-parse','HEAD','HEAD^{tree}'], {cwd:source});
assert.equal(git.exitCode,0);
const [source_commit,source_tree] = git.stdout.toString().trim().split('\n');
function run(args: string[], expected: number, cwd = fixtures) {
 const argv = ['mise','exec','--','bun',cli,...args];
 const result = Bun.spawnSync(argv,{cwd});
 checks.push({argv,cwd,exit_code:result.exitCode,stdout:result.stdout.toString(),stderr:result.stderr.toString(),source_commit,source_tree});
 assert.equal(result.exitCode,expected,JSON.stringify(checks.at(-1)));
 return result.stdout;
}
const save = (name: string, value: unknown) => writeFileSync(join(fixtures,name),JSON.stringify(value,null,2)+'\n');
for(const name of ['story.md','review.json','promise.json','after.md','approved-change.json']) copyFileSync(join(owner,'examples',name),join(fixtures,name));
const original = new Map(['story.md','review.json','promise.json','after.md','approved-change.json'].map(name=>[name,readFileSync(join(fixtures,name))]));
for(const name of ['review','promise','approved-change']) assert.deepEqual(run(['read',name+'.json'],0),original.get(name+'.json'));
run(['record','review.json','prior-review.json'],0);
const prior=readFileSync(join(fixtures,'prior-review.json'));
assert.equal(JSON.parse(prior.toString()).verdict,'FAIL');
for(const [name,required,foreign] of [['promise','evidence','sources'],['review','sources','evidence']]) {
 const current=JSON.parse(original.get(name+'.json')!.toString());
 for(const [label,metadata] of [['plain',{}],['empty',{[foreign]:[]}],['foreign',{[foreign]:[{path:'missing.md',sha256:'0'.repeat(64)}],note:'Keep unknown metadata'}]] as const) {
  const valid=name+'-'+label+'.json'; const output='recorded-'+valid;
  save(valid,{...current,...metadata});
  const bytes=readFileSync(join(fixtures,valid));
  run(['record',valid,output],0);
  assert.deepEqual(readFileSync(join(fixtures,output)),bytes);
  assert.deepEqual(run(['read',output],0),bytes);
  const stale='stale-'+valid; const refused='refused-'+valid;
  save(stale,{...current,...metadata,[required]:[{...current[required][0],sha256:'0'.repeat(64)}]});
  const staleBytes=readFileSync(join(fixtures,stale));
  run(['record',stale,refused],1);
  assert.equal(existsSync(join(fixtures,refused)),false);
  assert.deepEqual(readFileSync(join(fixtures,stale)),staleBytes);
 }
}
const change={...JSON.parse(original.get('approved-change.json')!.toString()),sources:[],evidence:[],decisionOwner:'Intruder'};
save('change-foreign.json',change);
for(const flags of [[],['--authority','Intruder','--decision',change.decision],['--authority',change.authority,'--decision','Unapproved']]) {
 run(['record-change','change-foreign.json','refused-change.json',...flags],1);
 assert.equal(existsSync(join(fixtures,'refused-change.json')),false);
}
const approval=['--authority',change.authority,'--decision',change.decision];
run(['record-change','change-foreign.json','approved.json',...approval],0);
assert.deepEqual(readFileSync(join(fixtures,'approved.json')),readFileSync(join(fixtures,'change-foreign.json')));
for(const [label,bad] of [['review',{...change,review:{...change.review,sha256:'0'.repeat(64)}}],['after',{...change,changes:[{...change.changes[0],after:{...change.changes[0].after,sha256:'0'.repeat(64)}}]}]] as const) {
 save('bad-'+label+'.json',bad);
 run(['record-change','bad-'+label+'.json','refused-'+label+'.json',...approval],1);
 assert.equal(existsSync(join(fixtures,'refused-'+label+'.json')),false);
}
for(const command of ['upgrade','convert']) {
 run([command,'prior-review.json','refused-conversion.json'],1);
 assert.equal(existsSync(join(fixtures,'refused-conversion.json')),false);
}
for(const [name,bytes] of original) assert.deepEqual(readFileSync(join(fixtures,name)),bytes);
assert.deepEqual(readFileSync(join(fixtures,'prior-review.json')),prior);
const suiteArgv=['mise','exec','--','bun','test',join(owner,'scripts/records.test.ts')];
const suite=Bun.spawnSync(suiteArgv,{cwd:source});
checks.push({argv:suiteArgv,cwd:source,exit_code:suite.exitCode,stdout:suite.stdout.toString(),stderr:suite.stderr.toString(),source_commit,source_tree});
assert.equal(suite.exitCode,0);
const preserved=[...original].map(([name,bytes])=>({name,sha256:createHash('sha256').update(bytes).digest('hex'),unchanged:true}));
writeFileSync(join(evidence,'cli-checks.json'),JSON.stringify({source_commit,source_tree,checks,preserved,prior_verdict:'FAIL',prior_review_unchanged:true},null,2)+'\n');
console.log(JSON.stringify({source_commit,source_tree,commands:checks.length,all_expected:true,preserved:preserved.length,prior_verdict:'FAIL'}));
