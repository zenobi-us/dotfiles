---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-24-learning-records
receipt_id: fix-0008
source_commit: 18abf6d247f6919195120af440d0bc5c8c5a9606
source_tree: d6e4274996be5aa1b1c26e1e318b7e259a5140e7
---
# Adopt contracts in learning workspace records

## Ticket summary and problem

Teach owns mission, resources, glossary, and numbered learning records. The implementation added explicit v2 production, documented unversioned v1 acceptance, and owning create, resume, append, revise, and upgrade commands. The review found two blockers: nested selections could rewrite unrelated files, and reserved title words excluded valid learning history.

Canonical ticket: `tracker/tickets/skill-contract-manifests-24-learning-records.md`.
Canonical initiative: `tracker/initiatives/skill-contract-manifests/index.md`.

## Fix implementation

- **STD-01:** Validate the selected workspace-relative path and its direct parent in `workspace.ts` before calling shared mutation or conversion. Accept root MISSION.md, RESOURCES.md, GLOSSARY.md, and direct learning-records/NNNN-slug.md only. Keep the shared adapter's absolute-path handling unchanged. Regression coverage refuses nested variants for all four kinds, checks unchanged bytes, and converts all four authorized direct paths.
- **SPEC-01:** Match complete mission, resources, and glossary structures independently. Match a generic learning record only when no complete specialized structure matches. No words in a learning title are reserved. Retain rejection of overlapping specialized structures. Cover historical and current Managing Resources, My Glossary, and Mission: understanding ownership titles through read-only resume and exact byte checks.
- Update the authoritative record definition, learning-format guidance, workspace guidance, examples, and changelog. Unknown metadata, learner choices, explanations, and learning history remain unchanged.
- Required commit hooks advanced only matt-pocock plugin and marketplace version entries from 0.1.26 to 0.1.28. No shared helpers or campaign files changed.

## Source

Branch: `feature/skill-contract-manifests-24-learning-records`. Base: `master`.
Fix commits: `dd46a8c8` (STD-01), then `18abf6d247f6919195120af440d0bc5c8c5a9606` (SPEC-01).
New source commit: `18abf6d247f6919195120af440d0bc5c8c5a9606`.
New source tree: `d6e4274996be5aa1b1c26e1e318b7e259a5140e7`.

## Changed files in this fix

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/LEARNING-RECORD-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/WORKSPACE-CONTRACTS.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/contracts/records.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts`

## Validation

| Check | Observed result |
| --- | --- |
| Scoped owning tests | Four passed; zero failed; 39 assertions |
| Public manifest validation | Passed and resolved declarations |
| Real owning CLI smoke | Nested mission upgrade refused unchanged; historical/current title resume passed unchanged; historical title upgrade preserved authored bytes; structural ambiguity refused unchanged |

All final checks ran at commit `18abf6d247f6919195120af440d0bc5c8c5a9606`, tree `d6e4274996be5aa1b1c26e1e318b7e259a5140e7`. The full logs bind argv, absolute cwd, exit code, source commit, and source tree. Expected refusal exits are 1. The smoke driver exits zero only after all persisted-byte and displayed-content checks pass.

## Review history

[review-0005](../../events/review-0005.yaml) recorded FAILURE for source `4f5f8715a45208905dd069bb92f5576acecd6b89`, tree `9e1e5de276a44ff6c988dfa3c1072cc162ef8071`. The [full immutable findings](../reviews/review-review-0005.md) remain unchanged. [review-complete-0006](../../events/review-complete-0006.yaml) accepted that result and recorded reviewer shutdown.

This fix consumes review-0005 and resolves STD-01 and SPEC-01. Remaining selected findings: none. The source changed, so the prior verdict is stale. There is no reviewer verdict for the new source. No new review ran in this session. A fresh independent review is required before integration.

## Merge status and ownership

No merge, push, ticket completion, claim change, source reset, rebase, or replacement branch occurred. The existing parent retains ownership. The inspector's generic interrupted-fix classification refers to this already-authorized live dispatch; it does not require or authorize a duplicate fixer. Campaign work and unrelated records remain outside this source change.

The source is committed and clean. Workflow, evidence, snapshots, and projections are written only in the designated publication checkout. No service was started. Finite validation commands completed, and temporary fixture directories were removed. The child session remains open for the parent to validate and close.

## Open questions

None for the selected fixes. Fresh independent review and parent phase completion remain required workflow steps.

## Consumed and produced references

- [Initial start](../../events/start-0001.yaml)
- [Implementation result](../../events/implementation-0002.yaml)
- [Implementation completion](../../events/start-complete-0003.yaml)
- [Previous immutable implementation draft](pr-draft-implementation-0002.md)
- [Review start](../../events/review-start-0004.yaml)
- [Review result](../../events/review-0005.yaml)
- [Review completion](../../events/review-complete-0006.yaml)
- [Consumed fix start](../../events/fix-start-0007.yaml)
- [Produced fix result](../../events/fix-0008.yaml)
- [Owning regression log](../evidence/fix-0008/workspace-tests.log)
- [Public manifest validation log](../evidence/fix-0008/manifest-validation.log)
- [Owning CLI smoke and byte evidence](../evidence/fix-0008/owning-smoke.log)

## Parent fix completion

[fix-complete-0009](../events/fix-complete-0009.yaml) records verified source, artifact checks, owning CLI smoke, child closure, and confirmed process shutdown. [Parent smoke evidence](../artifacts/evidence/fix-0008/parent-smoke-0009.json). Fresh independent review is next; no verdict covers this source.

## Review attempt 2

Verdict: FAILURE. Reviewed source: `18abf6d247f6919195120af440d0bc5c8c5a9606`. Earlier findings STD-01 and SPEC-01 are resolved. Current open findings: STD-02 and SPEC-02.

[Immutable review](../artifacts/reviews/review-review-0011.md). [Review result](../events/review-0011.yaml). [Parent completion](../events/review-complete-0012.yaml).

Source remains unchanged. A fresh fix is required. No merge or push occurred.
