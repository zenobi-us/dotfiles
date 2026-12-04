// Check the configured source entrypoint with an existing node_modules directory.
import { mkdtemp, mkdir, cp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
const source=process.cwd(), root=await mkdtemp('/tmp/cleanup-installed-');
const log: Array<{argv:string[];cwd:string;exit:number;stdout:string;stderr:string}>=[];
const env={...process.env,MISE_BUN_VERSION:'1.4.4',MISE_WORKTRUNK_VERSION:'0.80.0',XDG_STATE_HOME:join(root,'state'),XDG_CONFIG_HOME:join(root,'config'),GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'core.hooksPath',GIT_CONFIG_VALUE_0:'/dev/null',MUXER_SUBAGENT_DEPTH:'0'};
async function run(argv:string[],cwd:string,stdin?:string) {
 const child=Bun.spawn(argv,{cwd,env,stdout:'pipe',stderr:'pipe',stdin:stdin===undefined?'ignore':'pipe'});
 if(stdin!==undefined){child.stdin.write(stdin);child.stdin.end();}
 const [stdout,stderr,exit]=await Promise.all([new Response(child.stdout).text(),new Response(child.stderr).text(),child.exited]);
 log.push({argv,cwd,exit,stdout,stderr}); if(exit||stderr) throw new Error(stderr||`Exit ${exit}`); return stdout;
}
let failure:string|null=null;
try {
 for(const relative of ['developer/skills/git/cleanup-merged','agent-core/skills/skill-contracts']) await cp(join(source,'mise/conf.d/devtools-agent/bundles',relative),join(root,'bundles',relative),{recursive:true});
 await mkdir(join(root,'node_modules')); await mkdir(join(root,'fixture')); await mkdir(env.XDG_CONFIG_HOME);
 const fixture=JSON.parse(await run(['mise','exec','--','bun','run',join(root,'bundles/developer/skills/git/cleanup-merged/scripts/fixture.ts'),join(root,'fixture')],source));
 const cli=join(root,'bundles/developer/skills/git/cleanup-merged/scripts/cleanup-merged.ts');
 const list=JSON.parse(await run([cli,'list','--json','--min-age=0s'],fixture.repo));
 if(list.schemaVersion!=='cleanup-list-result/v1') throw new Error('Missing list identity');
 await run([cli,'session-start'],fixture.repo,JSON.stringify({cwd:fixture.repo}));
} catch(error){failure=String(error);} finally{await rm(root,{recursive:true,force:true});}
await Bun.write('/tmp/cleanup-installed-results.json',JSON.stringify({source,log,failure},null,2));
console.log(JSON.stringify({checks:log.length,failure})); if(failure) process.exitCode=1;
