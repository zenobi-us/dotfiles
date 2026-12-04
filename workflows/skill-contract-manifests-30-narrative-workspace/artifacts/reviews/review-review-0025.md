# Independent review review-0025

## Verdict

FAILURE. Standards has one blocking regression-launch defect. Spec has no blocking findings. The documented public executable works.

## Frozen scope

Ticket: tracker/tickets/skill-contract-manifests-30-narrative-workspace.md. Backend: local-markdown. Initiative: tracker/initiatives/skill-contract-manifests/index.md.

Source: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/resolution-skill-contract-manifests-30-narrative-workspace-final-launch. Branch: resolution/skill-contract-manifests-30-narrative-workspace-final-launch. Base branch: master.

Reviewed commit: 639e4eac1b89298ce9820627e4aa05b9df0f9ced. Reviewed tree: 112f4443e429ebc5f42be131264418684eabab0e. review_base_commit: a6f7bb1d2ba05a5dc8cbb8626bd4eb4ec9f785d0.

The frozen tree equals the published review-base tree. That empty diff did not narrow this review. Review covered the full original implementation and all repairs. Original owner commits: 37f3d4cf, 1e338a28, d555cd3a, and 89a50ca2. The candidate retains original-source ancestry. Its only conflict resolutions select writing version 0.1.16 in both metadata files.

Changed scope: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup; mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json; mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json.

Affected contracts: narrative-facet/v1; character-record/v1; character-record/v2; faction-record/v1; faction-record/v2; skill-contract-manifest/v1.

## Evidence and ownership

Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Both checkouts resolve to the same Git common directory. Evidence resolved independently to repository store, workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025.

Read canonical ticket, initiative, context, domain guidance and ADR index. No listed ADR applies to this owner. Read the source-candidate approval, candidate proof, checkpoints 0195/0207, coordination record and retained draft. Draft and coordination checksums match the handoff. The retained draft describes earlier implementation history, not this freeze or verdict.

Verified owner-request-13 against the assessment bound to 32f03b1de98d9a5de018ab21106e22fbc6395c65. Read original setup and specialist/continuity consumers from that commit. Common facet fields are structural. Domain/workflow anchors remain authored prose. Specialist kind-based records retain specialist definitions and ownership.

## Standards

One blocking verification defect: scripts/router.test.ts:22 and :118 bypass the executable router shebang. The caller reports dependency resolution failure with empty node_modules. Use the absolute executable entrypoint in both test launch sites. This violates the owning guidance to exercise actual commands. It does not establish a product-runtime failure.

Public absolute-entrypoint smoke passed fresh setup, separate-root setup/reopen, repeated setup, current and historical readers, and custom anchor preservation. Unknown versions, conflicting identities, malformed metadata, mismatched IDs, incomplete legacy records, traversal, role collisions, and symlinks refused without changing complete snapshots. Existing anchors, instructions, prose, opaque bytes and numeric lexemes remained unchanged. All fixtures were removed.

Public manifest validation and resolution of every declared input passed. Production and acceptance remain separate. Specialist definitions retain their owners. Pinned original consumer evidence supports structural facet metadata; authored anchors remain prose. Both writing metadata versions are 0.1.16.

No additional documented-standard breach or blocking heuristic smell found. Source commit/tree and clean status matched at entry and exit. node_modules remained present and empty. The lead must run the corrected permanent regression launch; this review did not run that suite.

### Standards-1 — P2 — NO ADR

File: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts:22. The second launch site has the same defect at line 118.

Rule: owning guidance, “Owning commands” and “Report and verify”; ticket Verification requires actual owning commands. The regression helper invokes mise exec -- bun router.ts. That invocation skips the executable's --install=fallback shebang. With the required existing empty node_modules directory, the permanent suite failed: two tests passed, five failed, 82 assertions. Positive scenarios stop at child exit-code assertions. Negative scenarios can appear to pass without reaching the intended validation boundary.

This blocks completion because the required permanent regression check does not exercise the intended public boundary. It is not evidence that public setup/reopen fails. Lead smoke and both independent axes successfully used the documented executable.

Required change: launch the absolute executable router directly at both test sites. Update owning verification guidance as needed. Keep the empty node_modules directory unchanged. Do not repair a different writing owner or central helper.

