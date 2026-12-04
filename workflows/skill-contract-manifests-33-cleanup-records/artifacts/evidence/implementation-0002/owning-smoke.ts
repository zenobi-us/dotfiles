// Disposable actual-entrypoint verification; no eligible branch removal is invoked.
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const source = process.cwd();
const owner = join(source, 'mise/conf.d/devtools-agent/bundles/developer/skills/git/cleanup-merged');
const root = await mkdtemp('/tmp/cleanup-smoke-');
const env = { ...process.env, MISE_BUN_VERSION:'1.4.4', MISE_WORKTRUNK_VERSION:'0.80.0', XDG_STATE_HOME: join(root,'state'), XDG_CONFIG_HOME: join(root,'config'), GIT_CONFIG_GLOBAL:'/dev/null', GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_COUNT:'1', GIT_CONFIG_KEY_0:'core.hooksPath', GIT_CONFIG_VALUE_0:'/dev/null', MUXER_SUBAGENT_DEPTH:'0' };
const checks: Array<{argv: string[]; cwd: string; exit: number; stdout: string; stderr: string}> = [];
async function run(argv: string[], cwd: string, stdin?: string, expected = 0) {
 const child = Bun.spawn(argv,{cwd,env,stdout:'pipe',stderr:'pipe',stdin:stdin === undefined ? 'ignore' : 'pipe'});
 if (stdin !== undefined) { child.stdin.write(stdin); child.stdin.end(); }
 const [stdout,stderr,exit] = await Promise.all([new Response(child.stdout).text(),new Response(child.stderr).text(),child.exited]);
 checks.push({argv,cwd,exit,stdout,stderr});
 if(exit !== expected) throw new Error(`Unexpected exit ${exit}: ${stderr}`);
 return { stdout,stderr,exit };
}
function assert(condition: unknown, message: string) { if (!condition) throw new Error(message); }
let failure: string | undefined;
try {
 await mkdir(env.XDG_CONFIG_HOME,{recursive:true});
 const fixture = join(root,'fixture'); await mkdir(fixture);
 const built = await run(['mise','exec','--','bun','run',join(owner,'scripts/fixture.ts'),fixture],source);
 const {repo} = JSON.parse(built.stdout);
 const cli = join(owner,'scripts/cleanup-merged.ts');
 const git = async (...args: string[]) => (await run(['git','-C',repo,...args],source)).stdout;
 const common = (await git('rev-parse','--path-format=absolute','--git-common-dir')).trim();
 const stateDir=join(env.XDG_STATE_HOME,'cleanup-merged'); await mkdir(stateDir,{recursive:true});
 const stateFile=join(stateDir,createHash('sha256').update(common).digest('hex').slice(0,16)+'.json');
 const branches = await git('branch','--format=%(refname:short)');
 const native = JSON.stringify({cwd:repo,session_id:'fixture',hook_event_name:'SessionStart'});
 const hook = () => run([cli,'session-start'],repo,native);
 const list = JSON.parse((await run([cli,'list','--json','--min-age=0s'],repo)).stdout);
 assert(list.schemaVersion==='cleanup-list-result/v1' && list.repo===repo && list.removable.some((x: {branch: string})=>x.branch==='feat/fresh'),'list result meaning');
 const initial = await hook(); assert(!initial.stderr,'initial hook failed');
 const created=JSON.parse(await readFile(stateFile,'utf8'));
 assert(created.schemaVersion==='cleanup-inspection-state/v2' && created.repo===common && created.checkedAt>0,'initial state meaning');
 for(const current of [false,true]) {
   const original=JSON.stringify({...(current?{schemaVersion:'cleanup-inspection-state/v2'}:{}),checkedAt:Date.now(),repo:common,authored:{count:1000,note:'keep'}})+'\n';
   await writeFile(stateFile,original); await hook(); assert(await readFile(stateFile,'utf8')===original,'recent bytes changed');
   await run([cli,'list','--json','--min-age','0s'],repo); assert(await readFile(stateFile,'utf8')===original,'list mutated evidence');
   await writeFile(stateFile,JSON.stringify({...(current?{schemaVersion:'cleanup-inspection-state/v2'}:{}),checkedAt:0,repo:common,authored:{count:1000,note:'keep'}}));
   const output=await hook(); assert(!output.stderr,'stale hook failed');
   const after=JSON.parse(await readFile(stateFile,'utf8')); assert(after.schemaVersion==='cleanup-inspection-state/v2' && after.repo===common && after.checkedAt>0 && after.authored.note==='keep' && after.authored.count===1000,'state update lost meaning');
 }
 const valid={checkedAt:0,repo:common};
 const rejected=[
 {...valid,schemaVersion:'unknown/v1'}, {...valid,schemaVersion:null}, {...valid,schemaVersion:'cleanup-inspection-state/v1'},
 {...valid,schemaVersion:'cleanup-inspection-state/v2',schema:'unknown/v1'}, {...valid,version:null},
 {...valid,checkedAt:'0'}, {...valid,checkedAt:null}, {...valid,checkedAt:-1}, {...valid,repo},
 {...valid,immutable:true},
 ].map(x=>Buffer.from(JSON.stringify(x)));
 rejected.push(Buffer.from(`{"checkedAt":0,"repo":${JSON.stringify(common)},"authored":9007199254740993}`));
 rejected.push(Buffer.from(`{"checkedAt":0,"repo":${JSON.stringify(common)},"authored":-0}`));
 rejected.push(Buffer.from(`{"schemaVersion":"unknown/v1","schemaVersion":"cleanup-inspection-state/v2","checkedAt":0,"repo":${JSON.stringify(common)}}`));
 rejected.push(Buffer.from('{malformed')); rejected.push(Buffer.from([0xff,0x7b]));
 for(const bytes of rejected) {
  await writeFile(stateFile,bytes); const output=await hook(); assert(!!output.stderr,'unsupported state not refused');
  assert((await readFile(stateFile)).equals(bytes),'refused state changed');
 }
 const other=join(root,'external-state'); const raw=JSON.stringify(valid); await writeFile(other,raw);
 await unlink(stateFile); await symlink(other,stateFile); assert(!!(await hook()).stderr,'symlink not refused'); assert(await readFile(other,'utf8')===raw,'symlink target changed');
 await unlink(stateFile); await link(other,stateFile); assert(!!(await hook()).stderr,'hardlink not refused'); assert(await readFile(other,'utf8')===raw,'hardlink changed'); await unlink(stateFile);
 const refused = await run([cli,'remove','feat/unmerged','--min-age=0s'],repo,undefined,1);
 const removal=JSON.parse(refused.stdout); assert(removal.schemaVersion==='cleanup-remove-result/v1' && removal.removed.length===0 && removal.refused[0].branch==='feat/unmerged','unsafe removal not refused');
 assert(await git('branch','--format=%(refname:short)')===branches,'branches changed');
 const router=join(source,'mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts');
 await run([router,'validate','--skill',owner],repo);
 for (const contract of ['cleanup-inspection-state/v1','cleanup-inspection-state/v2','cleanup-list-result/v1','cleanup-remove-result/v1']) await run([router,'resolve','--skill',owner,'--contract',contract],repo);
 await run(['mise','exec','--','bun','test','--install=fallback',join(owner,'scripts/state.test.ts')],source);
} catch(error) { failure=String(error); }
finally { await rm(root,{recursive:true,force:true}); }
await writeFile('/tmp/cleanup-smoke-results.json',JSON.stringify({source,checks,failure:failure??null},null,2));
console.log(JSON.stringify({checks:checks.length,failure:failure??null}));
if(failure) process.exitCode=1;
