---
blocked_by: []
id: skill-contract-manifests-21-campaign-persistence
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 21
title: Adopt contracts in campaign persistence
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

ttrpg-gm owns the structured campaign record and its readers.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [ ] Identify the independently consumed campaign structure, hidden-state and comment delimiters, reader expectations, and authoritative owner definition.
- [ ] Update actual campaign creation, reading, and authorised update operations with compatible declarations and historical readers.
- [ ] Preserve authored narrative, hidden information, safety settings, and unrelated fields during supported updates. Reject uncertain or lossy conversions.
- [ ] Exercise campaign save and reload through the real owning commands. Verify hidden state is not leaked and rejected operations preserve bytes.
- [ ] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [ ] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-4` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


- **Review FAILURE:** commit `0e94094fd2a33de6396b4954f08f3f1ef0a550cc`, tree `34373908b916dce2e2ca700cdd35254a89a4e9fe`, reviewed `2026-11-30T08:53:48.476Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0005.md).


- **Review FAILURE:** commit `964fd6f25026b5f2ab55fca4a726d2ef1566157a`, tree `3c645656fbd39bf7e5a7b18751e5886ffac1142e`, reviewed `2026-11-30T21:47:36.688Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0011.md).


- **Review FAILURE:** commit `a0d1887d776ebf1550754913a1de6507c1db1d07`, tree `098c6f500f5ea432ace3b0ad01d5dfed0176f467`, reviewed `2026-12-01T01:26:26.560Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0017.md).


- **Review FAILURE:** commit `a8c8b7e38483706ed8cc92a875f87a090cf512c0`, tree `a0de2f71dd385d52c070387f2c98066865aaa4c0`, reviewed `2026-12-01T05:42:40.748Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0023.md).


- **Review FAILURE:** commit `57285f1ff17ff58c3a9cd7510c29555a739317b1`, tree `6a0ca608085c4b9a469732912901f851ed0b915b`, reviewed `2026-12-01T08:29:38.628Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0029.md).


- **Review FAILURE:** commit `74d9c5436d8721822581cf75bdc4aa932ee9faee`, tree `27af390bb0bfb59c37ba27c131b896de40c190f3`, reviewed `2026-12-01T10:43:00.452Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0035.md).


- **Review FAILURE:** commit `86b0bff21b164d97bdc497cdc9a3bce0b4b93131`, tree `3e75bbfede76b1c92e7b3d0759ecb45c911fcdf0`, reviewed `2026-12-01T20:54:11.265Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0041.md).

- **Review FAILURE:** commit `e0e53b94782c13505889f30af46f271d3ed6801a`, tree `0a638770dab85df50121f5389f7efedb02cedefb`, reviewed `2026-12-01T23:01:27.958Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0047.md).

- **Review FAILURE:** commit `349089c7727fadb01a23a5e5497a74f311981a2c`, tree `5adcfd03631757b61b37dcf9861b578477f2ae13`, reviewed `2026-12-02T00:23:39.118Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0054.md).

- **Review SUCCESS:** commit `609b04badea598883fa7b5aab6292748c7161517`, tree `6e70e07e52df1efd65616f7cbcfdc7aa92954260`, reviewed `2026-12-02T01:24:11.562Z`. [Review artifact](../../workflows/skill-contract-manifests-21-campaign-persistence/artifacts/reviews/review-review-0060.md).
