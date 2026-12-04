// Exercises shipped commands in a disposable Git/Moon/package workspace; no network writes.
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const source=process.argv[2], evidence=process.argv[3];
const tmp=mkdtempSync(join(tmpdir(),'release-owner-smoke-'));
const checks=[];
mkdirSync(evidence,{recursive:true});
const env={PATH:process.env.PATH,HOME:join(tmp,'home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',NO_COLOR:'1'};
mkdirSync(env.HOME);
function run(argv,cwd=tmp,extra={},expected=0){
 const r=spawnSync(argv[0],argv.slice(1),{cwd,env:{...env,...extra},encoding:'utf8'});
 checks.push({argv,cwd,exit_code:r.status,stdout:r.stdout,stderr:r.stderr});
 assert.equal(r.status,expected,JSON.stringify(checks.at(-1))); return r.stdout;
}
try {
 cpSync(source,join(tmp,'deployment'),{recursive:true});
 mkdirSync(join(tmp,'.moon'));
 writeFileSync(join(tmp,'.moon/workspace.yml'),'projects:\n  deployment: deployment\n');
 run(['git','init','-q','-b','main']);run(['git','config','user.name','Fixture']);run(['git','config','user.email','fixture@example.invalid']);
 mkdirSync(join(tmp,'pkg'));
 const packageText='{"name":"demo","version":"1.2.3","authored":{"keep":true}}\n';
 writeFileSync(join(tmp,'pkg/package.json'),packageText);
 run(['git','add','.']);run(['git','commit','-qm','fixture']);
 run(['moon','query','tasks']);run(['moon','run','deployment:test']);
 const bin=join(tmp,'bin');mkdirSync(bin);
 writeFileSync(join(bin,'moon'),'#!/usr/bin/env bash\n[[ "$*" == "query projects" ]] || exit 90\nprintf \'%s\\n\' \'{"projects":[{"id":"demo","source":"pkg","tasks":{"publish":{}}}]}\'\n',{mode:0o755});
 writeFileSync(join(bin,'npm'),'#!/usr/bin/env bash\n[[ "$*" == "publish --access public --tag next" ]] || exit 90\nprintf \'%s\\n\' "$*" >> "$CALLS"\n',{mode:0o755});
 const sandbox={PATH:bin+':'+env.PATH};
 const resolver=join(tmp,'deployment/resolve-publish-metadata');
 const metadataFile=join(tmp,'metadata.json'), calls=join(tmp,'calls');
 let raw=run([resolver,'demo','next','main','2'],tmp,sandbox);
 const current=JSON.parse(raw);assert.equal(current.version,'1.3.0-next.1.2');assert.equal(current.stable_tag,'');
 writeFileSync(join(evidence,'current.json'),raw);writeFileSync(metadataFile,raw);
 run([join(tmp,'deployment/export-publish-metadata'),metadataFile,'demo','next']);
 const pubenv={...sandbox,PUBLISH_METADATA:metadataFile,PUBLISH_TARGET:'demo',PUBLISH_CHANNEL:'next',PUBLISH_VERSION:'88.0.0',CALLS:calls};
 run([join(tmp,'deployment/npm-publish')],join(tmp,'pkg'),pubenv);
 assert.equal(JSON.parse(readFileSync(join(tmp,'pkg/package.json'))).version,current.version);
 assert.equal(JSON.parse(readFileSync(join(tmp,'pkg/package.json'))).authored.keep,true);
 assert.equal(readFileSync(metadataFile,'utf8'),raw);
 writeFileSync(join(evidence,'package-after-current.json'),readFileSync(join(tmp,'pkg/package.json')));
 // Use the original producer at the approved source pin, not a relabeled current output.
 const old=run(['git','show','32f03b1de98d9a5de018ab21106e22fbc6395c65:'+process.argv[4]+'/resolve-publish-metadata'],process.argv[5]);
 writeFileSync(join(tmp,'historical-resolver'),old,{mode:0o755});
 writeFileSync(join(tmp,'pkg/package.json'),packageText);
 const historical=run([join(tmp,'historical-resolver'),'demo','next','main','2'],tmp,sandbox);
 writeFileSync(join(evidence,'historical.json'),historical);writeFileSync(metadataFile,historical);
 run([join(tmp,'deployment/npm-publish')],join(tmp,'pkg'),pubenv);
 assert.equal(readFileSync(metadataFile,'utf8'),historical);
 writeFileSync(join(evidence,'package-after-historical.json'),readFileSync(join(tmp,'pkg/package.json')));
 for(const bad of [{...current,schemaVersion:'publish-metadata/v9'},{...current,schema:null},{...current,target:'demo\nSECRET=bad'},{...current,commit_distance:-1}]){
  writeFileSync(join(tmp,'pkg/package.json'),packageText);writeFileSync(metadataFile,JSON.stringify(bad)+'\n');
  const before=readFileSync(metadataFile),beforeCalls=readFileSync(calls);
  run([join(tmp,'deployment/npm-publish')],join(tmp,'pkg'),pubenv,1);
  assert.deepEqual(readFileSync(metadataFile),before);assert.deepEqual(readFileSync(calls),beforeCalls);
  assert.equal(readFileSync(join(tmp,'pkg/package.json'),'utf8'),packageText);
 }
 run([resolver,'demo','next','feature/unsafe','1'],tmp,sandbox,1);
 run([resolver,'missing','latest','main','1'],tmp,sandbox,1);
 console.log('PASS: real Moon task, current and original pinned historical producer, npm consumption, refused-write and no-extra-publication byte equality');
} finally {
 writeFileSync(join(evidence,'smoke-checks.json'),JSON.stringify(checks,null,2)+'\n');
 rmSync(tmp,{recursive:true,force:true});
}
