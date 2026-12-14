import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadTicketWorkflow } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts";
import { validatePhaseEvidence } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts";
import type { SharedAgentContext } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import type { TicketRecord } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/model.ts";
const root = await mkdtemp("/tmp/review-reader-");
const exec = async (command: string, args: string[], cwd?: string) => {
  if (command === "wt") return { code: 0, stdout: "[]" };
  if (command.endsWith("/muxer-subagents/scripts/router.ts")) return { code: 1, stdout: "No fixture run" };
  if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
  const p = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { code, stdout: code ? stdout + stderr : stdout };
};
const git = async (...args: string[]) => { const r = await exec("git", ["-C", root, ...args]); if (r.code) throw Error(r.stdout); return r.stdout.trim(); };
try {
  await git("init", "-q", "-b", "main");
  await git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "Fixture");
  const commit = await git("rev-parse", "HEAD"), tree = await git("rev-parse", "HEAD^{tree}");
  const context: SharedAgentContext = { repositoryRoot: root, origin: "https://github.com/example/reader.git", canonicalOrigin: "github.com/example/reader", slug: "reader", root, sharedRoot: root, candidateSharedRoot: root, alignmentRoot: root, storage: "repository", mode: "repository", layout: {tracker:"tracker",tickets:"tracker/tickets",initiatives:"tracker/initiatives",sources:"sources"}, routes:{alignment:{adapter:"markdown",store:"repository"},tickets:{adapter:"local-markdown",store:"repository"},initiatives:{adapter:"markdown",store:"repository"},workflows:{adapter:"files",store:"repository"},evidence:{adapter:"files",inherits:"workflows"},sources:{adapter:"files",inherits:"alignment"}} };
  const ticket: TicketRecord = {id:"T-1",title:"Fixture",ref:"tracker/tickets/T-1.md",backend:"local-markdown",status:"claimed",blockedBy:[],body:""};
  const fields = {schemaVersion:"worktree-receipt/v4",workflow_id:"T-1",attempt:1,repository:root,worktree:root,workspace_path:root,source_branch:"main",base_branch:"main",source_commit:commit,source_tree:tree,muxer:"tern",agent:"omp",pane_id:"1",session_id:"worker",ticket:{id:"T-1",ref:ticket.ref,backend:ticket.backend},ticket_ref:ticket.ref,workflow:{store:"repository",root,ref:"workflows/T-1"},inputs:[],outputs:[]};
  const start = {...fields,receipt_id:"start",phase:"start",event:"phase-start",status:"started",parent_receipt:null,created_at:"2026-12-14T00:00:00Z"};
  const submit = {...fields,receipt_id:"submit-start",phase:"submit",event:"phase-start",status:"started",parent_receipt:"start",created_at:"2026-12-14T00:00:01Z"};
  const result = {...fields,receipt_id:"submit-result",phase:"submit",event:"phase-result",status:"completed",parent_receipt:"submit-start",created_at:"2026-12-14T00:00:02Z",run_id:"00000000-0000-4000-8000-000000000001",operation_id:"operation",delegation_contract:"worktree-delegated-phase/v1"};
  const dir=join(root,"workflows/T-1/events"); await mkdir(dir,{recursive:true});
  for (const row of [start,submit,result]) await writeFile(join(dir,row.receipt_id+".json"),JSON.stringify(row));
  let rejected = false;
  try { await validatePhaseEvidence(result,[submit,start],{path:join(root,"workflows/T-1"),ref:"workflows/T-1"}); } catch { rejected=true; }
  const workflow = await loadTicketWorkflow(context,ticket,exec);
  const observed={writerEvidenceRejected:rejected,readerHistoryValid:workflow.inspection?.historyValid,readerError:workflow.error ?? null,receiptIds:workflow.receipts.map(r=>r.id)};
  console.log(JSON.stringify(observed));
  if (!rejected || !workflow.inspection?.historyValid) throw Error("Boundary gap not reproduced");
} finally {await rm(root,{recursive:true,force:true});}
