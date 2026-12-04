# Narrative workspace executable regression repair

## Source and finding

Ticket: skill-contract-manifests-30-narrative-workspace. Consumed review: review-0025.
Resolved: Standards-1. Unresolved findings: none. Fresh independent review remains required.

Starting commit: 639e4eac1b89298ce9820627e4aa05b9df0f9ced.
Starting tree: 112f4443e429ebc5f42be131264418684eabab0e.
Committed source: a58cd2513380d38b261f3503adbfb927d215cbac.
Committed tree: c7bf0db8c9f3250dcd09dc575ca6ac563b209526.
Branch: resolution/skill-contract-manifests-30-narrative-workspace-final-launch. Base: master.

Both regression launch sites now invoke the existing absolute executable router directly.
The router remains mode 0755 and keeps its fallback shebang. All 107 behavioral assertions remain.
Owner Report and verify guidance explains this runtime policy. The normal hook changed writing 0.1.16 to 0.1.17 only.
Agent-core 0.1.49, platform 0.1.4, and non-version plugin fields remain unchanged.

## Full original acceptance coverage

| Criterion | Coverage and check |
| --- | --- |
| Structural metadata versus prose | Common facet fields remain structural. Authored domain/workflow anchors, ordinary prose and binary assets remain exempt. Public byte snapshots pass. |
| Owner contracts and validators | Common narrative-facet/v1 remains owned here. Character and faction v1/v2 definitions remain with specialists. Public validation and five resolutions pass. |
| Actual setup and reopen | Executable commands use separate repository/alignment roots. Reopen and repeated setup preserve every authored anchor, facet, prose and binary byte. |
| New, current, historical and refused inputs | Fresh setup passes. All five accepted families pass. Unknown/conflicting/null identities, duplicate metadata, mismatched ID/type, incomplete facets, traversal and unsupported upgrade refuse unchanged. |
| Produced versus accepted declarations | Produces remains empty, accepts remains five, upgrades remains empty. No definitions or declarations changed. |
| Owning guidance and examples | Existing guidance now names the documented executable runtime policy. Existing layout example and templates remain unchanged. |

## Actual checks

The full owner suite passed: 7 cases, 0 failures, 107 assertions.
Command: mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts.
The reported before run remains ground truth: 2 pass, 5 fail, 82 assertions. It was not rerun.
Public executable validation and all five explicit resolutions passed. No bare-Bun validator source repair was needed.
Twenty actual public workspace commands passed their expected success/refusal and full snapshot checks.
The ignored source node_modules directory stayed present and empty. Isolated fixtures were removed.
Evidence: artifacts/evidence/fix-0028/regression.json, public-contracts.json, public-scenarios.json, source.json and resources.json.

## History and limits

Retained history includes implementation-0002, review-0005, fix-0008, review-0011, finish-complete-0022 and source-candidate-approved-0023.
The candidate approval freezes the published original implementation and repairs. Review-0025 found only the regression-launch defect.
This repair changes no validation, supported input, setup/reopen logic, schema, manifest, template or layout.
No invented setting facts or production data were added. No formatter, build, lint or type check was run.
No push or integration was performed. Source is clean. No open product questions remain.

## Ownership and shutdown

Parent owns tracker, manifest, current projections, integration, publication, acknowledgement and fresh review.
The owned omp.lsp.mux service exited through its scoped normal stop command.
Broker PID 2866648 remains pending natural session shutdown; its parent is fixer PID 2865082.
The parent owns closure of fresh pane t3xm. No raw process signal was sent. Unrelated processes remain untouched.
