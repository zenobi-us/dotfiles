import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadTicketWorkflow } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts';
import { validatePhaseEvidence } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts';
import { inspectWorkflow } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts';
import { recoveryDecision } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts';
const root = await mkdtemp(join(tmpdir(), 'worktree-standards-'));
function git(args: string[], input?: string) {
  const p = Bun.spawnSync(['git', ...args], { stdin: Buffer.from(input ?? ''), stdout: 'pipe', stderr: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 'Fixture', GIT_COMMITTER_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' } });
  if (p.exitCode) throw new Error(new TextDecoder().decode(p.stderr));
  return new TextDecoder().decode(p.stdout).trim();
}
try {
  git(['init', '-q', '-b', 'main', root]);
  const tree = git(['-C', root, 'mktree'], '');
  const commit = git(['-C', root, 'commit-tree', tree, '-m', 'fixture']);
  git(['-C', root, 'update-ref', 'refs/heads/main', commit]);
  const context: Parameters<typeof loadTicketWorkflow>[0] = {
    repositoryRoot: root, origin: 'https://github.com/example/inspection-fixture.git', canonicalOrigin: 'github.com/example/inspection-fixture', slug: 'inspection-fixture', root, sharedRoot: root, candidateSharedRoot: join(root, 'shared'), alignmentRoot: root, storage: 'repository', mode: 'repository',
    layout: { tracker: 'tracker', tickets: 'tracker/tickets', initiatives: 'tracker/initiatives', sources: 'sources' },
    routes: { alignment: { adapter: 'markdown', store: 'repository' }, tickets: { adapter: 'local-markdown', store: 'repository' }, initiatives: { adapter: 'markdown', store: 'repository' }, workflows: { adapter: 'files', store: 'repository' }, evidence: { adapter: 'files', inherits: 'workflows' }, sources: { adapter: 'files', inherits: 'alignment' } },
  };
  const ticket: Parameters<typeof loadTicketWorkflow>[1] = { id: 'T-1', title: 'Fixture', ref: 'tracker/tickets/T-1.md', backend: 'local-markdown', status: 'open', blockedBy: [], body: '' };
  const common = { schemaVersion: 'worktree-receipt/v4', workflow_id: 'T-1', attempt: 1, repository: root, worktree: root, workspace_path: root, source_branch: 'main', base_branch: 'main', source_commit: commit, source_tree: tree, muxer: 'tmux', agent: 'omp', pane_id: 'pane', session_id: 'parent', ticket: { backend: ticket.backend, id: ticket.id, ref: ticket.ref }, ticket_ref: ticket.ref, workflow: { store: 'repository', root, ref: 'workflows/T-1' }, inputs: [], outputs: [] };
  const start = { ...common, receipt_id: 'start', phase: 'start', event: 'phase-start', status: 'started', parent_receipt: null, created_at: '2026-12-14T00:00:00Z' };
  const submit = { ...common, receipt_id: 'submit-start', phase: 'submit', event: 'phase-start', status: 'started', parent_receipt: 'start', created_at: '2026-12-14T00:00:01Z' };
  const result = { ...common, receipt_id: 'submit-result', phase: 'submit', event: 'phase-result', status: 'completed', parent_receipt: 'submit-start', session_id: 'worker', run_id: 'worker-run', operation_id: 'operation', delegation_contract: 'worktree-delegated-phase/v1', created_at: '2026-12-14T00:00:02Z' };
  const completion = { ...common, receipt_id: 'submit-complete', phase: 'submit', event: 'phase-complete', status: 'completed', parent_receipt: 'submit-result', created_at: '2026-12-14T00:00:03Z' };
  const events = join(root, 'workflows/T-1/events');
  await mkdir(events, { recursive: true });
  for (const row of [start, submit, result, completion]) await writeFile(join(events, row.receipt_id + '.json'), JSON.stringify(row));
  let activeMarker = false;
  const exec: Parameters<typeof loadTicketWorkflow>[2] = async (command: string, args: string[], cwd?: string) => {
    if (command === 'wt') return { code: 0, stdout: JSON.stringify([{ path: root, branch: 'main', marker: activeMarker ? 'working' : '' }]) };
    if (command.endsWith('/muxer-subagents/scripts/router.ts')) return { code: 0, stdout: JSON.stringify({ manifest: { runId: 'worker-run', operationId: 'operation', agent: 'omp' }, signal: { state: 'completed' }, resources: { shutdown: 'confirmed' }, modelChecks: [{ state: { session: 'worker' } }] }) };
    if (command === 'gh') return { code: 0, stdout: '[]' };
    if (args.includes('ls-remote')) return { code: 0, stdout: '' };
    const p = Bun.spawnSync([command, ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
    return { code: p.exitCode, stdout: new TextDecoder().decode(p.exitCode ? p.stderr : p.stdout) };
  };
  const workflow = await loadTicketWorkflow(context, ticket, exec);
  let writerRejected = false;
  try { await validatePhaseEvidence(completion, [result, submit, start], { path: join(root, 'workflows/T-1'), ref: 'workflows/T-1', root, store: 'repository' }); }
  catch (error) { writerRejected = true; console.log('Writer rejects missing shutdown:', String(error)); }
  console.log('Reader accepts missing shutdown:', JSON.stringify({ historyValid: workflow.inspection?.historyValid, error: workflow.error ?? null }));
  if (!writerRejected || workflow.inspection?.historyValid !== true || workflow.error) throw new Error('History gap reproduction failed');
  activeMarker = true;
  const inspected = await inspectWorkflow(context, ticket, workflow, exec);
  const decision = recoveryDecision(ticket, { tickets: [ticket] }, { ...workflow, inspection: inspected });
  console.log('Active worktree marker with old stopped worker:', JSON.stringify({ worktrees: inspected.worktrees, worker: inspected.worker, ownership: inspected.ownership, mode: decision.mode }));
  if (inspected.ownership !== 'inactive' || decision.mode === 'observe') throw new Error('Ownership override reproduction failed');
} finally { await rm(root, { recursive: true, force: true }); }
