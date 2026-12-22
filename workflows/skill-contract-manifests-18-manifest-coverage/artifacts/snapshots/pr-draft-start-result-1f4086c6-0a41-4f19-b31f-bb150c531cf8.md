---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-18-manifest-coverage
receipt_id: start-result-1f4086c6-0a41-4f19-b31f-bb150c531cf8
source_commit: da8ea3c8583a016fc79dc1e3a6f4e9af2ef7dee6
source_tree: b9104529be22c77eb41a3d237110ff06a096a02e
---

# Manifest coverage: Pixelcore plan remains open

[Ticket](../../../../tracker/tickets/skill-contract-manifests-18-manifest-coverage.md) requires a declaration for every maintained skill without changing external records. Source and installed bundle roots both expose 252 skills. These are separate inventories, not a union.

## Source changes

Commit `083b0fe053` adds 20 nonempty declarations, including the TWG summary pointer and the native Proxmox node index. It restores the Cloudflare and Godot external definitions alongside the newer owner declarations. It updates external format guidance. Commit `da8ea3c858` corrects the two tracker guides to request v2 outputs. Hooks changed bundle version metadata. [Changed paths](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/final-source.json).

## Checks

- Proposed source: 251 valid, 1 missing, 0 present but unresolved. Installed: 45 valid, 207 missing, 0 present but unresolved. Every path was passed to the public validator; every present or absent manifest kept its original state. [Commands, entry points, digests and results](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/validation.json); [full command output](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/cli-output.jsonl.gz).
- The sweep began at `083b0fe053`. The final commit changed tracker guidance and bundle versions only. Both tracker manifests passed again. The tracker owner returned `tracker-result/v2` on a read-only check. [Revision binding](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/revision-binding.json); [tracker check](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/tracker-guidance.json).
- Owner and consumer returned the same definition in the cross-bundle example and the source TWG example. Unknown TWG version rejected with no stdout. [Resolution results](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/resolution-checks.json).

## Remaining decisions

[Pixelcore ticket 40](../../../../tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md) owns the plan declaration. Do not add an empty manifest or close this ticket. The installed tree was not updated. [Per-skill gaps and owner requests](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/assessment.json) distinguish missing definitions from present but partial coverage. A TWG pointer is not a Jira payload; a Figlens tool call is not a Figma file. Request separate owner work for the website's persistent module manifest. Leave application-specific, runtime-dependent and unmapped formats unclaimed.

## Review and publication

No formal review, finding resolution, merge, push, installer run or tracker mutation. The source remains available. [Previous result](../../events/start-result-eb30675a-3527-4ba1-ad58-20589fd4c298.yaml), [takeover](../../events/takeover-approval-0013.yaml), [phase start](../../events/start-0014.yaml), [current result](../../events/start-result-1f4086c6-0a41-4f19-b31f-bb150c531cf8.yaml).
