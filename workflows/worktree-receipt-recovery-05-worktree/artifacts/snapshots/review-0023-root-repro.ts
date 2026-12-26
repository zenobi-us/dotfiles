import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recoverSource } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts";
import { planRepair } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts";
import { linkedWorkflowRoot } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-validation.ts";
import { resolveSharedContext } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree/mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts";
const exec = async (command: string, args: string[], cwd?: string) => {
 const p = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
 const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
 return { code, stdout: code ? out + err : out };
};
const run = async (c: string, a: string[], cwd?: string) => { const r = await exec(c, a, cwd); if(r.code) throw Error(r.stdout); return r.stdout.trim(); };
const results = [];
for (const kind of ["relocated", "recreated"] as const) {
 const root = await mkdtemp(join(tmpdir(), "review-root-proof-"));
 try {
  const base = join(root,"repo"), old = join(root,"old"), next = join(root,"next");
  await run("git",["init","-q","-b","main",base]);
  for (const [key,value] of [["user.name","Fixture"],["user.email","fixture@example.invalid"]]) await run("git",["-C",base,"config",key,value]);
  await run("git",["-C",base,"remote","add","origin",`https://github.com/example/${root.split("/").at(-1)}.git`]);
  await mkdir(join(base,"docs/agents"),{recursive:true}); await mkdir(join(base,"tracker/tickets"),{recursive:true});
  await writeFile(join(base,"docs/agents/issue-tracker.md"),"---\nbackend: local-markdown\n---\n");
  await writeFile(join(base,"tracker/tickets/T-1.md"),"---\nid: T-1\ntitle: Recover source\nwork_status: claimed\nblocked_by: []\n---\n");
  await writeFile(join(base,"payload.txt"),"retained source\n");
  await run("git",["-C",base,"add","."]); await run("git",["-C",base,"commit","-qm","Fixture"]);
  await run("wt",["--config-set",`worktree-path=${JSON.stringify(old)}`,"switch","--create","feature/T-1","--no-cd","--no-hooks"],base);
  const commit=await run("git",["-C",old,"rev-parse","HEAD"]), tree=await run("git",["-C",old,"rev-parse","HEAD^{tree}"]);
  const ref="workflows/T-1/events/start-1.json";
  const fields={schemaVersion:"worktree-receipt/v4",receipt_id:"start-1",workflow_id:"T-1",phase:"start",event:"phase-start",status:"started",attempt:1,parent_receipt:null,repository:base,worktree:old,workspace_path:old,source_branch:"feature/T-1",base_branch:"main",source_commit:commit,source_tree:tree,created_at:"2026-10-01T00:00:00Z",muxer:"tern",pane_id:"fixture",session_id:"fixture",agent:"omp",ticket:{backend:"local-markdown",id:"T-1",ref:"tracker/tickets/T-1.md"},ticket_ref:"tracker/tickets/T-1.md",workflow:{root:old,store:"repository",ref:"workflows/T-1"},inputs:[],outputs:[]};
  await mkdir(join(base,"workflows/T-1/events"),{recursive:true}); const original=JSON.stringify(fields); await writeFile(join(base,ref),original);
  const supportedBefore=await linkedWorkflowRoot(fields,{store:"repository",root:base},exec);
  if(!supportedBefore) throw Error("Retained source-root arrangement unsupported before recovery");
  if(kind==="relocated") await run("wt",["--config-set",`worktree-path=${JSON.stringify(next)}`,"step","relocate","feature/T-1"],base);
  else await run("wt",["remove","feature/T-1","--no-delete-branch","--no-hooks","--foreground"],base);
  const permission={authorization:"Approved isolated fixture; inactive ownership",ownership:"inactive" as const,uncommitted:"none" as const};
  const recovered=await recoverSource(fields,base,permission,exec,kind==="recreated"?next:undefined);
  const context=await resolveSharedContext(exec,base); if(!context||context.error) throw Error("Context failed");
  const plan=await planRepair({ticket_ref:fields.ticket_ref,targets:[{ref,...recovered}]},context,exec);
  const unchanged=await readFile(join(base,ref),"utf8")===original;
  if(!plan.blockers.some(x=>x.includes("Target workflow root differs"))||!unchanged) throw Error("SPEC-3 not reproduced");
  results.push({kind,supportedBefore,recovered:recovered.recovery.kind,blockers:plan.blockers,original_unchanged:unchanged,events:await readdir(join(base,"workflows/T-1/events"))});
 } finally { await rm(root,{recursive:true,force:true}); }
}
console.log(JSON.stringify({source_commit:"bef8d0deaf3a8d6a1d7fee27209e964001a708b4",finding:"SPEC-3",results},null,2));
