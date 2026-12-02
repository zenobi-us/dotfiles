---
blocked_by: []
id: skill-contract-manifests-24-learning-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 24
title: Adopt contracts in learning workspace records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

teach owns machine-consumed mission, resource, glossary, and learning-record boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [ ] Inventory mission, resource, glossary, and learning-record formats and their actual readers and writers. Define only independently consumed structured boundaries.
- [ ] Publish authoritative definitions, validation and compatibility rules, separate produces and accepts declarations, and any supported lossless upgrade procedures.
- [ ] Update real workspace operations together while preserving learning history, learner choices, authored explanations, and unrelated fields.
- [ ] Exercise creation, resume, and authorised update operations with current and supported historical fixtures. Preserve source bytes on refused conversions.
- [ ] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [ ] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-7` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


- Review FAILURE — reviewed commit `4f5f8715a45208905dd069bb92f5576acecd6b89`, tree `9e1e5de276a44ff6c988dfa3c1072cc162ef8071`, timestamp `2026-12-02T00:12:08.673Z`. [Immutable review](../../workflows/skill-contract-manifests-24-learning-records/artifacts/reviews/review-review-0005.md).

- Review FAILURE — reviewed commit `18abf6d247f6919195120af440d0bc5c8c5a9606`, tree `d6e4274996be5aa1b1c26e1e318b7e259a5140e7`, timestamp `2026-12-02T01:08:33.823Z`. [Immutable review](../../workflows/skill-contract-manifests-24-learning-records/artifacts/reviews/review-review-0011.md).

- Review FAILURE — reviewed commit `e589d890c6a108e04a15a6c076a375826bf3afd6`, tree `64dbf00b35d5d93d0a9c8beda561ddf203f8246e`, timestamp `2026-12-02T09:23:17.706Z`. [Immutable review](../../workflows/skill-contract-manifests-24-learning-records/artifacts/reviews/review-review-0017.md).

- Review SUCCESS — reviewed commit `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9`, tree `c5d7a65fdb97293c97621a9f3e9451f2a60ca6b1`, timestamp `2026-12-02T11:19:38.849Z`. [Immutable review](../../workflows/skill-contract-manifests-24-learning-records/artifacts/reviews/review-review-0023.md).
