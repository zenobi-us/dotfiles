---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-40-pixelcore-plan
receipt_id: fix-result-aef2f5d3-9260-4e89-88e5-f1da1834ea0c
source_commit: e0975399d43bf2f2098fc250fe4383bab9e674e3
source_tree: 6d2bbdc93043a80c705c63452bc038dbdcb776a9
---

# Declare the Pixelcore plan contract

Pixelcore declares `pixelcore-plan/v1` as output and input. The owner definition distinguishes validation from unchecked scene construction. Documented that an absent or null material requires an integer RGB tone. A supplied material requires its own ramp even when the shape has a tone.

## Changes in this fix

- Owner definition: `mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore/references/plan-v1.md`.
- Commit hook: `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json` and `mise/conf.d/devtools-agent/bundles/creator/.claude-plugin/plugin.json`. The reader and installer did not change.

## Checks

- [Reader probes](../evidence/fix-0007/reader-probes.txt): tone alone passed; the empty material returned `missing: shapes.tile.material.ramp`; the named ramp passed with the same tone.
- Public [validation](../evidence/fix-0007/validate.txt) and [resolution](../evidence/fix-0007/resolve.txt) passed.
- [Documented compatibility example](../evidence/fix-0007/plan-check.txt): v1 loaded; validation rejected 0, 2, `"1"` and a missing version. The manifest commands left plan bytes unchanged.

## Review status

The [source review](../../events/review-result-1caba07c-84e5-45c4-a91f-0a7bf89b645f.yaml) recorded FAILURE on the preceding commit. This fix resolves only SPEC-1 (P2, blocking, NO ADR). SPEC-2, STD-1 and STD-2 remain unselected. No open implementation questions. The new commit requires fresh review. No push or merge.

[Ticket](../../../../tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md) · [Fix authorization](../../events/fix-0007.yaml) · [Fix receipt](../../events/fix-result-aef2f5d3-9260-4e89-88e5-f1da1834ea0c.yaml)

