---
blocked_by: []
id: skill-contract-manifests-23-domain-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 23
title: Adopt contracts in domain records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

domain-modeling owns the consumed context and architecture-decision record boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Inventory the context and ADR formats and identify which structure consumers rely on. Keep ordinary explanatory prose outside independent versioning.
- [x] Define the applicable owner contracts, validators, compatibility rules, and manifest declarations. Reference external and shared owners rather than copying definitions.
- [x] Update record creation, reading, and authorised mutation together. Preserve domain terms, authored decisions, comments, and existing links.
- [x] Exercise actual context and ADR operations on current and supported historical fixtures. Reject unsupported or unsafe changes without rewriting artifacts.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-6` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments



### Review 2026-11-30T21:46:18.044Z

Verdict: **FAILURE**. Reviewed commit: `0ccc07bb34f5acbddf701f287a26f171324bd014`; tree: `7366e7b2f8192f52557ee88750d429955a4f69b2`.

[Immutable review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0005.md).


### Review 2026-12-01T02:50:57.023Z

Verdict: **FAILURE**. Reviewed commit: `3c8dd6be14e0b1d0a99ec197cea0fc699a739b40`; tree: `4308990e17ca1b72d9b5d8f0152a262a82216174`.

[Immutable review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0011.md).


### Review 2026-12-01T07:26:50.343Z

Verdict: **FAILURE**. Reviewed commit: `7cc4b89ff041029dc6d702ad2d17676bf17421b7`; tree: `75f9cb82c96aee1e835009daa6fb3d2eb01c16a7`.

[Immutable review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0017.md).

### Review 2026-12-01T10:05:00.358Z

Verdict: **SUCCESS**. Reviewed commit: `7c4f743aac5bbc31fe48cd4f75de7df4d7bc2efa`; tree: `19c8cd670452a7bd6387a092a620b18d12fc5ac6`.

[Immutable review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0023.md).

### Review 2026-12-01T11:33:33.906Z

Verdict: **SUCCESS**. Reviewed commit: `0a8701e27e4126adc406a8432aa477bd6a44ce8e`; tree: `93ba8312db2591ddd21c76d014b8a1123eff6b54`.

[Immutable review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0029.md).

### Review 2026-12-01T12:19:54.119Z

Verdict: **SUCCESS**. Reviewed commit: `bc55cb3b76295e450cc0959042882d04b531c7e5`; tree: `fd29cd59a5e3f851032b51f707f6785bc6cff2e0`.

[Immutable review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0034.md).

### Completion 2026-12-01T12:31:45.148Z

Integrated reviewed source `bc55cb3b76295e450cc0959042882d04b531c7e5` by squash commit `d4ab6fdce5aad700747e30fa4b5788aef145e02a`. All candidate-bound integration checks passed. Published to `origin refs/heads/master`; integration reachability verified from `d4ab6fdce5aad700747e30fa4b5788aef145e02a`.

[Source review](../../workflows/skill-contract-manifests-23-domain-records/artifacts/reviews/review-review-0034.md) · [Publication checkpoint](../../workflows/skill-contract-manifests-23-domain-records/events/finish-pushed-0039.yaml).
