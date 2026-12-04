---
blocked_by: []
id: skill-contract-manifests-37-cloudflare-interchange
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 37
title: Adopt contracts in Cloudflare interchange records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

cloudflare-api owns its DNS/redirect CSV interchange and export boundaries where their structure is locally defined.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Identify actual DNS/redirect CSV columns, interpretation, export semantics, and consuming operations. Distinguish locally owned interchange from Cloudflare-native API formats.
- [x] Define applicable authoritative contracts, validators, compatibility, and separate production/acceptance declarations. Preserve external syntax; do not inject internal identifier columns.
- [x] Update CSV generation, parsing, and authorised mutation preflight together. Preserve DNS values, redirect ordering, unknown data, and credential boundaries.
- [x] Exercise actual export/import preflight and rejected malformed or unsupported fixture inputs. No production DNS or redirect mutation is required for contract verification.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-21` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


Implementation recorded: source `2711e5c74f6bfe33e40b9f389a848cdaeed856e9`, tree `fd69a08be513fdfeaf886c960fb64f0394173ae1`; [parent completion](../../workflows/skill-contract-manifests-37-cloudflare-interchange/events/start-complete-0003.yaml), [immutable draft](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/snapshots/pr-draft-implementation-0002.md). Offline parent round-trip/refusal checks passed; fresh independent review pending.

### Independent review review-0005

Verdict: FAILURE. Reviewed commit: `2711e5c74f6bfe33e40b9f389a848cdaeed856e9`. Reviewed tree: `fd69a08be513fdfeaf886c960fb64f0394173ae1`. Timestamp: 2026-12-04T12:08:45.644Z.

[Immutable review](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/reviews/review-review-0005.md).

Fix `fix-0008` recorded clean source `deb780b74baa31fd511c713eda80c0caa18900cc`, tree `f4b545f6e2f4acd73af03fa97e9844befa6b0151`; [immutable draft](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/snapshots/pr-draft-fix-0008.md), [parent completion](../../workflows/skill-contract-manifests-37-cloudflare-interchange/events/fix-complete-0009.yaml). Fresh independent review pending.

### Independent review review-0011

Verdict: SUCCESS. Reviewed commit: `deb780b74baa31fd511c713eda80c0caa18900cc`. Reviewed tree: `f4b545f6e2f4acd73af03fa97e9844befa6b0151`. Timestamp: 2026-12-04T13:05:03.187Z.

[Immutable review](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/reviews/review-review-0011.md).

The metadata resolution candidate is `558a75ea5a5e2e84fe309a1df6644dfc03448b36`, tree `027d59d034f6597db00ff49d6e61abe5dbb8e38d`. The original reviewed source remains retained. [Immutable candidate draft](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/snapshots/pr-draft-source-candidate-0017.md) and [source transition](../../workflows/skill-contract-manifests-37-cloudflare-interchange/events/review-start-0018.yaml) record the scope. Fresh independent review is running. No integration has occurred.

### Independent review review-0019

Verdict: SUCCESS. Reviewed commit: `558a75ea5a5e2e84fe309a1df6644dfc03448b36`. Reviewed tree: `027d59d034f6597db00ff49d6e61abe5dbb8e38d`. Timestamp: 2026-12-04T13:54:57.633Z.

[Immutable review](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/reviews/review-review-0019.md).

### Published integration

The approved source `558a75ea5a5e2e84fe309a1df6644dfc03448b36` passed [independent review review-0019](../../workflows/skill-contract-manifests-37-cloudflare-interchange/artifacts/reviews/review-review-0019.md). Squash `57d5d9e348c3bb27f4e0ed5640175ddde51447ad` passed all seven candidate-bound validation rows and is published to origin/master. [Publication checkpoint](../../workflows/skill-contract-manifests-37-cloudflare-interchange/events/finish-pushed-0024.yaml) records the boundary. Named cleanup remains pending.

### Finish verified

[Finish complete](../../workflows/skill-contract-manifests-37-cloudflare-interchange/events/finish-complete-0028.yaml) records the verified terminal state. All three named source/candidate branches and workspaces are removed. All eleven owned runs stopped. Both installed-base CLI probes passed after cleanup. Publication and preservation evidence remain in the finish chain.
