---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: fix-complete-0009
source_commit: 964fd6f25026b5f2ab55fca4a726d2ef1566157a
source_tree: 3c645656fbd39bf7e5a7b18751e5886ffac1142e
---
# Campaign persistence fix

## Ticket and problem
Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md. Specification: tracker/initiatives/skill-contract-manifests/index.md. The failed review identified public title leakage, an unavailable shared runtime in extracted archives, and false identity detection in ordinary prose.

## Implementation summary
- S-001 (P1, Standards) and P-001 (P1, Spec), NO ADR: select the same unique visible campaign title validated by the owner. Preserve unknown headers privately, full GM output and exact save bytes.
- P-003 (P2, Spec), NO ADR: detect machine fields at line starts or HTML comment openers. Keep ordinary narrative opaque, including authorized update text. Unknown, mixed, misplaced and malformed declarations still reject without byte changes.
- P-002 (P2, Spec), NO ADR: resolve the single authoritative installed skill-contracts runtime through absolute SKILL_CONTRACTS_ROOT. Retain repository-layout lookup when absent. Type-only imports do not load external modules in archives. Missing dependencies fail explicitly before campaign access. Correct only the package/verify source-directory check.
- Update owner definitions, examples, installation guidance, identity guidance and CHANGELOG. Shared validators and other owners remain unchanged.

## Changed files
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md

## Source commits
- 6ec5219d: S-001/P-001 title fix and regressions.
- 56e5d423: P-003 identity boundary, definitions, examples and regressions.
- 4456c369: P-003 owner guidance.
- 964fd6f2: P-002 runtime lookup, narrow package prerequisite, regressions and installation guidance.
All commits use HK_SKIP_STEPS=bundle-versions. Final source is clean and committed at 964fd6f25026b5f2ab55fca4a726d2ef1566157a, tree 3c645656fbd39bf7e5a7b18751e5886ffac1142e.

## Validation results
- Full campaign command suite: 5 pass, 0 fail, 410 assertions.
- Public manifest validation and v1/v2 definition resolution passed. Production remains v2 only; acceptance remains v1/v2.
- Final smoke: 64 real command executions. V1/v2 legacy/current reads, exact private reloads, public title privacy, ordinary schema prose, authorized updates, stale rejection and unknown/mixed/malformed identity rejection passed. Rejected bytes remain exact. Existing suite also covers safety settings, private-state mutation and immutable histories.
- Actual package CLI verify/package, extraction outside the repository, help, create/read/update and private/public separation passed with the installed authoritative runtime. Unset runtime in extracted installs rejects updates and preserves exact bytes. No hand-built tar substitutes for package creation.
- Direct campaign executable help passed.
- LSP references could not initialize because the workspace has no valid TypeScript installation. No static typecheck is claimed.
- Inline self-review checked standards and specification boundaries. This is not independent review authority.
- [Full command evidence](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/artifacts/evidence/fix-0008/validation.json). Every final check and smoke command is bound to the final source commit/tree in that immutable evidence.

## Resolved findings and remaining findings
Fixer claims S-001, P-001, P-002 and P-003 resolved. These claims are unreviewed. No unresolved implementation findings or open questions remain. Historical FAILURE remains valid for the old source; current latest_review_verdict is null. A new independent review is required before any merge.

## Review and merge status
State: FIXED. No formal review phase was launched. No merge, push, ticket completion or claim transfer occurred. The ticket remains claimed. No services were started. Temporary campaigns and archives were removed; the parent retains terminal closure and shutdown verification.

## Canonical references
- [Implementation receipt](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/events/implementation-0002.yaml) and [immutable implementation draft](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/artifacts/snapshots/pr-draft-implementation-0002.md).
- [Review receipt](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/events/review-0005.yaml), [original FAILURE artifact](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0005.md) and [review completion](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/events/review-complete-0006.yaml).
- [Fix start](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/events/fix-start-0007.yaml) and [fix result](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-21-campaign-persistence/events/fix-0008.yaml).
- Current snapshot: artifacts/snapshots/pr-draft-fix-0008.md. Projections: projections/pr-draft.md, projections/implementation-log.md, projections/latest-status.yaml. Manifest: manifest.yaml.

## Original review history (retained; old source only)


- **Review review-0005:** FAILURE at `0e94094fd2a33de6396b4954f08f3f1ef0a550cc` on `2026-11-30T08:53:48.476Z`. [Artifact](../artifacts/reviews/review-review-0005.md) · [Result](../events/review-0005.yaml) · [Completion](../events/review-complete-0006.yaml).
- **Open finding IDs:** S-001 (Standards); P-001, P-002, P-003 (Spec). No findings resolved. The artifact contains the full findings.
- **Validation:** Existing command regressions pass: 2 tests, 208 assertions. Independent runtime boundary probes establish the blocking defects.
- **Source and integration:** Source remains clean and unchanged. Reviewer and auxiliary sessions are closed; owned-process shutdown is confirmed. No merge, push or ticket completion.

## Parent completion

Parent validated [fix-0008](../events/fix-0008.yaml) against exact source `964fd6f25026b5f2ab55fca4a726d2ef1566157a` and recorded [fix-complete-0009](../events/fix-complete-0009.yaml). The [parent smoke evidence](../artifacts/evidence/parent-fix-smoke-0009.json) records 19 actual commands, including real archive creation and extracted save/reload/update.

The typed delivery was acknowledged. Fixer terminal removal and owned-process shutdown are confirmed, completing the pending closure responsibility noted above. The source worktree remains available. All four finding IDs have fix evidence; independent review of the new source remains required. No merge, push or ticket completion occurred.
