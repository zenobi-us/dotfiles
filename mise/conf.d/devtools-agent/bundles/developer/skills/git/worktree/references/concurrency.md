# Concurrent work streams

This contract owns cross-initiative coordination and moving-base integration. Start, review, goal and finish use it. Initiative membership groups intent; it does not reserve the repository.

## Source review and integration

For repository-backed workflow records, select one surviving context checkout with the same verified Git common directory, normally the base checkout. Resolve workflow routes there and pass that repository path and exact store fields in every handoff. Children use that path for `write-result.ts --repository`; their source worktree remains a separate field. Keep receipts, review artifacts, tracker publication and regenerated projections out of the frozen source checkout. Publishing metadata on the base can advance integration inputs, but must not rewrite reviewed source. This selects an existing checkout; it does not authorize storage initialization or migration.

- A source review MUST name the exact clean source commit and tree, review base, changed scope, affected contracts and integration checks.
- Base advancement alone MUST NOT invalidate that source review. A source commit or tree change requires review of the changed source.
- Integration MUST combine that frozen source with the current base. A clean textual merge is necessary, not proof of behavioural compatibility.
- Compare base changes since the review context with affected interfaces, schemas, dependencies, generated outputs and exclusive resources. Record the assessment and validation commands. Separate files can change incompatible contracts.
- When compatibility is uncertain, obtain a targeted integration review. When product-code conflict resolution is required, preserve the original source, create a resolved source candidate and obtain an independent review of the resolution and affected behaviour before integration. The source review MUST NOT silently approve new code.
- When generated projections conflict, regenerate them from the combined authoritative event graph in a separate resolved source candidate. Preserve authored artifacts and every event. Validate the graph and review the changed source; do not choose an arbitrary projection copy.

## Before dispatch

Use [Phase dispatch](dispatch.md) for all five mutating phases. The caller owns coordination and goal reservations. A reservation authorizes no model fallback, approval bypass, or recursive worker dispatch. Finish runs from the surviving context checkout. Its live worker is not a process inside the removable source; the caller verifies its final shutdown after typed delivery.

Inspect active tickets, workspaces and reservations across all initiatives through `scripts/coordination.ts`. Its path is relative to the installed worktree skill directory. Invoke the absolute script from the target repository. Missing planned scope or an unavailable adapter is unknown, not proof of compatibility.

File overlap is a risk, not a blocker by itself. Explicit canonical ticket prerequisites, incompatible contract changes and contested exclusive resources can block the affected operation. Record the reason, owner, evidence and required coordination. Keep resource contention in workflow reservations, not in `blocked_by` unless there is a real implementation prerequisite. Recheck the assessment before review and integration.

## Prepare a candidate

Resolve the installed worktree skill as `WORKTREE_SKILL_ROOT`. Run the following commands by absolute path from the target repository. The helper does not claim tickets, approve reviews or authorize execution; the calling playbook validates those gates first.

```sh
"$WORKTREE_SKILL_ROOT/scripts/integration.ts" prepare --source <reviewed-sha> --base <branch>
```

Capture the returned `worktree-integration/v2` JSON as a versioned snapshot under the resolved workflow's `artifacts/snapshots/`. Record its reference in the current prepared receipt. The result contains the frozen source, current base and expected clean integration tree. A conflicting merge stops preparation before base mutation.

The helper resolves tracker policy before preparation. Its configured method selects merge or squash; absent policy defaults to merge. Merge retains the base and reviewed source as parents. Squash retains only the base parent. An explicit method must match configured policy. Both methods preserve reviewed source. The integration route selects direct application or the pull-request path below.

For squash, the helper retains the exact reviewed source under shared `refs/worktree-reviews/<source-sha>` so local Git garbage collection cannot remove review provenance after source cleanup. Record the returned `reviewed_source_ref`. This local retention is not remote publication evidence; preserve these objects when transferring workflow history to another repository.

Prepare a JSON array of checks such as `[{"argv":["bun","test","path/to/affected.test.ts"]}]`. Include relevant producer/consumer contract checks and a real scenario. Checks execute without a shell in the isolated integration workspace. Supply the commit message in a file; follow the commit skill and include the canonical ticket and review reference.

