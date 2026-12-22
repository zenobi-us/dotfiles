# Pixelcore plan contract review

Verdict: **FAILURE**. The compatibility check passes. The required-fields table can still lead a caller to produce a rejected plan.

Reviewed: 2026-12-22T11:43:47 UTC.

## Scope

- Ticket: [Declare the Pixelcore plan contract](../../../../tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md), Local Markdown.
- Source: `feature/skill-contract-manifests-40-pixelcore-plan` at `9167fd3055519279bbc021431e0d6bd36a2ee902`; tree `688eb47ebc56296980548741eccbaa6182df2f00`.
- Review base: `master` at `96696d64be41387e88fcb460a41aea0f2bdced9b`. This review does not cover later changes to either contract.
- Changed under `mise/conf.d/devtools-agent/bundles/`: `.claude-plugin/marketplace.json`, `creator/.claude-plugin/plugin.json`, `creator/skills/pixelcore/contracts.json`, and `creator/skills/pixelcore/references/plan-v1.md`.
- Interfaces: `pixelcore-plan/v1` (image and brief producers, `validatePlan`, unchecked `blockoutScene`); Creator plugin catalog version. No existing plans, reader, producer or installer changed.
- Coordination: the dispatcher found no reservation or hard blocker. Its inventory was partial. At integration, recheck catalog overlap and run the recorded compatibility check on the candidate.
- No ADR applies. The indexed Pi Ink cleanup decision does not cover Pixelcore.

## Standards

- **STD-1 — P3, nonblocking (NO ADR).** `references/plan-v1.md:17–25`. The passive version rule and dense geometry row do not follow the short, active sentence rule in `AGENTS.md`. Name `validatePlan` as the version gate and split the geometry alternatives. Say explicitly that an absent `scene` defaults to `size`; a smaller supplied scene fails validation (`assets/engine/world/blockout.js:127–128`). Check: read the rendered table and compare the two cases with the validator.
- **STD-2 — P3, nonblocking (NO ADR; judgement call).** `references/plan-v1.md:31–45`. Possible Mysterious Name: `S` and `C` denote different skill roots. Longer names such as `PIXELCORE_ROOT` and `SKILL_CONTRACTS_ROOT` would make command ownership clearer. If renamed, update the example and its invocation together and run the compatibility check below.

The manifest follows the shared specification. Both catalogs move from `0.1.17` to `0.1.18`, consistent with the paired update in `b704986c`.

## Spec

- **SPEC-1 — P2, blocking (NO ADR).** `references/plan-v1.md:21`. The ticket requires “Document required fields and compatibility behavior in the owner definition.” With `tone: 42` and `material: {}`, the documented tone alternative appears sufficient. Instead the validator returns `missing: shapes.tile.material.ramp`. It checks the tone only when `material` is absent or null (`assets/engine/world/blockout.js:208–213`). This blocks acceptance because a consumer following the owner definition can write a plan the owner rejects. Document the two cases explicitly. Do not change the reader. Verify a tone without a material, the same tone with `{}`, and the same shape with a named ramp; the expected results are pass, diagnostic, pass.
- **SPEC-2 — P3, nonblocking (NO ADR).** `references/plan-v1.md:19`. The ticket asks for “what `assets/engine/world/blockout.js` accepts.” The table presents dark-to-light order as a reader rule. The intended order is dark to light, but the validator checks RGB values and length, not ordering (`assets/engine/world/blockout.js:131–141`). Label order as authoring guidance. Verify that `[16777215, 0]` passes validation and loads.

Both producers write numeric version 1 (`scripts/lib/plan.mjs:645,882`). The constructor does not validate the version. The installed resolver returns the complete owner definition. No required version or unrelated format changed.

## Validation

Paths in the findings are relative to the Pixelcore directory above. The recorded integration command ran on the frozen source with Node.js 22.23.5:

```sh
export S="$PWD/mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore"
export C=/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts
set -o pipefail
mise exec -- mq --allow-http-import -I markdown -F text 'import "github.com/harehare/okf.mq" | .code("sh").value' "$S/references/plan-v1.md" | bash -ex
```

Exit 0. The producer wrote the 32 × 32 plan. Validation and construction returned the expected tile. The validator rejected `0`, `2`, `"1"` and no version; the unchecked constructor still returned the expected tile. Both `cmp` checks passed after manifest validation and resolution. Node printed a module-type warning, and Pixelcore printed composition advice, neither a failing diagnostic. [Full log](../evidence/review-0004/plan-check.txt).

The independent Spec probes and the following minimal reader check gave the same results for the conditional ramp and ramp order. [Probe output](../evidence/review-0004/reader-probes.txt).

```sh
node --input-type=module - "$S" <<'JS'
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {validatePlan,blockoutScene}=await import(pathToFileURL(`${process.argv[2]}/assets/engine/world/blockout.js`));
const p={version:1,size:[32,32],palette:{ramps:{tile:[16777215,0]}},planes:[{name:'play',depth:0}],shapes:[{id:'tile',plane:'play',shape:{box:[.25,.5,.5,.25]},tone:42}],light:{key:{azimuth:120,elevation:45}},regions:[{name:'tile',shape:'tile',box:[.25,.5,.5,.25]}]};
assert.deepEqual(validatePlan(p),[]);
assert.deepEqual(blockoutScene(p).regions[0].box,[8,16,16,8]);
p.shapes[0].material={};
assert.deepEqual(validatePlan(p),['missing: shapes.tile.material.ramp']);
p.shapes[0].material.ramp='tile';
assert.deepEqual(validatePlan(p),[]);
JS
```

Standards: two nonblocking P3 findings, both about clarity. Spec: two findings; the P2 conditional ramp requirement blocks acceptance. Fix the owner definition and review the new commit before integration.

