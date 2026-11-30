---
schemaVersion: tracker-ticket/v2
blocked_by: 
  - skill-contract-manifests-03-safe-upgrades
id: skill-contract-manifests-17-report-generation
parent: skill-contract-manifests
sequence: 17
title: Adopt contracts in report generation
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Declare the owned structured report format that writing-reports generates and validates.

Implement this slice under the parent initiative. Preserve its contract ownership, safety boundaries, and scope limits.

## Acceptance criteria

- [x] Define the independently consumed report structure and its authoritative owner. Declare produced and accepted contracts separately from browser-evidence contracts.
- [x] Update report generation, markup guidance, validation, and consumers together. Use format-appropriate metadata without changing externally owned formats.
- [x] Exercise actual report generation and validation for current and explicitly supported historical reports. Preserve authored content, asset links, and self-contained report behaviour.
- [x] Keep ordinary prose and opaque images exempt from separate identifiers. Read-only validation and rejected unsafe conversion leave reports and linked assets unchanged.

## Verification

Exercise the changed behaviour through actual owning commands, not helper tests alone. Check persisted content and rejected operations. Update affected guidance and examples with the implementation.

## Comments


- 2026-11-30T00:40:39.962Z — FAILURE. Reviewed commit `f1ad37f1215e34f54ca0e41781888ade81da0d5b`, tree `8dfc387bc236d0bac0345e281af6b9a1fd868a3c`. [Independent review](../../workflows/skill-contract-manifests-17-report-generation/artifacts/reviews/review-review-0005.md).

- 2026-11-30T02:15:47.792Z — FAILURE. Reviewed commit `2d72b100cfc241914253d93eb5c275c7cc21e8f5`, tree `eaa29312183904b1d7a433aa07c0ddba7d5e8f76`. [Independent review attempt 2](../../workflows/skill-contract-manifests-17-report-generation/artifacts/reviews/review-review-0011.md).

- 2026-11-30T03:55:29.411Z — FAILURE. Reviewed commit `d56840e47ce9aa93d40558777fcd1b639745f22b`, tree `0eba44115c640ac4293242f8f4cda47e5c45e836`. [Independent review attempt 3](../../workflows/skill-contract-manifests-17-report-generation/artifacts/reviews/review-review-0017.md).

- 2026-11-30: Review attempt 4 SUCCESS on commit `0571e7c4f0f9e76d96be9c47c299d7431fee2369`, tree `1fa38ae1d5792bcb4b36f164a7428030fa43b604`. Independent Standards and Spec axes report no blocking findings. See [immutable review](../../workflows/skill-contract-manifests-17-report-generation/artifacts/reviews/review-review-0023.md) and [receipt](../../workflows/skill-contract-manifests-17-report-generation/events/review-0023.yaml).

- 2026-11-30: Resolution review attempt 5 SUCCESS on `f121d2374083f0ed151c336196e68510962fcc5d`, tree `1da8e5968953c6e773b1bff602b4297975cbf17c`. [Immutable review](../../workflows/skill-contract-manifests-17-report-generation/artifacts/reviews/review-review-0029.md). Both axes have no findings; 65 tests and 26 CLI scenarios passed.

- 2026-11-30: Completed after independent SUCCESS review `review-0029` of `f121d2374083f0ed151c336196e68510962fcc5d`. Merge `f6f68794019a4758f31ae8dbf1550b2d99e39139` passed candidate-bound hooks, report suite and owning validator smoke; verified published to `origin/master`. [Publication checkpoint](../../workflows/skill-contract-manifests-17-report-generation/events/finish-pushed-0034.yaml).
