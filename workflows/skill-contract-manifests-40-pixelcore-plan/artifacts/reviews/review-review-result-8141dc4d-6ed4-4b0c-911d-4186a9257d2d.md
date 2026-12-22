# Pixelcore plan review

**SUCCESS** on `e0975399d43bf2f2098fc250fe4383bab9e674e3`. The conditional material requirement now matches the reader. No blocking findings remain.

Reviewed: 2026-12-22T21:43:16Z.

## Scope

- Ticket: [Declare the Pixelcore plan contract](../../../../tracker/tickets/skill-contract-manifests-40-pixelcore-plan.md), Local Markdown.
- Branch: `feature/skill-contract-manifests-40-pixelcore-plan`; tree `6d2bbdc93043a80c705c63452bc038dbdcb776a9`. Base: `master` at `8a2a16d876518eb8c9ecd916de9d6a909aa23019`. Merge base: `56c75b20a4b9a92f7325ec6a8267447136a32bd4`.
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/creator/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore/contracts.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore/references/plan-v1.md`

The diff covers two source commits. Neither changes existing plans, the producer, the reader or installation. The base also changed the shared marketplace file, but only other plugins’ versions. Preserve those entries at integration. The handoff reports no reserved or active source worker. Recheck the Creator catalog pair and run the recorded integration check against the candidate.

## Standards

Two prior P3 findings remain open. Neither blocks integration. Paths below are relative to `mise/conf.d/devtools-agent/bundles/creator/skills/pixelcore/`.

- **STD-1 — P3, nonblocking; documented rule.** `AGENTS.md`, Communication, requires short sentences and active voice. `references/plan-v1.md:17` says “No other version is supported.” Name the gate: “`validatePlan` accepts only the number `1`.” At line 21, split the three geometry alternatives into separate items. At line 25, “otherwise the frame is the scene” can imply that a smaller scene falls back to `size`. Distinguish the cases: an omitted `scene` defaults to `size`; `validatePlan` reports a smaller supplied scene (`assets/engine/world/blockout.js:127–128`).
- **STD-2 — P3, nonblocking; judgement call.** Possible Mysterious Name, `references/plan-v1.md:31–45`: `"$C/scripts/router.ts" validate --skill "$S"`. The command does not show which skill owns the validator. Replace `C` and `S` with `SKILL_CONTRACTS_ROOT` and `PIXELCORE_ROOT` in the setup and every invocation.

No new standards findings. `contracts.json:3–8` declares input and output separately, points both to one owner definition, and declares no upgrades. The Creator entries in both catalogs use `0.1.19`. The Pi Ink cleanup ADR does not apply.

## Spec

SPEC-1 — resolved. `references/plan-v1.md:21` now distinguishes an absent or null material (integer RGB tone required) from a supplied material (named or inline ramp required, even with a tone). This matches `assets/engine/world/blockout.js:208–213`. No blocking spec findings remain.

SPEC-2 — P3, nonblocking. The ticket asks to trace “what `assets/engine/world/blockout.js` accepts.” `references/plan-v1.md:19` still lists dark-to-light order as a reader rule. `blockout.js:131–141` checks ramp length and RGB values, not order. Label order as authoring guidance so downstream validators do not reject accepted plans.

SPEC-3 — P3, nonblocking compatibility clarification. The ticket asks to “Document required fields and compatibility behavior in the owner definition.” `references/plan-v1.md:21` correctly lists `{mask,index}` as valid geometry, but a mask-only shape paints no pixels in the default blockout. `blockout.js:183` accepts it; `planShapeBox` at lines 104–113 returns no box, and the flat painter at lines 415–417 skips it. Clarify the difference between passing validation and rendering this shape; recommend a box or outline for visible geometry in the default blockout. No reader change needed.

Both producers write numeric v1 (`scripts/lib/plan.mjs:645,882`; `scripts/refkit.mjs:920–927`). `validatePlan` gates the version; `blockoutScene` does not (`blockout.js:124,385–395`). `contracts.json:3–8` declares v1 for both directions, resolves locally and declares no upgrades. The example checks construction, version rejection and both byte comparisons. No plan, installer or unrelated format changed. Static review only; the parent owns runtime verification.

## Validation

- Ran the shell example from the owner definition on Node.js 22.23.5, using the exact command in the review receipt. It produced a real 32 × 32 brief plan, loaded the expected tile, and rejected `0`, `2`, `"1"` and a missing version through `validatePlan`. The unchecked constructor returned the same tile for all four. The installed manifest validator and resolver both succeeded. The resolved definition matched the owner file. Separate `cmp` calls confirmed byte identity after each command. [Full command trace](../evidence/review-0010/plan-check.txt).
- Tested the prior blocker independently. Missing or null material loaded with tone 42. Empty material with that tone returned `missing: shapes.tile.material.ramp`. Named and inline ramps both loaded with the same tone. A reversed named ramp also loaded. A smaller explicit scene failed validation. [Reader probe results](../evidence/review-0010/reader-probes.txt).
- Ancillary `git diff --check` returned 2 for one extra blank line at EOF in `references/plan-v1.md:72`. This formatting diagnostic does not affect validation, byte preservation or loading.

Standards: two nonblocking P3 findings. Spec: two nonblocking P3 findings; the prior blocking SPEC-1 is resolved. This source review does not certify a future integration tree.

