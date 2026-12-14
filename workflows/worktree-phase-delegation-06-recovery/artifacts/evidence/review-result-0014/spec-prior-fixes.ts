import { strict as assert } from 'node:assert';
import { generateReceipt } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts';
import { inspectWorkflow } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts';
import { recoveryDecision } from '/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts';
const commit = 'a'.repeat(40), tree = 'b'.repeat(40);
const source = { worktree: '/tmp/absent-spec-recovery-source', branch: 'feature/T-1', base_branch: 'main', commit, tree };
const ticket = { backend: 'local-markdown', id: 'T-1', ref: 'tracker/tickets/T-1.md', status: 'claimed', blockedBy: [] };
const workflow = { store: 'repository', root: '/tmp/publication', ref: 'workflows/T-1', path: '/tmp/publication/workflows/T-1' };
const parent = { schemaVersion: 'worktree-receipt/v4', receipt_id: 'finish-start', event: 'phase-start', phase: 'finish', attempt: 1, parent_receipt: 'review-complete', workflow_id: 'T-1', ticket, ticket_ref: ticket.ref, workflow, repository: '/tmp/publication', worktree: source.worktree, workspace_path: source.worktree, source_branch: source.branch, base_branch: 'main', source_commit: commit, source_tree: tree, created_at: new Date().toISOString(), muxer: 'tern', agent: 'omp', pane_id: null, session_id: 'caller', status: 'started', inputs: [], outputs: [] };
const phase = { schemaVersion: 'worktree-phase-context/v2', receipt_schema: 'worktree-receipt/v4', receipt_id: 'finish-result', workflow_id: 'T-1', event: 'phase-result', phase: 'finish', attempt: 1, parent_receipt: 'finish-start', ticket, source, session: { muxer: 'tern', agent: 'omp', pane_id: 'worker-pane', session_id: 'worker', run_id: 'worker-run', operation_id: 'worker-operation' } };
await assert.rejects(generateReceipt(phase, { status: 'blocked', inputs: [], outputs: [] }, '/tmp/publication', workflow, parent, async () => ({code: 0, stdout: commit + '\n' + tree})), /assigned result handoff/);
console.log('PASS prior SPEC-1: unbound delegated removed-source result rejected.');
for (const kind of ['submit', 'finish']) {
 for (const activeWorkspace of [true, false]) {
  const receipt = { id: 'worker-result', ref: 'workflows/T-1/events/result.yaml', workflowId: 'T-1', phase: kind, status: 'completed', sourceCommit: commit, sourceTree: tree, sourceBranch: source.branch, baseBranch: 'main', workspacePath: source.worktree, createdAt: new Date().toISOString(), sessionId: 'worker', outputs: [], body: '', fields: { phase: kind, event: 'phase-result', attempt: 1, run_id: 'worker-run', operation_id: 'worker-operation', agent: 'omp' } };
  const inspection = await inspectWorkflow({ repositoryRoot: '/tmp/publication', canonicalOrigin: 'github.com/test/example' } as Parameters<typeof inspectWorkflow>[0], ticket as Parameters<typeof inspectWorkflow>[1], { ticketId: 'T-1', receipts: [receipt] } as Parameters<typeof inspectWorkflow>[2], async (command, args) => {
   if (command === 'wt') return { code: 0, stdout: JSON.stringify(activeWorkspace ? [{ path: source.worktree, branch: source.branch, marker: 'working', session_id: 'independent-owner' }] : []) };
   if (command.endsWith('/muxer-subagents/scripts/router.ts')) return { code: 0, stdout: JSON.stringify({ manifest: { runId: 'worker-run', operationId: 'worker-operation', agent: 'omp', cwd: '/tmp/surviving-context' }, signal: { state: activeWorkspace ? 'completed' : 'running' }, resources: { shutdown: activeWorkspace ? 'confirmed' : 'pending' }, modelChecks: [{state: {session: 'worker'}}] }) };
   return {code: 1, stdout: ''};
  });
  assert.equal(inspection.ownership, 'active');
  assert.equal(inspection.worker?.state, activeWorkspace ? 'inactive' : 'active');
  assert.equal(recoveryDecision(ticket as Parameters<typeof recoveryDecision>[0], {tickets: [ticket]} as Parameters<typeof recoveryDecision>[1], {ticketId: 'T-1', receipts: [receipt], inspection} as Parameters<typeof recoveryDecision>[2]).mode, 'observe');
  console.log(`PASS ${kind}: ${activeWorkspace ? 'prior SPEC-2 active owner preserved after recorded worker stopped' : 'outside-source active worker detected'}.`);
 }
}