```sh
"$WORKTREE_SKILL_ROOT/scripts/integration.ts" apply --input <plan.json> --source-workspace <absolute-source-path> --checks <checks.json> --message <message-file> --remote <remote> --remote-ref refs/heads/<branch>
```

For direct policy, the helper creates a commit object and a separate Worktrunk candidate workspace. It validates the candidate before advancing the base through Worktrunk. It does not rewrite the source branch. It retains candidate resources and reports their identities on success or failure; use scoped cleanup after publication and tracker completion. Dependency preparation must leave the candidate's tracked and untracked source clean; use ignored dependency directories.

The helper runs configured pre-merge hooks explicitly in the candidate workspace, with normal hook approvals, before the declared checks. It then requires the original candidate HEAD, tree, branch, repository and clean workspace. It forces fast-forward application and disables automatic hooks for that final operation, so hooks cannot change the candidate between verification and application. The caller must inspect required post-merge hooks and run them explicitly after publication with normal approval and resource ownership; automatic deployments are not part of candidate validation.

## Coordinate publication

`apply` holds an exclusive reservation in the repository's shared Git directory for the target base branch. All local initiatives and linked checkouts use the same reservation. The reservation spans candidate validation, integration and optional publication. Without `--remote`, the caller must arrange publication separately and cannot claim this reservation covered it.

For publication-only recovery, first verify prior candidate-bound validation and the integration mapping. Run `"$WORKTREE_SKILL_ROOT/scripts/integration.ts" publish --input <original-plan.json> --commit <integration-sha> --remote <remote> --remote-ref refs/heads/<branch>`. It takes the same branch reservation, verifies the existing integration and local ancestry, and skips push when remote reachability already proves publication. It does not create another candidate, merge or source workspace.

A reservation blocks competing local integration, not implementation or review. A remote writer can still advance the target. Push is non-force. On rejection, inspect the recorded candidate and actual local/remote state. Synchronise the accepted base, then prepare and validate a new candidate from the same reviewed source. Preserve both attempts. Do not repeat an already verified merge as recovery.

If a reservation remains after interruption, inspect its owner record and process liveness. Obtain scoped takeover approval before clearing an abandoned reservation. Do not remove a live or uncertain reservation.

## Receipts and completion

New records use `worktree-receipt/v4`; retained v1/v2/v3 records keep their original semantics and bytes. Mixed parent chains are allowed. The finish mapping introduced in v2 records integration method, base, reviewed source, expected tree, actual commit and parents, candidate workspace and passing checks bound to that commit/tree. Preserve source-review evidence separately from integration validation.

Use `scripts/write-result.ts --parent-event --repository <absolute-repository> --phase-context <phase-context.json> --input <outcome.json>` for parent lifecycle, checkpoint and finish records. Child results omit `--parent-event` and use their assigned v2 handoff. The writer checks the envelope, store route and source identity, rejects duplicate files, and verifies completed integration mappings. Parent writes do not consume child delivery slots.

Remote publication is proved by integration reachability from the observed remote tip. Later independent commits do not invalidate completion. If the observed remote object is absent locally, the read-only inspector reports verification unavailable. Fetch the named remote branch explicitly, then inspect again. This is not permission to merge again.

Published acceptance and resource cleanup are separate facts. A cleanup refusal preserves source review, integration and publication evidence. Report cleanup pending and recover only that operation; append `FINISHED` only after every required terminal observation is true.

Collect candidate branch/workspace pairs from every prior finish attempt in the parent chain, not just the successful candidate. Preserve failed candidates until scoped cleanup is safe or the operator resolves their disposition. A remaining recorded candidate keeps cleanup pending even when the current integration is already accepted.

## Tracker integration policy and pull requests

Resolve the installed shared-context CLI relative to the installed bundle layout, or set `SHARED_CONTEXT_SKILL_ROOT` explicitly. Invoke its executable `scripts/shared-context/cli.ts resolve alignment --json` from the surviving repository checkout. Read `docs/agents/issue-tracker.md` under that resolved alignment with mq and OKF. Do not read a guessed source-worktree definition. The helper performs this resolution on prepare and rechecks it before apply, publish and hosted mutation.

