---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-23-domain-records
receipt_id: fix-0014
source_commit: 7cc4b89ff041029dc6d702ad2d17676bf17421b7
source_tree: 75f9cb82c96aee1e835009daa6fb3d2eb01c16a7
---
# Glossary insertion fix

## Scope and result

Ticket: tracker/tickets/skill-contract-manifests-23-domain-records.md. Initiative: tracker/initiatives/skill-contract-manifests/index.md. Branch: feature/skill-contract-manifests-23-domain-records. Base: master.

Resolved DOMAIN-SPEC-003, P2, NO ADR. Glossary append now inserts approved text inside Language before the next same-or-higher heading. Nested grouping headings stay within Language. Source ranges preserve unrelated authored bytes. Existing destination validation rejects duplicate labels before persistence. Other record families retain EOF append behavior. Prior three fixes and all historical artifacts remain unchanged.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CONTEXT-FORMAT.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/references/contracts.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts

Guidance, examples and changelog describe insertion. The commit hook changed only plugin version metadata outside domain-modeling: marketplace and Matt Pocock plugin 0.1.20 to 0.1.21. These overlapping fields are integration hazards, not a shared-owner change.

## Verification

The new public-command regression failed before the fix because duplicate Invoice was accepted. It passed after the fix: 32 assertions across historical/current records with grouped entries and same/higher trailing headings. The final scoped suite passed once on the committed source: 9 tests, 233 assertions, zero failures. Public manifest validation resolved all six definitions and three upgrades.

Independent public shebang smoke passed append and correct on the review's historical/current trailing-Notes fixtures. Credit persisted inside Language and correct changed its definition. Duplicate Invoice rejected with byte equality. Six actual owning commands ran in isolated fixtures. All fixtures were removed. Full argv, cwd, exit status, source identities, output, persisted content and source-file checksums are in [validation evidence](../evidence/fix-0014/validation.json). Expected before-fix failure and rejected commands remain recorded.

## History and references

[implementation-0002](../../events/implementation-0002.yaml) established the original implementation. [review-0005](../../events/review-0005.yaml) recorded the first failure. [fix-0008](../../events/fix-0008.yaml) and [fix-complete-0009](../../events/fix-complete-0009.yaml) retain the previous three fixes. [review-0011](../../events/review-0011.yaml) and its [immutable review](../reviews/review-review-0011.md) identify this finding. [fix-start-0013](../../events/fix-start-0013.yaml) authorises attempt 2. [fix-0014](../../events/fix-0014.yaml) records this result. The [prior snapshot](pr-draft-fix-0008.md) remains unchanged.

State: FIXED. Latest review verdict for this new source: null. Resolved finding IDs: DOMAIN-SPEC-003. Unresolved finding IDs: none. Questions: none. Fresh independent review remains required. No review, rebase, merge, push or ticket completion occurred.

## Resources

No services or child agents were started. All command processes were awaited. Parent validation, acknowledgement, tab closure and phase completion remain with the parent.


## Parent validation fix-complete-0015

Verified [fix-0014](../events/fix-0014.yaml) and [parent completion](../events/fix-complete-0015.yaml) for source `7cc4b89ff041029dc6d702ad2d17676bf17421b7`. DOMAIN-SPEC-003 resolved; previous reviews remain historical. [Parent public-command smoke](../artifacts/evidence/parent-fix-smoke-0015.json) confirms insertion before Notes, subsequent correction and byte-preserving duplicate rejection. Fixer tab closed; owned process shutdown confirmed. Fresh review required; no current SUCCESS verdict, merge or push.


## Review review-0017

Verdict: **FAILURE** for source `7cc4b89ff041029dc6d702ad2d17676bf17421b7`. Standards: zero blockers. Spec: DOMAIN-SPEC-004 P2. Earlier DOMAIN-STD-001 and DOMAIN-SPEC-001/002/003 resolved. See [immutable review](../artifacts/reviews/review-review-0017.md), [result](../events/review-0017.yaml), [completion](../events/review-complete-0018.yaml) and [validation](../artifacts/evidence/review-0017/validation.json).

Nine tests/233 assertions and public manifest validation pass; real ADR fixtures expose explicit-identity interpretation failure. Source unchanged. Reviewer and axis tabs closed; process shutdown confirmed after approved cleanup. Next action: fix current finding. No merge or push.
