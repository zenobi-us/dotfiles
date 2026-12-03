---
blocked_by: []
id: skill-contract-manifests-29-faction-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 29
title: Adopt contracts in faction records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

faction-designer owns independently consumed faction records and facet-storage boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Identify consumed faction fields, status and agenda relationships, facet-storage conventions, and consumers. Exempt ordinary narrative prose.
- [x] Define applicable authoritative contracts, validators, compatibility rules, and separate produces and accepts declarations.
- [x] Update faction record creation, reading, and authorised changes together. Preserve relationships, resources, agendas, source references, and unrelated fields.
- [x] Exercise actual operations against current and supported historical fixtures. Reject ambiguous, unsupported, or lossy changes without mutation.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-12` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments



## Worktree review review-0005

- Verdict: FAILURE
- Reviewed commit: `aa1735fa895a3ea123ce3b40ea74fda999c7ca35`
- Reviewed tree: `b79b373bf77305a8b88b18e2ffbe101e39536b4a`
- Timestamp: 2026-12-03T04:51:58.150Z
- Artifact: [Independent review](../../workflows/skill-contract-manifests-29-faction-records/artifacts/reviews/review-review-0005.md)

## Worktree review review-0011

- Verdict: SUCCESS
- Reviewed commit: `46adf7a1dee43f76282ba97003b2ca012a0555c1`
- Reviewed tree: `3bac1d2094c51b63f7450424fc21078904c63be4`
- Timestamp: 2026-12-03T05:32:30.008Z
- Artifact: [Independent re-review](../../workflows/skill-contract-manifests-29-faction-records/artifacts/reviews/review-review-0011.md)
- Owned cleanup: pending for tagged Spec broker PID 3429131; integration remains gated on named shutdown approval.

## Worktree finish finish-finished-0022

- Status: FINISHED
- Integration: `ffb1ead756759f4db7af74b7add7b32380e1b50c` (squash, direct; published on origin/master)
- Tracker publication: `19a93c30af7abc14ffe844a618fc985c517808c5`
- Timestamp: 2026-12-03T10:04:58.454Z
- Terminal receipt: [Verified completion](../../workflows/skill-contract-manifests-29-faction-records/events/finish-complete-0023.yaml)
- Cleanup: named source/candidate branches and workspaces removed; all eight owned runs stopped. Earlier broker-pending observation is resolved; no signal was sent.
