---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-18-manifest-coverage
receipt_id: start-result-b25c818b-22dd-4053-b4f2-53db060cf590
source_commit: da8ea3c8583a016fc79dc1e3a6f4e9af2ef7dee6
source_tree: b9104529be22c77eb41a3d237110ff06a096a02e
---

# Manifest coverage after the website decision

[Ticket 18](../../../../tracker/tickets/skill-contract-manifests-18-manifest-coverage.md) remains blocked. Pixelcore still lacks its plan declaration. Ticket 41 resolved website ownership without adding a skill consumer.

## What changed

No source files changed in this reassessment. The clean source remains at `da8ea3c8583a016fc79dc1e3a6f4e9af2ef7dee6`, tree `b9104529be22c77eb41a3d237110ff06a096a02e`. [Prior draft](../../artifacts/snapshots/pr-draft-start-result-1f4086c6-0a41-4f19-b31f-bb150c531cf8.md) documents the partial implementation and earlier changes. The separate canonical base is `56c75b20a4b9a92f7325ec6a8267447136a32bd4`, tree `fbfe2076c85fade1c102efd014d030a125fb1e8b`.

## Coverage

| Surface | Discovered | Valid | Missing | Invalid or unresolved among present |
| --- | ---: | ---: | ---: | ---: |
| Preserved source | 252 | 251 | 1 | 0 |
| Canonical base | 252 | 45 | 207 | 0 |
| Installed | 252 | 45 | 207 | 0 |

All three inventories contain the same skill paths. The sweep read each bundle's declared search roots. It did not count nonexistent roots as skills. [Validation records](../../artifacts/evidence/start-result-b25c818b-22dd-4053-b4f2-53db060cf590/coverage.json) list each entry, manifest digest, method and outcome. [Command output](../../artifacts/evidence/start-result-b25c818b-22dd-4053-b4f2-53db060cf590/current-cli.jsonl.gz) covers 505 fresh public calls: every base and installed skill, plus Pixelcore on source. The other 251 source results reuse [validated bytes](../../artifacts/evidence/1f4086c6-0a41-4f19-b31f-bb150c531cf8/validation.json) on the same clean tree. [Base binding](../../artifacts/evidence/start-result-b25c818b-22dd-4053-b4f2-53db060cf590/base-binding.json) ties 458 files and 207 absent manifests to the base commit despite unrelated checkout edits.

## Owner decisions

- [Pixelcore 40](../../../../tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md) remains unclaimed. Pixelcore owns plan production and reader compatibility. No placeholder or plan mutation.
- [Website 41](../../../../workflows/skill-contract-manifests-41-website-module-docs/events/finish-complete-0022.yaml) finished at integration `f384567a19fb4f797914b9c87c7b1a680443f70d`. The website accepts `website-module-docs/v1` and produces nothing. Its [definition](../../../../docs/website/module-docs-contract.md) applies to unversioned module inputs, not page frontmatter or generated pages. The guidance skill does not read or write this format. The preserved source predates the website declaration; its skill accepts only `mise-config/v1`. Do not copy the owner definition or count the website as a skill.
- [Website checks](../../artifacts/evidence/start-result-b25c818b-22dd-4053-b4f2-53db060cf590/website-checks.json): owner resolution succeeded; installed guidance-skill lookup rejected the ID. The actual reader test passed valid and rejected inputs. The authored fixture kept its digest.
- [Other requests](../../artifacts/evidence/start-result-b25c818b-22dd-4053-b4f2-53db060cf590/assessment.json): all 24 formal prerequisites are completed. No canonical ticket mentions Proxmox. No persistence consumer is established for the helper results; neither source native-API declaration covers both wrappers. The previous 148 per-skill boundary notes were not 148 missing manifests. Ticket 41 supersedes the website request only; presence does not establish complete semantic coverage.

## Review and publication

No ticket 18 review, verdict, resolved review finding, merge, deployment, installation, push or tracker change. The [prior closure](../../events/start-complete-0016.yaml), [takeover approval](../../events/takeover-approval-0017.yaml) and [assigned start](../../events/start-0018.yaml) precede this [blocked result](../../events/start-result-b25c818b-22dd-4053-b4f2-53db060cf590.yaml).

