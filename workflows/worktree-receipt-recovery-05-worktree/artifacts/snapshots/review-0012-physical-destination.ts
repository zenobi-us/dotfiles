import { mkdtemp, mkdir, writeFile, rm, symlink, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recoverSource } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts';
const root = await mkdtemp(join(tmpdir(), 'review-0012-alias-'));
const mutations: string[][] = [];
const exec = async (command: string, args: string[], cwd?: string) => {
 if (command === 'wt' && (args.includes('remove') || args.includes('switch'))) mutations.push(args);
 const child = Bun.spawn([command, ...args], { cwd, stdout:'pipe', stderr:'pipe' });
 const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
 return {code, stdout: code ? stdout + stderr : stdout};
};
const run = async (command: string, args: string[], cwd?: string) => {const r=await exec(command,args,cwd); if(r.code)throw Error(r.stdout);return r.stdout.trim();};
try {
 const base=join(root,'repo'), source=join(root,'original'), alias=join(root,'alias');
 await run('git',['init','-q','-b','main',base]);
 await run('git',['-C',base,'config','user.name','Fixture']); await run('git',['-C',base,'config','user.email','fixture@example.invalid']);
 await writeFile(join(base,'payload'),'retained\n'); await run('git',['-C',base,'add','.']); await run('git',['-C',base,'commit','-qm','Initial']);
 await run('wt',['--config-set',`worktree-path=${JSON.stringify(source)}`,'switch','--create','feature/T-1','--no-cd','--no-hooks'],base);
 const commit=await run('git',['-C',source,'rev-parse','HEAD']),tree=await run('git',['-C',source,'rev-parse','HEAD^{tree}']);
 const fields={schemaVersion:'worktree-receipt/v4',receipt_id:'start-1',workflow_id:'T-1',phase:'start',event:'phase-start',status:'started',attempt:1,parent_receipt:null,repository:base,worktree:source,workspace_path:source,source_branch:'feature/T-1',base_branch:'main',source_commit:commit,source_tree:tree,created_at:'2026-10-01T00:00:00Z',muxer:'tern',pane_id:'fixture',session_id:'fixture',agent:'omp',ticket:{backend:'local-markdown',id:'T-1',ref:'tracker/tickets/T-1.md'},ticket_ref:'tracker/tickets/T-1.md',workflow:{root:base,store:'repository',ref:'workflows/T-1'},inputs:[],outputs:[]};
 await run('wt',['remove','feature/T-1','--no-delete-branch','--no-hooks','--foreground'],base);
 await symlink(root,alias,'dir'); mutations.length=0;
 let outcome: unknown;
 try {outcome={returned:await recoverSource(fields,base,{authorization:'Approved isolated reproduction',ownership:'inactive',uncommitted:'none'},exec,join(alias,'original'))};} catch(error){outcome={error:String(error)};}
 console.log(JSON.stringify({outcome,mutations,historical_path_exists:await lstat(source).then(()=>true,()=>false)},null,2));
} finally {await rm(root,{recursive:true,force:true});}
