---
blocked_by: []
id: skill-contract-manifests-33-cleanup-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 33
title: Adopt contracts in cleanup state and results
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

cleanup-merged owns its persisted checkedAt/repo state and derived CLI result records.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Define the meaning, validation, identity, and historical interpretation of persisted checkedAt/repo state and each independently consumed CLI result.
- [x] Declare produced and accepted formats separately. Reference host-hook and Worktrunk inventory owners without changing their native formats.
- [x] Update state/result producers and readers together. Preserve repository identity, inspection meaning, and the distinction between observation and permission to remove resources.
- [x] Exercise actual read-only cleanup inspection and authorised state update with fixtures. Unsupported input must not trigger cleanup or mutate stored evidence.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-16` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


- **Review:** SUCCESS. Reviewed commit `eb7c2d0964697251d59036b3be8af88f59a9f214`; tree `52cf6b099d5e8b3fc9cb9c9bcf94bdb9221cdb80`. Timestamp: `2026-12-04T01:44:03.536Z`. [Independent review](../../workflows/skill-contract-manifests-33-cleanup-records/artifacts/reviews/review-review-0005.md).

- **Finished:** Integration `5e03c1fdea10713d15694dffc63996eb7bcda34a` and tracker completion are published on `origin/master`. Named source/candidate branches and workspaces removed; all four allocated runs stopped. [Terminal completion](../../workflows/skill-contract-manifests-33-cleanup-records/events/finish-complete-0014.yaml).
