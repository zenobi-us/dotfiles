---
blocked_by: []
id: skill-contract-manifests-28-continuity-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 28
title: Adopt contracts in continuity review records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

continuity-keeper owns independently consumed continuity review, promise/reveal tracking, and approved-change record boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Trace the actual continuity review outputs, promise/reveal fields, and approval records. Distinguish suggested changes from approved writes.
- [x] Define applicable owner contracts, validation, compatibility, and manifest declarations, referencing existing story/workspace owners.
- [x] Preserve chronology, evidence links, authored narrative, previous verdicts, and the authority required to record approved changes.
- [x] Exercise a real continuity review and an authorised update using fixtures. Verify suggestions alone do not change story records and rejected conversion preserves bytes.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-11` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments



## Worktree review review-0005

- Verdict: FAILURE
- Reviewed commit: `205345133135e22d99656306ef416e3e2a2aad94`
- Reviewed tree: `b291e3dd10b062479ebabc9133097fd3cc86c391`
- Timestamp: 2026-12-03T03:31:45.989Z
- Artifact: [Independent review](../../workflows/skill-contract-manifests-28-continuity-records/artifacts/reviews/review-review-0005.md)


## Worktree review review-0011

- Verdict: SUCCESS
- Reviewed commit: `30d4c1a1aa4832a49b2be63f644119235809ca56`
- Reviewed tree: `fc88803047a909eb2da5b514d06461f89b4fd33d`
- Timestamp: 2026-12-03T04:00:05.134Z
- Artifact: [Independent re-review](../../workflows/skill-contract-manifests-28-continuity-records/artifacts/reviews/review-review-0011.md)


## Worktree finish

- Integration: `c20972a421f7d37ee2b3c9f4d58fd4b20afeabb9` (squash; origin/master)
- Terminal completion: [finish-complete-0020](../../workflows/skill-contract-manifests-28-continuity-records/events/finish-complete-0020.yaml)
