---
blocked_by: []
id: skill-contract-manifests-32-world-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 32
title: Adopt contracts in world records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

world-builder owns independently consumed world/facet-package records and storage boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Identify the consumed world and facet-package fields, storage conventions, and consumer expectations. Exempt ordinary lore prose.
- [x] Define applicable owner contracts, validators, compatibility, and separate production and acceptance declarations. Reference existing shared workspace owners.
- [x] Update real world/facet creation, reading, and authorised changes together. Preserve institutions, conflicts, relationships, source references, and authored lore.
- [x] Exercise actual operations with current and supported historical fixture records. Reject unsupported or lossy conversions without mutation.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-15` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


- **Review:** SUCCESS. Reviewed commit `49ac8283dcd273f2e52e2cb72b3f8cf7179840ee`; tree `f600be930e082f3e3c37f29794ab7585d4fe71cf`. Timestamp: `2026-12-04T00:01:44.962Z`. [Independent review](../../workflows/skill-contract-manifests-32-world-records/artifacts/reviews/review-review-0005.md).

- **Finished:** Integration `7d74e5d563613099a0ac0cb7dc7c1e4548500db8` and tracker completion are published on `origin/master`. Named source/candidate branches and workspaces removed; all four allocated runs stopped. [Terminal completion](../../workflows/skill-contract-manifests-32-world-records/events/finish-complete-0014.yaml).