Tracker frontmatter selects `integration-method: merge|squash` and `integration-via: direct|pull-request`. Setup answers use `integration_method` and `integration_via`; stored policy uses hyphens. Absent fields preserve merge/direct. An explicit `--method` may select squash when no method is configured; it must match a configured method. A stale plan never authorizes direct mutation after policy changes to pull-request. Standalone repositories without a routable origin and without a tracker retain the defaults; an authored tracker with an unroutable origin fails closed.

For pull-request policy, use this command instead of apply or publish:

```sh
"$WORKTREE_SKILL_ROOT/scripts/integration.ts" pull-request --input <plan.json> --source-workspace <absolute-source-path> --checks <checks.json> --message <message-file> --remote origin --source-branch <reviewed-source-branch>
```

The source branch must differ from the base. The helper resolves every effective fetch and push URL before publication. All URLs must identify the same GitHub repository. It pins the selected transport URLs and rechecks the remote configuration after validation. It publishes the exact reviewed source with a non-force push and creates or reuses a PR with the exact repository, source branch, reviewed head and base branch. GitLab and other hosts fail explicitly; policy never falls back to direct integration. No target branch push, local target update, branch deletion, force push or approval bypass occurs.

A stable `integration/pr-<id>` branch and its Worktrunk workspace retain the candidate. Before automatic merge, require strict required status checks, administrator enforcement, and the required status context `worktree/integration` on the target branch. That context must not exist as a status or check run on the reviewed source head: GitHub can otherwise fall back to an old head result when the test merge changes. Missing, unreadable or incompatible protection leaves the PR pending. The helper never changes repository protection.

Fetch the exact GitHub test merge commit and verify its parents `[base_before, reviewed_source_commit]` and expected tree. Run the declared checks on that commit and publish `worktree/integration` there, not on the source head. Recheck the source workspace, tracker policy, remote destinations and PR identities before requesting the configured merge or squash. The protected required check prevents a new base from using an old successful result. Strict protection can also require an updated, independently reviewed source when the base advances; do not rewrite reviewed source to satisfy it silently.

Required approvals and other host checks remain host-controlled. The helper does not bypass protection or wait indefinitely. An open PR returns `status: pending`, `pushed: false`, its PR identity and retained resources, without `merged_commit`. Record the pending boundary and preserve source and candidate resources. Do not complete the ticket or claim FINISHED.

GitHub documents [required head versus test-merge checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks#conflicts-between-head-commit-and-test-merge-commit), [branch protection](https://docs.github.com/en/rest/branches/branch-protection#get-branch-protection) and [commit statuses](https://docs.github.com/en/rest/commits/statuses#create-a-commit-status). The PR merge API has no expected-base precondition; a local reservation alone cannot protect against remote writers.

Invoke the same command with the same plan after host approval or interruption. Discovery reuses the exact-head PR, including a merged PR, and does not merge it again. If the base advanced before integration, prepare a new plan and candidate from the unchanged reviewed source. Preserve all attempts. A mismatched head or base stops reconciliation.

After merge, fetch the target branch. Verify the host commit against the reviewed source, frozen base, expected tree and selected parent shape, then prove remote reachability. Host metadata may change the commit ID. The helper moves only its clean candidate to that actual commit and reruns pre-merge hooks and every declared check there. Synthetic-candidate checks never substitute for actual-commit checks. A post-merge check failure preserves the published state; retry checks against the existing merged PR rather than creating another merge.

The merged response preserves the normal mapping and adds `integration_via: pull-request`, `pull_request_url`, `pull_request_number`, `pull_request_head`, `pull_request_base`, `pull_request_state: merged` and `pull_request_merge_commit`. The last field equals `merged_commit`. Every passing validation entry names that actual commit and tree. PR publication does not require local base ancestry; remote reachability proves publication. Keep source refs and candidate resources until verified publication and ticket completion permit local-only scoped cleanup.
