import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { validatePhaseEvidence, authorizeRemovedFinish, artifactMetadata } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts';
const root = await mkdtemp('/tmp/review-auth-');
try {
 const workflow = {path: root, ref: 'workflows/T-1'};
 await mkdir(join(root, 'artifacts/snapshots'), {recursive: true});
 const artifact = async (name: string, value: unknown) => { const bytes = Buffer.from(JSON.stringify(value)); const ref = `workflows/T-1/artifacts/snapshots/${name}.json`; await writeFile(join(root, 'artifacts/snapshots', name + '.json'), bytes); return artifactMetadata(ref, bytes); };
 const policy = await artifact('policy', {schemaVersion:'worktree-launch-policy/v1',workflow_id:'T-1',phase:'finish',phase_start:'start',config:{ref:'docs/agents/worktree.toml',present:false,sha256:null},caller:{agent:'omp',version:'19.4.9',session:'parent',instance:'parent'},requested_selector:'inherit',selected_agent:'omp',native_target:{model:'selected'},expected_model:{provider:'fixture',model:'selected'},instructions:''});
 const model = await artifact('model',{schemaVersion:'muxer-model-check/v1',runId:'run',stage:'released',status:'accepted',state:{schemaVersion:'agent-model-state/v1',agent:'omp',version:'19.4.9',session:'worker',instance:'worker',revision:1,capturedAt:Date.now(),channel:'fixture',observed:{provider:'fixture',model:'selected'}}});
 const common = {schemaVersion:'worktree-receipt/v4',workflow_id:'T-1',phase:'finish',attempt:1,ticket_ref:'tracker/tickets/T-1.md',worktree:'/missing/source',workspace_path:'/missing/source',source_branch:'feature/T-1',base_branch:'main',source_commit:'a'.repeat(40),source_tree:'b'.repeat(40),launch_policy_ref:policy.ref};
 const start = {...common,receipt_id:'start',event:'phase-start',created_at:'2026-12-14T00:00:00Z',inputs:[policy]};
 const result = {...common,receipt_id:'result',parent_receipt:'start',event:'phase-result',status:'blocked',created_at:'2026-12-14T00:00:01Z',source_removed:true,session_id:'worker',agent:'omp',run_id:'run',operation_id:'operation',worker_model_ref:model.ref,inputs:[policy,model]};
 await validatePhaseEvidence(result,[start],workflow);
 console.log('History validator accepted a removed-source delegated result with no finish authorization or cleanup checkpoint.');
 const context = {receipt_schema:'worktree-receipt/v4',receipt_id:'result',workflow_id:'T-1',phase:'finish',event:'phase-result',attempt:1,parent_receipt:'start',ticket:{ref:common.ticket_ref},source:{worktree:common.worktree,branch:common.source_branch,base_branch:common.base_branch,commit:common.source_commit,tree:common.source_tree}};
 try { await authorizeRemovedFinish(context,result,root,workflow,[start],async()=>({code:0,stdout:''})); throw new Error('Unexpected publication acceptance'); } catch(error) { if (!String(error).includes('explicit authorization')) throw error; console.log('Publication authorization rejected the same missing evidence: '+String(error)); }
} finally {await rm(root,{recursive:true,force:true});}
