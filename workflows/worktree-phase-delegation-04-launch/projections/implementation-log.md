# Implementation log

## implementation-0002

Add typed model-selection preflight, native argument forwarding, a fresh-worker startup handshake, withheld phase handoffs, sticky work-boundary guards, immutable launch evidence, explicit historical readers and usage instructions. Preserve muxer placement, focus, completion and owned-resource behavior. Separate Herdr and agent argument delimiters.

Source: `9f11deb4b567b585429f563dec037cd1c34dce16`; tree: `ac1c048f27f0efab033008cfa1981c166d1241b5`.

[Authoritative receipt](../events/implementation-0002.yaml). [PR draft snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md).

### Changed files

- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/contracts.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/claude.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/codex.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/omp.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/pi.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/zot.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/cli-v2.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/muxer-model-check-v1.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/muxer-selection-v1.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/muxers/herdr.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/evidence.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-claude.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-codex.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-pi.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-zot.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/muxer-herdr.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/native-selection.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/types.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/router.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-fixture.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-pi.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/signals.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/wait.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/SKILL.md`

### Validation

143 focused tests passed. Contract validation passed. The malformed CLI selection allocated no run or delivery context. [Validation details](../artifacts/evidence/implementation-0002-validation.json).

### Unresolved questions

- Launch matrix uses subprocess native-API fixtures, not provider-backed child sessions. The actual caller live probe is retained separately.
- Verified workers support OMP 19.4.9 and Pi 0.83.0. Claude, Codex and Zot reject verified requests before allocation because synchronous guards are unavailable.
- OMP detects changes at exposed work boundaries and probes. Neither host proves unobserved transient changes or provider-internal request routing.
- Generic launches without a typed selection remain session-only. Phase callers must provide a selection; worktree phase wiring belongs to ticket 05.
- LSP initialization failed because its server could not locate TypeScript. No LSP diagnostics or whole-repository typecheck is claimed.

Independent review and parent phase completion are pending.

## Fix result fix-result-0008

Source commit `6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507`, tree `a6cd186c1eb714b40d4cc62e40ee102ca410edd3`.

Resolved SPEC-1 and INTEGRATION-1 pending fresh independent review. Replay OMP explicit journal selections and publish complete fixture output atomically.

Changed files:

- `mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/fixture-output.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/omp-context.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-fixture.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts`

Validation: 147 focused tests pass; 0 fail; 602 assertions. Actual OMP 19.4.9 A→B→A changed revision 1→3; later guards rejected; one prior effect retained. Contract declarations valid.

References: [fix receipt](../events/fix-result-0008.yaml), [fix snapshot](../artifacts/snapshots/pr-draft-fix-result-0008.md), [validation](../artifacts/evidence/fix-result-0008/validation.json). Prior reviews and findings above remain unchanged. Latest reviewer verdict remains FAILURE for the old source.

Limits: missing host/Node declarations prevent clean LSP diagnostics. The real-host harness required bundled dependencies; no unbundled production launch or provider-request claim. Parent owns pane closure. The tool owns its language server. No open implementation question remains.

## Fix result fix-result-0014

Source commit `cd35b2553c03355dd82887264d9d081e6a1f1ec9`, tree `7754568f71cce8381d4472f9970edaa39299a01b`.

Resolved STD-01, SPEC-01, STD-02 and SPEC-02 pending fresh independent review. Use the bundle-owned declared Ajv entry for the raw native loader. Publish complete selection and model-check bytes through exclusive same-directory links. Preserve strict corruption errors and original evidence. Optional SMELL-01 remains unchanged and outside this fix.

Changed files:

- `mise/conf.d/devtools-agent/bundles/agent-core/schema-validator.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-publication.test.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/contracts.ts`

Validation: 193 focused tests pass; 0 fail; 852 assertions. Deterministic startup/release readers, concurrent exclusive creation, interrupted writes, corrupt retained records and temporary-file cleanup pass. The actual OMP 19.4.9 loader loads the exact raw workerExtension artifact and standard initialization runs its hook. Live handshake and one-shot withheld handoff pass. Real A→B→A advances revision 1→3; two later native tool boundaries block; the prior effect file remains "1". Provider-request observers record zero requests. Manifest validation and model-check contract resolution pass.

References: [fix authorization](../events/fix-start-0013.yaml), [fix receipt](../events/fix-result-0014.yaml), [fix snapshot](../artifacts/snapshots/pr-draft-fix-result-0014.md), [current failed review](../artifacts/reviews/review-review-result-0011.md), [validation](../artifacts/evidence/fix-result-0014/validation.json), [native proof](../artifacts/evidence/fix-result-0014/native-worker-proof.ts). All prior history remains unchanged. Latest independent review remains FAILURE for the old source.

Limits: the TypeScript language server cannot initialize; no clean LSP or typecheck claim. Install declared bundle dependencies before native loading. No paid request, global dependency edit, manual alias, alternate bundle, full repository suite, merge or push. Parent owns fix completion and pane closure. No blocking implementation question remains known in this fix.
