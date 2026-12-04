---
blocked_by: []
id: skill-contract-manifests-36-comfy-director
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 36
title: Adopt contracts in director recovery records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

comfy-director owns its job-name/prompt-id mapping and independently consumed recovery/QC log records.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Identify job-name/prompt-id mapping semantics and the recovery/QC log fields that actual resume and quality-control consumers require. Exempt ordinary production notes.
- [x] Define applicable authoritative contracts, validation, compatibility, and manifests. Preserve external Comfy job and prompt formats.
- [x] Update real mapping production, resume, and QC consumption together while preserving append-only log history and existing job identity.
- [x] Exercise resume and QC operations with isolated fixtures or safe read-only job evidence. Do not generate or purchase media merely to validate declarations; rejected inputs preserve original records.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-20` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments



Review FAILURE for source `6ccba64352ecf09615890becb2e67512eeca79c2`, tree `4cc6a61cc6b16727ae143042d682064d9cfdcf7e` at 2026-12-04T10:20:11.234Z. Finding STD-01. Immutable review: [review-review-0005](../../workflows/skill-contract-manifests-36-comfy-director/artifacts/reviews/review-review-0005.md). Fresh fix and full independent re-review required; no integration authorised.


Fix parent validation FAILED for source `857f87eaec66246924577b7de6e2878bc9b1cf45`, tree `6d2edf062468b1d7915815a047f13546dde78130`. STD-01 remains open at the producer/reader boundary. Evidence: [fix-complete-0009](../../workflows/skill-contract-manifests-36-comfy-director/events/fix-complete-0009.yaml). Child lifecycle reconciled; partial source preserved, no code acceptance or integration.


Review FAILURE for current source `857f87eaec66246924577b7de6e2878bc9b1cf45`, tree `6d2edf062468b1d7915815a047f13546dde78130` at 2026-12-04T10:51:19.073Z. Both axes retain STD-01. Immutable full review: [review-review-0011](../../workflows/skill-contract-manifests-36-comfy-director/artifacts/reviews/review-review-0011.md). Fresh serialized-producer preflight fix required; no integration.


Prospective-byte fix committed as `27fbdcdad2d101404a369e7e1f2534c2e3016297`, tree `62088fe37a31de9b212d07c43aee5a4585a22415`; parent after-proof passed for STD-01, including complete refusal-tree preservation and valid opaque producer/read closure. Receipt [fix-complete-0015](../../workflows/skill-contract-manifests-36-comfy-director/events/fix-complete-0015.yaml). Fresh full independent review required; no integration.


Full review SUCCESS for current source `27fbdcdad2d101404a369e7e1f2534c2e3016297`, tree `62088fe37a31de9b212d07c43aee5a4585a22415` at 2026-12-04T11:17:55.116Z. Both fresh axes have zero findings. Immutable review: [review-review-0017](../../workflows/skill-contract-manifests-36-comfy-director/artifacts/reviews/review-review-0017.md). STD-01 resolved at the exact prospective serialized-byte boundary. Parent owns finish.


Finished: published squash `ee913dbd34eb13366dc194cd5c4b75d540838f1e`; terminal receipt [finish-complete-0026](../../workflows/skill-contract-manifests-36-comfy-director/events/finish-complete-0026.yaml). All six criteria verified. Named source/candidate and twelve allocated runtimes closed; two failed pre-allocation attempts retained separately. All 23 known unrelated/unbound files and staged platform-plugin index preserved. No media/provider operation.
