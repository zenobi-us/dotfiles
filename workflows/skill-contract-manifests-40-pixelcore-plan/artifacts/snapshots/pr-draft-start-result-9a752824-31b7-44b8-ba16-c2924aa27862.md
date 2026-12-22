---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-40-pixelcore-plan
receipt_id: start-result-9a752824-31b7-44b8-ba16-c2924aa27862
source_commit: 9167fd3055519279bbc021431e0d6bd36a2ee902
source_tree: 688eb47ebc56296980548741eccbaa6182df2f00
---

# Declare the Pixelcore plan contract

[skill-contract-manifests-40-pixelcore-plan](../../../../tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md) lacked a declaration for persisted plans. Pixelcore now declares numeric version 1 as both output and supported input. The definition distinguishes validation from constructing a scene without a version check.

- Source: `9167fd3055519279bbc021431e0d6bd36a2ee902` (tree `688eb47ebc56296980548741eccbaa6182df2f00`).
- Changed: `mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore/contracts.json` and `mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore/references/plan-v1.md`.
- Verification: refkit generated a 32 × 32 plan. The reader built its expected tile. Validation rejected 0, 2, the string “1”, and a missing version. Direct scene construction still built the same tile for each. Both byte comparisons passed after public manifest validation and resolution. [Command log](../../artifacts/evidence/start-0001/plan-check.txt).
- Review: not run. No findings recorded or resolved. Open questions: none.
- Integration: not merged or pushed. Tracker completion is outside this phase.

[Phase start](../../events/start-0001.yaml) · [Implementation receipt](../../events/start-result-9a752824-31b7-44b8-ba16-c2924aa27862.yaml)

