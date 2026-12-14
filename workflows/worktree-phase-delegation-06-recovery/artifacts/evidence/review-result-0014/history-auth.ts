import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { loadTicketWorkflow } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts';
import { artifactMetadata } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts';
import { recoveryDecision } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts';
const root = await mkdtemp('/tmp/review-history-auth-');
const exec = async(command: string,args: string[],cwd?:string) => {
 if(command==='wt')return {code:0,stdout:'[]'};
 if(command.endsWith('/muxer-subagents/scripts/router.ts')) return {code:1,stdout:'No fixture run'};
 if(command==='gh'||args.includes('ls-remote'))return {code:0,stdout:command==='gh'?'[]':''};
 const p=Bun.spawnSync([command,...args],{cwd,stdout:'pipe',stderr:'pipe'});return {code:p.exitCode,stdout:new TextDecoder().decode(p.exitCode?p.stderr:p.stdout)};
};
const git=async(...args:string[])=>{const r=await exec('git',['-C',root,...args]);if(r.code)throw Error(r.stdout);return r.stdout.trim();};
try {
 await git('init','-q','-b','main');
 const tree=await git('mktree');
 const commit=await git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit-tree',tree,'-m','Fixture');
 await git('update-ref','refs/heads/main',commit);
 const context:any={repositoryRoot:root,origin:'https://github.com/example/review.git',canonicalOrigin:'github.com/example/review',slug:'review',root,sharedRoot:root,candidateSharedRoot:root,alignmentRoot:root,storage:'repository',mode:'repository',layout:{tracker:'tracker',tickets:'tracker/tickets',initiatives:'tracker/initiatives',sources:'sources'},routes:{alignment:{adapter:'markdown',store:'repository'},tickets:{adapter:'local-markdown',store:'repository'},initiatives:{adapter:'markdown',store:'repository'},workflows:{adapter:'files',store:'repository'},evidence:{adapter:'files',inherits:'workflows'},sources:{adapter:'files',inherits:'alignment'}}};
 const ticket:any={id:'T-1',title:'Fixture',ref:'tracker/tickets/T-1.md',backend:'local-markdown',status:'claimed',blockedBy:[],body:''};
 const artifact=async(name:string,value:unknown)=>{const bytes=Buffer.from(JSON.stringify(value));const ref=`workflows/T-1/artifacts/snapshots/${name}.json`;await writeFile(join(root,ref),bytes);return artifactMetadata(ref,bytes);};
 await mkdir(join(root,'workflows/T-1/artifacts/snapshots'),{recursive:true});
 const policy=await artifact('policy',{schemaVersion:'worktree-launch-policy/v1',workflow_id:'T-1',phase:'finish',phase_start:'finish-start',config:{ref:'docs/agents/worktree.toml',present:false,sha256:null},caller:{agent:'omp',version:'19.4.9',session:'parent',instance:'parent'},requested_selector:'inherit',selected_agent:'omp',native_target:{model:'selected'},expected_model:{provider:'fixture',model:'selected'},instructions:''});
 const model=await artifact('model',{schemaVersion:'muxer-model-check/v1',runId:'00000000-0000-4000-8000-000000000001',stage:'released',status:'accepted',state:{schemaVersion:'agent-model-state/v1',agent:'omp',version:'19.4.9',session:'worker',instance:'worker',revision:1,capturedAt:Date.now(),channel:'fixture',observed:{provider:'fixture',model:'selected'}}});
 const source=join(root,'removed-source');
 const common:any={schemaVersion:'worktree-receipt/v4',workflow_id:'T-1',attempt:1,repository:root,worktree:source,workspace_path:source,source_branch:'feature/T-1',base_branch:'main',source_commit:commit,source_tree:tree,muxer:'tern',agent:'omp',pane_id:'1',session_id:'parent',ticket:{id:ticket.id,ref:ticket.ref,backend:ticket.backend},ticket_ref:ticket.ref,workflow:{store:'repository',root,ref:'workflows/T-1'},inputs:[],outputs:[]};
 const start={...common,receipt_id:'start',phase:'start',event:'phase-start',status:'started',parent_receipt:null,created_at:'2026-12-14T00:00:00Z'};
 const finish={...common,receipt_id:'finish-start',phase:'finish',event:'phase-start',status:'started',parent_receipt:'start',created_at:'2026-12-14T00:00:01Z',launch_policy_ref:policy.ref,inputs:[policy]};
 const result={...common,receipt_id:'finish-result',phase:'finish',event:'phase-result',status:'blocked',parent_receipt:'finish-start',created_at:'2026-12-14T00:00:02Z',session_id:'worker',run_id:'00000000-0000-4000-8000-000000000001',operation_id:'operation',delegation_contract:'worktree-delegated-phase/v1',source_removed:true,launch_policy_ref:policy.ref,worker_model_ref:model.ref,inputs:[policy,model]};
 const rows=[start,finish,result];const bytes=rows.map(row=>JSON.stringify(row));
 await mkdir(join(root,'workflows/T-1/events'),{recursive:true});
 for(let i=0;i<rows.length;i++)await writeFile(join(root,'workflows/T-1/events',rows[i].receipt_id+'.json'),bytes[i]);
 const history=await loadTicketWorkflow(context,ticket,exec);
 const decision=recoveryDecision(ticket,{tickets:[ticket]},history);
 console.log(JSON.stringify({historyValid:history.inspection?.historyValid,error:history.error??null,diagnostics:history.diagnostics,decision}));
 if(history.inspection?.historyValid!==true||decision.mode!=='reconcile')throw Error('Expected invalid removed-source history acceptance');
 for(let i=0;i<rows.length;i++)if(await Bun.file(join(root,'workflows/T-1/events',rows[i].receipt_id+'.json')).text()!==bytes[i])throw Error('History mutated');
 console.log('Consumer accepted missing removed-source authorization/checkpoint and recommended reconciliation; original bytes stayed unchanged.');
} finally {await rm(root,{recursive:true,force:true});}
