import { mkdtemp, mkdir, writeFile, readFile, rm, link, unlink, symlink } from 'node:fs/promises';
import { strict as a } from 'node:assert';
import { createHash } from 'node:crypto';
const source=process.cwd(), root=await mkdtemp('/tmp/cleanup-review-lead-'), repo=root+'/repo';
const cli=source+'/mise/conf.d/devtools-agent/bundles/developer/skills/git/cleanup-merged/scripts/cleanup-merged.ts';
const env={...process.env, XDG_CONFIG_HOME:root+'/config', XDG_STATE_HOME:root+'/state', GIT_CONFIG_GLOBAL:'/dev/null', GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_COUNT:'1', GIT_CONFIG_KEY_0:'core.hooksPath', GIT_CONFIG_VALUE_0:'/dev/null', MISE_BUN_VERSION:'1.4.4', MISE_WORKTRUNK_VERSION:'0.80.0', MUXER_SUBAGENT_DEPTH:'0'};
const commands=[], cases=[]; const hash=b=>createHash('sha256').update(b).digest('hex');
function run(argv,cwd=repo,stdin){const p=Bun.spawnSync(argv,{cwd,env,stdin:stdin===undefined?'ignore':Buffer.from(stdin),stdout:'pipe',stderr:'pipe'});const r={argv,cwd,exit_code:p.exitCode,stdout:Buffer.from(p.stdout).toString(),stderr:Buffer.from(p.stderr).toString()};commands.push(r);a.equal(r.exit_code,0,r.stderr);return r;}
try {
 await mkdir(repo); await mkdir(env.XDG_CONFIG_HOME);run(['git','init','--initial-branch=main']);
 await writeFile(repo+'/seed','review fixture\n');run(['git','add','seed']);run(['git','-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-m','isolated observation']);
 const common=run(['git','rev-parse','--path-format=absolute','--git-common-dir']).stdout.trim();
 const dir=env.XDG_STATE_HOME+'/cleanup-merged';await mkdir(dir,{recursive:true});const file=dir+'/'+hash(common).slice(0,16)+'.json';
 const hook=()=>run([cli,'session-start'],repo,JSON.stringify({cwd:repo}));
 const refs=run(['git','for-each-ref','--format=%(refname) %(objectname)']).stdout;
 for(const current of [false,true]) {
  const content=JSON.stringify({...current?{schemaVersion:'cleanup-inspection-state/v2'}:{},checkedAt:Date.now(),repo:common,extra:{number:1000,text:'authored'}})+'\n';await writeFile(file,content);
  const list=run([cli,'list','--json']);a.equal(JSON.parse(list.stdout).repo,repo);a.equal(await readFile(file,'utf8'),content);
  const r=hook();a.equal(r.stderr,'');a.equal(r.stdout,'');a.equal(await readFile(file,'utf8'),content);cases.push({case:current?'recent current':'recent historical',before:hash(content),after:hash(await readFile(file))});
 }
 for(const current of [false,true]) {
  await writeFile(file,JSON.stringify({...current?{schemaVersion:'cleanup-inspection-state/v2'}:{},checkedAt:0,repo:common,extra:{number:1000,text:'authored'}}));
  const r=hook();a.equal(r.stderr,'');a.equal(r.stdout,'');const state=JSON.parse(await readFile(file,'utf8'));a.equal(state.schemaVersion,'cleanup-inspection-state/v2');a.equal(state.repo,common);a.ok(state.checkedAt>Date.now()-60000);a.deepEqual(state.extra,{number:1000,text:'authored'});cases.push({case:current?'stale current':'stale historical',state});
 }
 const recent=JSON.stringify({checkedAt:Date.now(),repo:common});
 const bad=[recent.replace('{','{"schemaVersion":null,'),recent.replace('{','{"schema":null,'),recent.replace('{','{"schemaVersion":"cleanup-inspection-state/v2","version":null,'),recent.replace('{','{"schemaVersion":"unsupported/v1",'),recent.replace('{','{"n":9007199254740993,'),recent.replace('{','{"n":0.10000000000000001,'),recent.replace('{','{"n":-0,'),recent.replace('{','{"n":1,"n":2,'),recent.replace(common,repo),Buffer.concat([Buffer.from(recent.slice(0,-1)+',"note":"'),Buffer.from([0xff]),Buffer.from('"}')])];
 for(const content of bad){await writeFile(file,content);const before=await readFile(file);const r=hook();a.notEqual(r.stderr,'');a.equal(r.stdout,'');a.deepEqual(await readFile(file),before);cases.push({case:'invalid recent',before:hash(before),after:hash(await readFile(file)),diagnostic:r.stderr});}
 const immutable=JSON.stringify({checkedAt:0,repo:common,immutable:true});await writeFile(file,immutable);const refused=hook();a.notEqual(refused.stderr,'');a.equal(await readFile(file,'utf8'),immutable);cases.push({case:'immutable stale',before:hash(immutable),after:hash(await readFile(file))});
 const valid=JSON.stringify({checkedAt:0,repo:common});await writeFile(file,valid);await link(file,root+'/linked');let r=hook();a.notEqual(r.stderr,'');a.equal(await readFile(file,'utf8'),valid);await unlink(root+'/linked');
 await unlink(file);await writeFile(root+'/target',valid);await symlink(root+'/target',file);r=hook();a.notEqual(r.stderr,'');a.equal(await readFile(root+'/target','utf8'),valid);cases.push({case:'hardlink and symlink refuse',bytes:hash(valid)});
 a.equal(run(['git','for-each-ref','--format=%(refname) %(objectname)']).stdout,refs);
 console.log(JSON.stringify({status:'passed',cases,commands,branches_unchanged:true,fixtures_removed_on_exit:true}));
}finally{await rm(root,{recursive:true,force:true});}
