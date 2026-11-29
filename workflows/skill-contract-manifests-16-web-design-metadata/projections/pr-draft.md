---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-16-web-design-metadata
receipt_id: finish-complete-0076
source_commit: 0d1ff7aff945e251ec38e6aac2ba6151e6802c44
source_tree: 154123fea186a97a1b66fa6693ef95b86c48fe07
---

# Web-design source metadata

## Problem

Source catalogs need explicit current and historical contracts, lossless upgrades and validated consumption.

## Implementation

The source owner accepts numeric-v1 catalogs and produces design-source-metadata/v2. Unknown explicit identities fail. The consumer verifies style/asset pairs, source provenance, UTF-8, root containment and checksums. Conversion preserves authored bytes or refuses without mutation. Ordinary design prose and opaque assets remain outside the record family.

## Resolution and scope

The isolated candidate merges accepted base 866c42f0422304602c7effaa40e93f0ef564f307 into original source 9d00fc4548d4bd8c5a79aa7d11661ad28dfd4930. All nine web-design files preserve the original source bytes. The canonical updater sets the Creator plugin and marketplace entry to 0.1.13. Other bundle metadata preserves the base.

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/creator/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/assets/sources.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/contracts.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/references/source-metadata-upgrade.md`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/references/source-metadata.md`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/references/style-selection.md`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/scripts/source-metadata.ts`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/scripts/sources.ts`
- `mise/conf.d/devtools-agent/bundles/creator/skills/web-design/tests/source-metadata-smoke.ts`

## Validation

The parent, independent reviewer and isolated integration candidate each passed the actual 56-command metadata smoke. The integration candidate also passed configured pre-merge hooks and plugin/marketplace consistency checks.

## Review history

| Receipt | Outcome | Source |
|---|---|---|
| review-0005 | blocked | `9689169146996ad84d19430cd19aa2a386c733b2` |
| review-0008 | FAILURE | `9689169146996ad84d19430cd19aa2a386c733b2` |
| review-0014 | blocked | `fb4104c7ea2e27f215fab95ec69682b71b101c1b` |
| review-0017 | FAILURE | `fb4104c7ea2e27f215fab95ec69682b71b101c1b` |
| review-0023 | FAILURE | `d50d3bb1719c03c53f9dc911a34017ca09cddfd6` |
| review-0029 | FAILURE | `dab2338e6be69e208c39c6c05164c0a1a066dbf7` |
| review-0035 | FAILURE | `14705f57e663196bc211fbf394a8829820dcf9fc` |
| review-0041 | FAILURE | `b039c503841014575faf26c16d3dfa61e9c63db6` |
| review-0047 | FAILURE | `b0d12b0912d15b1c1add96caca33afa573f5144b` |
| review-0053 | FAILURE | `a30ab1903988834d63abd2b997659e103112a88f` |
| review-0059 | SUCCESS | `9d00fc4548d4bd8c5a79aa7d11661ad28dfd4930` |
| review-0067 | SUCCESS | `0d1ff7aff945e251ec38e6aac2ba6151e6802c44` |

## Merge status

Merge integration `4ade8b2e2d72e4fb4dd5f4af72d3b3e203915d56` is published on origin/master. The canonical ticket is completed and published in tracker commit `b8481041724f44d019d69a6ea4828b1e7ec80a8c`. Worktrunk removed the original source, resolved candidate and integration candidate. Owned reviewer shutdown is confirmed. No review findings or cleanup tasks remain.

## References

- [Current review](../artifacts/reviews/review-review-0067.md)
- [Review result](../events/review-0067.yaml)
- [Parent completion](../events/review-complete-0068.yaml)
- [Candidate validation](../artifacts/evidence/recovery-0064/candidate-validation.json)
- [Candidate smoke](../artifacts/evidence/recovery-0064/candidate-smoke.json)
- [Reviewer smoke](../artifacts/evidence/recovery-0064/review-0067-smoke.json)
- [Recovery approval](../events/recovery-approval-0064.yaml)

- [Terminal finish](../events/finish-complete-0076.yaml)
- [Integration plan](../artifacts/snapshots/integration-plan-0070.json)
- [Preservation proof](../artifacts/evidence/recovery-0064/final-preservation.json)
