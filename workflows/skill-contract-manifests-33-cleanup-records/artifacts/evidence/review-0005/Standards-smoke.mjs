import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const source = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-33-cleanup-records';
const owner = join(source, 'mise/conf.d/devtools-agent/bundles/developer/skills/git/cleanup-merged');
const evidence = '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-33-cleanup-records/artifacts/evidence/review-0005/Standards-smoke.json';
const root = await mkdtemp('/tmp/standards-cleanup-');
const env = {...process.env, XDG_CONFIG_HOME:join(root,'config'), XDG_STATE_HOME:join(root,'state'), GIT_CONFIG_GLOBAL:'/dev/null', GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_COUNT:'1', GIT_CONFIG_KEY_0:'core.hooksPath', GIT_CONFIG_VALUE_0:'/dev/null', MISE_BUN_VERSION:'1.4.4', MISE_WORKTRUNK_VERSION:'0.80.0', MUXER_SUBAGENT_DEPTH:'0'};
const checks = []; const snapshots = []; const assertions=[];
async function run(argv,cwd,stdin='') {
 const p=Bun.spawn(argv,{cwd,env,stdin:'pipe',stdout:'pipe',stderr:'pipe'}); p.stdin.write(stdin);p.stdin.end();
 const [stdout,stderr,exit_code]=await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);
 const check={argv,cwd,exit_code,stdout,stderr}; checks.push(check);return check;
}
const cli=(args,cwd,stdin)=>run([join(owner,'scripts/cleanup-merged.ts'),...args],cwd,stdin);
try {
 const fixture=await run([process.execPath,join(owner,'scripts/fixture.ts'),root],source);assert.equal(fixture.exit_code,0,fixture.stderr);
 const {repo}=JSON.parse(fixture.stdout); const common=join(repo,'.git');
 const before=await run(['git','branch','--format=%(refname)'],repo);
 const list=await cli(['list','--json'],repo);assert.equal(list.exit_code,0,list.stderr); const result=JSON.parse(list.stdout);
 assert.equal(result.schemaVersion,'cleanup-list-result/v1'); assert.equal(result.repo,repo);assert.equal(result.target,'main');assert.deepEqual(result.removable.map(x=>x.branch),['feat/branch-only']);assertions.push('Actual list observes native Worktrunk integration without permission or mutation.');
 const stateDir=join(env.XDG_STATE_HOME,'cleanup-merged');await mkdir(stateDir,{recursive:true});
 const file=join(stateDir,createHash('sha256').update(common).digest('hex').slice(0,16)+'.json');
 const hook=()=>cli(['session-start'],repo,JSON.stringify({cwd:repo}));
 async function snapshot(label){const bytes=await readFile(file);snapshots.push({label,content:bytes.toString(),sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});return bytes;}
 const fresh=await hook();assert.equal(fresh.exit_code,0);assert.equal(fresh.stderr,'');const host=JSON.parse(fresh.stdout);assert.equal(host.continue,true);assert.equal(host.hookSpecificOutput.hookEventName,'SessionStart');assert(!('schemaVersion' in host));assert(host.hookSpecificOutput.additionalContext.includes('ask the user'));await snapshot('initial-current');assertions.push('Native host output stays untagged and requests approval.');
 for (const identity of [{schemaVersion:'cleanup-inspection-state/v2'},{}]) {
  await writeFile(file,JSON.stringify({...identity,checkedAt:Date.now(),repo:common,metadata:{count:1e3}})+'\n');const previous=await snapshot('recent-before');const h=await hook();assert.equal(h.stderr,'');assert.equal(h.stdout,'');assert((await readFile(file)).equals(previous));await snapshot('recent-after');
 }
 assertions.push('Recent current and genuine unversioned state remain byte-identical.');
 const metadata={note:'retained',nested:[true,null,{counter:1000}]};await writeFile(file,JSON.stringify({checkedAt:0,repo:common,metadata}));await snapshot('stale-historical-before');const stale=await hook();assert.equal(stale.stderr,'');const updated=JSON.parse((await snapshot('stale-historical-after')).toString());assert.equal(updated.schemaVersion,'cleanup-inspection-state/v2');assert.equal(updated.repo,common);assert(updated.checkedAt>Date.now()-60000);assert.deepEqual(updated.metadata,metadata);assertions.push('Completed stale inspection upgrades only through declared path and retains metadata.');
 const recent=Date.now(); const invalid=[
 JSON.stringify({schemaVersion:'cleanup-inspection-state/v99',checkedAt:recent,repo:common}),
 JSON.stringify({schemaVersion:null,checkedAt:recent,repo:common}),
 JSON.stringify({schemaVersion:'cleanup-inspection-state/v2',version:null,checkedAt:recent,repo:common}),
 JSON.stringify({checkedAt:recent,repo}),
 `{"checkedAt":${recent},"repo":${JSON.stringify(common)},"count":9007199254740993}`,
 `{"schemaVersion":"unknown/v1","schemaVersion":"cleanup-inspection-state/v2","checkedAt":${recent},"repo":${JSON.stringify(common)}}`,
 ];
 for(const content of invalid){await writeFile(file,content);const previous=await snapshot('invalid-before');const h=await hook();assert.equal(h.exit_code,0);assert.equal(h.stdout,'');assert(h.stderr.startsWith('cleanup-merged:'));assert((await readFile(file)).equals(previous));await snapshot('invalid-after');}
 assertions.push('Recent unknown/null/conflicting identity, wrong repository, lossy numbers and duplicate keys fail before throttle and preserve bytes.');
 const after=await run(['git','branch','--format=%(refname)'],repo);assert.equal(before.stdout,after.stdout);assertions.push('No branches removed.');
 const manifest=await run([join(source,'mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts'),'validate','--skill',owner],source);assert.equal(manifest.exit_code,0,manifest.stderr);JSON.parse(manifest.stdout);assertions.push('Public configured validator resolves complete manifest.');
} finally {
 await rm(root,{recursive:true,force:true});
 await writeFile(evidence,JSON.stringify({source_commit:'eb7c2d0964697251d59036b3be8af88f59a9f214',checks,snapshots,assertions,fixtures_removed:true},null,2)+'\n',{flag:'wx'});
}
console.log(JSON.stringify({checks:checks.length,assertions,evidence}));
