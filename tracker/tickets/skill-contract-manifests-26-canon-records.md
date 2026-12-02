---
blocked_by: []
id: skill-contract-manifests-26-canon-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 26
title: Adopt contracts in canon source records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

canon-steward owns the program-consumed source-record, canon-layer, and conflict-rule boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [ ] Identify actual consumed source-record fields, canon layers, uncertainty markers, citations, and conflict rules. Separate free-form commentary.
- [ ] Define applicable authoritative contracts and validators and connect producers and consumers through manifest references.
- [ ] Preserve attribution, source boundaries, uncertainty, authored interpretations, and supported historical records during authorised mutation.
- [ ] Exercise an actual source-record and conflict-check workflow. Show that unsupported or lossy conversion preserves original records.
- [ ] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [ ] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-9` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


### Independent review review-0005

Verdict: FAILURE. Reviewed commit: ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b. Reviewed tree: 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3. Timestamp: 2026-12-02T14:09:33.221Z.

[Immutable review](../../workflows/skill-contract-manifests-26-canon-records/artifacts/reviews/review-review-0005.md).

### Independent review review-0011

Verdict: SUCCESS. Reviewed commit: 394a4d98d2a170db1c884c145d4d8bd8d5362b64. Reviewed tree: 58f29cf94623c4c3902f570a388a2c62f06fceb1. Timestamp: 2026-12-02T14:35:30.612Z.

[Immutable review](../../workflows/skill-contract-manifests-26-canon-records/artifacts/reviews/review-review-0011.md).

### Published integration

Completed after independent SUCCESS review [review-0011](../../workflows/skill-contract-manifests-26-canon-records/artifacts/reviews/review-review-0011.md) and candidate-bound validation on squash 8339c81c3aa15d77279cc1c5dc83fd7d6f45a77d, published to origin/master.

[Publication checkpoint](../../workflows/skill-contract-manifests-26-canon-records/events/finish-pushed-0016.yaml). Owned source and candidate cleanup remains pending until the terminal finish receipt.

### Finish verified

2026-12-02T14:55:14.605Z — [Finish complete](../../workflows/skill-contract-manifests-26-canon-records/events/finish-complete-0020.yaml). Source and candidate worktrees/branches are removed; owned processes and app spaces are closed. All publication and candidate validation evidence is retained in the finish chain.
