---
blocked_by: []
id: skill-contract-manifests-30-narrative-workspace
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 30
title: Adopt contracts in narrative workspace metadata
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

narrative-repo-setup owns consumed facet, domain-document, and workflow-document boundaries used in narrative workspaces.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Identify the structural workspace and facet metadata that actual consumers depend on. Distinguish those fields from authored domain and workflow prose.
- [x] Define applicable owner contracts and validators. Reference specialist narrative contracts rather than assigning their ownership to workspace setup.
- [x] Update actual setup and reopen operations without overwriting hand-written domain/workflow documents, changing unrelated content, or silently migrating an existing workspace.
- [x] Exercise new and supported existing fixture workspaces. Confirm unknown versions and unsafe conversions leave the workspace unchanged.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-13` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


## Worktree review review-0005

- Verdict: FAILURE
- Reviewed commit: `37f3d4cfa9967ac4dc144579e7a6379d59256abc`
- Reviewed tree: `4844d77cd0b3c48ed91786e199b4520bcbd63495`
- Timestamp: 2026-12-03T10:55:44.658Z
- Artifact: [Independent review](../../workflows/skill-contract-manifests-30-narrative-workspace/artifacts/reviews/review-review-0005.md)

## Worktree review review-0011

- Verdict: SUCCESS
- Reviewed commit: `89a50ca2e49167a96b302497d1a52da03020a6f0`
- Reviewed tree: `4a4ade7483496860ad51ca6314356ca1b5ba2ceb`
- Timestamp: 2026-12-03T19:44:04.316Z
- Artifact: [Independent re-review](../../workflows/skill-contract-manifests-30-narrative-workspace/artifacts/reviews/review-review-0011.md)

## Worktree finish finish-finished-0021

- Status: FINISHED
- Integration: `9bb81bcc0a36833e9b3c7aa07f037a37bc391899` (squash, direct; published origin/master)
- Tracker publication: `d328e7be534995f3bba24653001b3609c33869e0`
- Timestamp: 2026-12-03T22:28:20.257Z
- Terminal receipt: [Verified completion](../../workflows/skill-contract-manifests-30-narrative-workspace/events/finish-complete-0022.yaml)
- Cleanup: source/candidate branches and workspaces removed; all eight allocated runs stopped. Separately approved shell normally closed after fresh exact identity checks. Unrelated files unchanged.

## Worktree review review-0025

- Verdict: FAILURE
- Reviewed commit: `639e4eac1b89298ce9820627e4aa05b9df0f9ced`
- Reviewed tree: `112f4443e429ebc5f42be131264418684eabab0e`
- Timestamp: 2026-12-04T16:23:08.968Z
- Artifact: [Independent regression review](../../workflows/skill-contract-manifests-30-narrative-workspace/artifacts/reviews/review-review-0025.md)

## Worktree review review-0031

- Verdict: SUCCESS
- Reviewed commit: `a58cd2513380d38b261f3503adbfb927d215cbac`
- Reviewed tree: `c7bf0db8c9f3250dcd09dc575ca6ac563b209526`
- Timestamp: 2026-12-04T16:49:42.035Z
- Artifact: [Independent renewed acceptance](../../workflows/skill-contract-manifests-30-narrative-workspace/artifacts/reviews/review-review-0031.md)

## Worktree finish finish-complete-0040

- Repair integration: `0c89f58b57e5b42220d68f9e6493f8dae957bb0a` (squash; origin/master).
- Terminal record: [Verified renewed finish](../../workflows/skill-contract-manifests-30-narrative-workspace/events/finish-complete-0040.yaml).
- Prior finished history remains retained; no earlier integration was repeated.
