# Review review-0005

## Verdict

FAILURE

## Scope

Ticket: `skill-contract-manifests-24-learning-records`. Backend: `local-markdown`. Canonical ref: `tracker/tickets/skill-contract-manifests-24-learning-records.md`.
Initiative: `tracker/initiatives/skill-contract-manifests/index.md`.
Source branch: `feature/skill-contract-manifests-24-learning-records`. Base branch: `master`.
Frozen source commit: `4f5f8715a45208905dd069bb92f5576acecd6b89`.
Frozen source tree: `9e1e5de276a44ff6c988dfa3c1072cc162ef8071`.
Review base commit: `01f0d60a65a7931985244dde94ef14c614fa781d`.
Timestamp: `2026-12-02T00:11:31.150638+00:00`.

Review command: `git diff 01f0d60a65a7931985244dde94ef14c614fa781d...4f5f8715a45208905dd069bb92f5576acecd6b89`.
The source contains 15 changed files. Scope covers `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach`, its bundle `plugin.json`, and the marketplace matt-pocock version entry.
The implementation commits are `4b7a7a21e600265ec14a027158aa0e8a2cbf194d` and `4f5f8715a45208905dd069bb92f5576acecd6b89`.

Publication checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`. Source checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`.
Repository routes use the publication checkout for alignment, tickets, initiatives, workflows, evidence and sources.

## Standards

### STD-01 — Medium — Hard documented-standard violation

File: `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts`, line 83. The learning-record matcher at line 82 has the same suffix-only restriction.

`return basename(path) === `${kind.toUpperCase()}.md`;` accepts nested records outside the declared workspace record paths.

Rule: `teach/contracts/records.json:31` states, “Only owned workspace record paths are selected; detection alone does not authorize files.” Its path definitions specify root `MISSION.md`, `RESOURCES.md`, `GLOSSARY.md`, and `learning-records/NNNN-slug.md`.

The actual CLI upgraded `other-project/MISSION.md` inside the selected workspace. It exited zero, reported `changed=true`, and inserted `schemaVersion: teach-mission/v2`. Resume excludes this nested mission. Read and mutation selection therefore disagree. This blocks completion because conversion can rewrite an unrelated nested workspace record.

Required change: validate workspace-relative paths against the exact declared locations before calling shared mutation or conversion operations. Preserve nested, unrelated records unchanged.

Validation command: `"$TEACH_SKILL_ROOT/scripts/workspace.ts" upgrade --workspace "$FIXTURE" --artifacts "$FIXTURE/selected.json"`. Set the selection to `["other-project/MISSION.md"]`. Require rejection and unchanged bytes. Repeat for nested resources, glossary and learning-record paths.

NO ADR: this enforces the existing ownership definition. It introduces no architecture decision.

No additional baseline smell findings. Smells remain judgement calls, not hard violations.

Standards blocker count: 1. Worst issue: STD-01, conversion accepts records outside declared workspace ownership paths.

## Spec

### SPEC-01 — High — Historical acceptance regression

File: `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts`, line 121.

Spec: “Update real workspace operations together while preserving learning history, learner choices, authored explanations, and unrelated fields.”

The prechange `LEARNING-RECORD-FORMAT.md` permits `# {Short title of what was learned or established}` followed by an explanatory paragraph. It reserves no title prefixes or suffixes.

The new detector excludes every learning-record title ending in ` Resources` or ` Glossary`, or beginning with `Mission:`. These exclusions apply even when the document does not match another record shape.

The actual `resume` command reads the valid mission, then rejects `learning-records/0001-managing-resources.md`. Its title is `# Managing Resources`. Its paragraph explains closing file handles. It has neither resource sections nor another matching shape. The command exits 1 with “Unsupported, malformed, or ambiguous teach record.” This blocks completion because valid learning history prevents workspace resume.

Required change: accept historically permitted learning-record titles. Refuse genuine structural ambiguity rather than reserving words in authored titles. Update the authoritative definition accordingly.

Validation command: `"$TEACH_SKILL_ROOT/scripts/workspace.ts" resume --workspace /tmp/teach-spec-axis-056a`. Require exit 0, display the learning record and preserve its bytes. Recreate the described fixture if the temporary directory is unavailable.

NO ADR: this restores documented historical acceptance. It introduces no architecture decision.

Spec blocker count: 1. Worst issue: valid historical learning records prevent workspace resume.

## Validation

Both required integration checks passed on the frozen source:

```sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts
/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach
```

The regression command passed two tests. Public manifest validation resolved every declaration. These checks do not disprove the two independently exercised findings.

Actual owning CLI checks passed mission creation from unversioned input, read-only resume and a confirmed targeted revision. The persisted revision retained unknown learner-choice and explanation metadata. Resume preserved the file digest. An unconfirmed mission append exited 1 and preserved its digest.

The coordinator independently repeated both axis findings. The nested historical mission conversion exited 0 and changed its digest. Historical learning-record resume exited 1 and preserved its digest. Full command logs and digest observations reside under `artifacts/evidence/review-0005/`. Each receipt validation entry binds its argv, cwd, exit code, source commit and source tree. A nonzero expected refusal or finding probe is not a failed review execution.

The existing 78-case implementation matrix was not rerun. No fixes, commits, tracker edits or projection edits were made.

## Contracts and coordination

Affected contracts: `teach-mission/v1`, `teach-mission/v2`, `teach-resources/v1`, `teach-resources/v2`, `teach-glossary/v1`, `teach-glossary/v2`, `teach-learning-record/v1`, `teach-learning-record/v2`, `skill-contract-manifest/v1`, the shared `safeUpgrade`/`bulkUpgrade` owner adapter, and matt-pocock plugin/marketplace version coherence.

The read-only inspector reported valid receipt history and exact clean frozen source. Its generic retry/unknown-owner classification does not identify this live authorized child. `review-start-0004` authorizes this run; its parent owner is `herdr-app:t33d`. This review continues that dispatch, not a takeover or duplicate phase.

Coordination has no competing reservation for this ticket. Inventory remains incomplete because stale linked ticket copies and malformed historical Pi goals are retained. The canonical ticket and source agree. Campaign work owns `ttrpg-gm` and does not share teach source. The marketplace overlap with recovery work concerns a different bundle entry. Preserve those entries during integration. This read-only review reserves no integration or exclusive resource.

Base-only advancement consists of tracker/workflow metadata. It is not a source deletion or a reason to change this branch to match master. The three-dot diff isolates the source changes. Later integration must combine the frozen source with the then-current base and rerun the recorded integration checks.

The context map, engineering context, domain guidance and ADR index were read. The only indexed ADR concerns Pi Ink and does not govern these findings. Cyberpunk/Cyberwise remains retired.

## Independent sessions and shutdown

Standards ran in fresh muxer session `cdf8496f-5e60-4a14-8602-f2a86e439cc5`. Spec ran in fresh muxer session `056a1e46-4dd3-4353-bc58-740f54c1fa5f`. Both ran concurrently and returned prose, not phase receipts. Their unused formal result slots contain no invented worktree result.

Both child terminals were stopped and removed after completed signals and report collection. Both resource observations report confirmed shutdown. No service was started. The user's selected `serverfiles` space and tab `1` remained selected. The review coordinator remains open for parent validation and closure.

## Axis totals

Standards: 1 blocking finding, worst STD-01 (Medium). Spec: 1 blocking finding, worst SPEC-01 (High). The axes remain separate.
