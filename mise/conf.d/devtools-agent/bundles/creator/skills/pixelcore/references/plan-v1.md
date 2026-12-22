# Pixelcore plan (`pixelcore-plan/v1`)

`plan.json` describes a scene. Its version field is the JSON number `"version": 1`, not a `schemaVersion` string.

## Producer

[`refkit.mjs plan`](../scripts/refkit.mjs) takes an image or a brief. [`planFromImage` and `planFromBrief`](../scripts/lib/plan.mjs) both set `version` to the reader's `PLAN_VERSION` (1). `--out` writes the JSON even if the producer reports plan problems. `--template` prints a brief, not a plan.

Both producers supply `size`, `scene`, `seed`, `tones`, `source`, `palette`, `planes`, `shapes`, `light`, `motion` and `regions`. Image plans use `tones: "seen"` and include analysis notes. Brief plans default to `tones: "local"` and can include a starting camera point (`start`). These output fields are not all required on input.

## Reader

Call [`validatePlan`](../assets/engine/world/blockout.js) before `blockoutScene`. It returns an empty list for a valid plan. `refkit.mjs plan-check` uses the same validator and exits nonzero on problems.

| Required field | Rule |
| --- | --- |
| `version` | Exactly the number `1`. No other version is supported. |
| `size` | Frame `[width, height]` in pixels. Both numbers must be finite and at least 16. |
| `palette.ramps` | At least one named ramp. Each ramp holds at least two integer RGB colours (0 to 16777215), ordered dark to light. Ramps and optional `palette.colors` together have at most 256 distinct colours. |
| `planes` | Nonempty array. Each plane has a unique nonempty `name` and finite `depth` no greater than 1. Exactly one non-`sky` plane has depth 0 (the play plane). At most seven non-sky planes can sit behind it and two in front. |
| `shapes` | Nonempty array, with at least one shape on the play plane. Each needs a unique nonempty string `id`, an existing `plane`, and geometry in `shape`. If `material` is absent or `null`, the shape needs an integer RGB `tone`. Otherwise, `material.ramp` must name a ramp in `palette.ramps` or contain an inline ramp, even if the shape has a `tone`. Geometry is a positive-area `box: [x,y,w,h]`, an `outline` of at least three points with positive bounding area, or a string `mask` with integer `index`. Boxes and outline points use scene fractions. |
| `light.key` | Finite `azimuth` in degrees and finite `elevation` from 0 to 90 degrees. Key colour and intensity are optional. |
| `regions` | At least one region, with a unique string `name` and a finite `[x,y,w,h]` box of positive width and height. An optional `shape` refers to an existing shape ID. Three to eight regions is guidance, not a minimum of three. |

The optional `scene` is a pixel size at least as large as `size`; otherwise the frame is the scene. The validator also checks optional shape, lighting and motion data for contradictions. For example, a reflective surface needs a mirror on its plane. See [`validatePlan`](../assets/engine/world/blockout.js) for those checks.

An otherwise valid plan with a missing, older, newer or string version gets an `invalid: version` diagnostic. There is no legacy detection or upgrade. `blockoutScene` alone does **not** check the version: it can build the same scene from those objects. That is not support for another version. Manifest validation and resolution inspect the declaration, not the plan.

## Reproduce the compatibility check

Set `S` to the absolute Pixelcore skill directory and `C` to the absolute installed `skill-contracts` directory. Run this shell example with Node.js 22. It writes only to a temporary directory. The brief describes one tile on the play plane of a 32 × 32 frame.

```sh
(
  set -eu
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  cd "$work"
  printf '%s\n' '{"size":[32,32],"shapes":[{"id":"tile","box":[0.25,0.5,0.5,0.25],"tone":"#445566"}]}' > brief.json
  node "$S/scripts/refkit.mjs" plan --brief brief.json --out plan.json
  node "$S/scripts/refkit.mjs" plan-check plan.json
  cp plan.json original.json
  "$C/scripts/router.ts" validate --skill "$S" > manifest-result.json
  cmp original.json plan.json
  "$C/scripts/router.ts" resolve --skill "$S" --contract pixelcore-plan/v1 > definition.json
  cmp original.json plan.json
  node --input-type=module - "$S" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const root = process.argv[2];
const { validatePlan, blockoutScene } = await import(pathToFileURL(`${root}/assets/engine/world/blockout.js`));
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const { manifest } = json('manifest-result.json');
for (const ids of [manifest.produces, manifest.accepts]) assert.ok(ids.includes('pixelcore-plan/v1'));
assert.equal(json('definition.json').content, readFileSync(`${root}/references/plan-v1.md`, 'utf8'));
const plan = json('plan.json');
assert.equal(plan.version, 1);
assert.deepEqual(validatePlan(plan), []);
const expected = [{ name: 'tile', shape: 'tile', box: [8, 16, 16, 8] }];
assert.deepEqual(blockoutScene(plan).regions, expected);
for (const version of [0, 2, '1', undefined]) {
  const other = { ...plan, version };
  if (version === undefined) delete other.version;
  assert.deepEqual(validatePlan(other), [`invalid: version is ${JSON.stringify(version)}, this loader reads 1`]);
  assert.deepEqual(blockoutScene(other).regions, expected);
}
console.log('v1 loaded; validator rejected 0, 2, "1" and absent version; direct construction did not check version.');
JS
)
```

