import { mkdtemp, mkdir, writeFile, rm, symlink, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recoverSource } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts';
const root = await mkdtemp(join(tmpdir(), 'review-traversal-'));
const mutations: unknown[] = [];
const exec = async (command:string,args:string[],cwd?:string) => { if(command==='wt' && (args.includes('switch')||args.includes('remove'))) mutations.push(args); const c=Bun.spawn([command,...args],{cwd,stdout:'pipe',stderr:'pipe',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}); const [out,err,code]=await Promise.all([new Response(c.stdout).text(),new Response(c.stderr).text(),c.exited]); return {code,stdout:code?out+'\n'+err:out}; };
const run = async(command:string,args:string[],cwd?:string) => {const r=await exec(command,args,cwd);if(r.code)throw Error(r.stdout);return r.stdout.trim()};
const exists = async(p:string) => {try {await lstat(p); return true;}catch(e){if(e && typeof e === 'object' && 'code' in e && e.code==='ENOENT')return false;throw e;}};
try {
 const base=join(root,'repo'), original=join(root,'original'), historical=join(root,'historical-alias/original');
 await run('git',['init','-q','-b','main',base]); await run('git',['-C',base,'config','user.name','Fixture']); await run('git',['-C',base,'config','user.email','fixture@example.invalid']); await writeFile(join(base,'payload.txt'),'retained\n');await run('git',['-C',base,'add','.']);await run('git',['-C',base,'commit','-qm','initial']);
 await run('wt',['--config-set',`worktree-path=${JSON.stringify(original)}`,'switch','--create','feature/T-1','--no-cd','--no-hooks'],base);
 const commit=await run('git',['-C',original,'rev-parse','HEAD']),tree=await run('git',['-C',original,'rev-parse','HEAD^{tree}']);
 await run('wt',['remove','feature/T-1','--no-delete-branch','--no-hooks','--foreground'],base);
 await symlink(root,join(root,'historical-alias'),'dir');await mkdir(join(root,'nested/child'),{recursive:true});await symlink(join(root,'nested/child'),join(root,'hop'),'dir');
 const fields={schemaVersion:'worktree-receipt/v4',receipt_id:'start-1',workflow_id:'T-1',phase:'start',event:'phase-start',status:'started',attempt:1,parent_receipt:null,repository:base,worktree:historical,workspace_path:historical,source_branch:'feature/T-1',base_branch:'main',source_commit:commit,source_tree:tree,created_at:'2026-10-01T00:00:00Z',muxer:'herdr-app',pane_id:'fixture',session_id:'fixture-session',agent:'omp',ticket:{backend:'local-markdown',id:'T-1',ref:'tracker/tickets/T-1.md'},ticket_ref:'tracker/tickets/T-1.md',workflow:{root:base,store:'repository',ref:'workflows/T-1'},inputs:[],outputs:[]};
 mutations.length=0;const destination=`${root}/hop/../original`;let result:unknown,error:string|undefined;
 try {result=await recoverSource(fields,base,{authorization:'Isolated review fixture permission',ownership:'inactive',uncommitted:'none'},exec,destination);}catch(e){error=String(e);}
 console.log(JSON.stringify({destination,historical,result,error,mutations,historical_exists:await exists(historical),lexical_original_exists:await exists(original),physical_destination_exists:await exists(join(root,'nested/original'))},null,2));
} finally {await rm(root,{recursive:true,force:true});}