Validation: mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts. Keep the prescribed dependency-tree condition. Require successful behavior and preservation assertions, not merely dependency startup. Retain the actual public setup/reopen smoke.

## Spec

No blocking Spec findings. All six acceptance criteria were checked against the full owner implementation and original consumer evidence, not the empty publication-base diff. Twenty-two isolated public command invocations covered fresh setup, separate roots, current and genuine historical readers, byte-preserving reopen/setup, ordinary prose exemptions, shared/custom layouts, manifest resolution and unchanged refusals. All fixtures were removed. Source identity and clean status were unchanged. The caller-reported permanent test-helper launch defect remains separate from the working public executable and must not be treated as a passing regression suite.

## Acceptance coverage

| Criterion | Evidence | Result |
| --- | --- | --- |
| Structural metadata versus authored prose | Bound original producers/consumers; full current owner schema, guide and templates | Covered |
| Applicable owner validators and specialist references | Shared manifest loader; one common schema; four authoritative specialist references | Covered |
| Setup/reopen preservation and no silent migration | Separate-root setup, reopen, repeated setup; complete byte/directory snapshots | Covered |
| Current, historical and rejected fixtures | Common explicit/unversioned; character/faction v1/v2; unsafe and unknown refusals | Public behavior covered; permanent regression launch fails |
| Independent production/acceptance and public resolution | produces=[]; five accepts; upgrades=[]; public validate and each resolve | Covered |
| Guidance, examples and prose/assets exemptions | Complete guide, three templates, layout example; ordinary YAML prose and binary asset smoke | Covered |

Spec checked genuine historical character metadata without era. Both axes checked shared/custom layouts. Lead checked unknown version, null/conflicting identity, duplicate-key/incomplete metadata, unsupported upgrade and destination-role refusal. Refused operations preserved complete snapshots. Setup preserved all pre-existing authored bytes. Reopen and repeated setup preserved complete snapshots. Temporary fixtures were removed.

## Required integration checks

| Exact supplied command | Exit | Observation |
| --- | --- | --- |
| mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts | 1 | 2 pass, 5 fail; regression launch defect |
| mise exec -- bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-start-0024/integration-smoke.mjs | 0 | Actual setup/reopen preserved authored context/domain bytes |
| mise exec -- bun mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup | 1 | Bare-Bun check cannot resolve @crustjs/core@^0.0.19 |

The third check also bypasses its documented executable shebang. Direct public skill-contracts validate and all five resolve commands succeeded. This is a verification-invocation limit, not a new central-helper or owner-definition defect. No source or configuration change hid either failed check.

Full argv, cwd, exit, stdout/stderr and fixture snapshots reside in immutable JSON evidence. integration-checks.json retains exact supplied failures. public-contract-resolution.json retains public validator success. public-scenarios.json retains lead public scenarios and complete snapshots. source-bound-consumers.json retains original consumer evidence. Source identity, axis transport and closure evidence remain separate.

## Independent sessions and cleanup

Standards run: 546ac34a-b336-4458-a167-c5fbd6ef42d5. Spec run: 157a786e-5ec3-4fef-8c20-a52f0c2d6abb. Both used new non-focusing tabs in the existing source workspace. Both delivered assigned code-review-axis/v1 results after native completion. Identity/hash checks passed before acknowledgement. Both owned tabs were normally closed; resource reports confirm shutdown. No failed launch occurred.

The review source was clean at entry and exit. Commit and tree remained exact. node_modules remained present and empty. No source, tests, configuration, generated outputs, tracker or projections changed. No formatter, build, tsc or LSP check ran. No service or LSP broker was started.

The current reviewer and its eval worker remain live for the parent's normal scoped closure. Their PID, boot ID, start ticks and run identity appear in owned-resources-handoff.json and retained-process-identities.json. Review acceptance and process cleanup are separate. No raw process signal, foreign-resource shutdown or user app/core action occurred.

Read-only workflow inspection reported valid history but retained completed-ticket recovery/unknown-ownership state. The explicit current phase-start and source approval supplied this delegated review authority. This child made no recovery, tracker or integration mutation. The parent owns phase completion and the next recovery decision.

Standards: 1 finding, worst P2. Spec: 0 findings. Timestamp: 2026-12-04T16:21:04.277Z.
