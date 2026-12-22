---
schemaVersion: tracker-ticket/v2
id: skill-contract-manifests-40-pixelcore-plan
title: Declare the Pixelcore plan contract
type: task
triage: ready-for-agent
work_status: "completed"
blocked_by: []
parent: skill-contract-manifests
sequence: 40
---

## What to build

Declare the persistent `plan.json` format in Pixelcore's `contracts.json`. Trace what `scripts/refkit.mjs` writes and what `assets/engine/world/blockout.js` accepts. Keep the definition with Pixelcore. Do not change existing plan files to fit the declaration.

## Acceptance criteria

- [ ] Identify the version written by the producer and each version supported by the reader. Document required fields and compatibility behavior in the owner definition.
- [ ] Validate the manifest and resolve the definition through the installed `skill-contracts` commands. An empty manifest does not satisfy this ticket.
- [ ] Produce a plan with the documented Pixelcore command and load it with the reader. Check supported and unsupported versions against the declared behavior. Verify that validation and resolution leave the plan bytes unchanged.
- [ ] Document the commands and a working example for the [coverage closeout](skill-contract-manifests-18-manifest-coverage.md). Leave unrelated formats and installer behavior unchanged.

## Comments

Evidence: [coverage assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/eb30675a-3527-4ba1-ad58-20589fd4c298/assessment.json), `new_owner_request`.

- 2026-12-22T11:44:06.662Z — Review FAILURE. Commit `9167fd3055519279bbc021431e0d6bd36a2ee902`, tree `688eb47ebc56296980548741eccbaa6182df2f00`. [Review artifact](../../workflows/skill-contract-manifests-40-pixelcore-plan/artifacts/reviews/review-review-result-1caba07c-84e5-45c4-a91f-0a7bf89b645f.md).
- 2026-12-22T21:43:33.293Z — Review SUCCESS. Commit `e0975399d43bf2f2098fc250fe4383bab9e674e3`, tree `6d2bbdc93043a80c705c63452bc038dbdcb776a9`. [Review artifact](../../workflows/skill-contract-manifests-40-pixelcore-plan/artifacts/reviews/review-review-result-8141dc4d-6ed4-4b0c-911d-4186a9257d2d.md).
