---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-17-report-generation
receipt_id: fix-0014
source_commit: d56840e47ce9aa93d40558777fcd1b639745f22b
source_tree: 0eba44115c640ac4293242f8f4cda47e5c45e836
---
# Report portability fix

## Ticket summary

Fix ST1 and SP1 for [skill-contract-manifests-17-report-generation](../../../tracker/tickets/skill-contract-manifests-17-report-generation.md).

## Problem

The report validator scanned only href/src. Alternate browser resource selection could bypass the portable-file boundary.

## Implementation summary

Reject unsupported resource-selection attributes and embedded documents through the existing HTML parser. Keep packaged href/src files and external HTTP(S) anchor citations. Preserve the report identity, historical reader and immutable v1 assets. No conversion or markup expansion.

The earlier contract implementation remains recorded in [implementation-0002](../events/implementation-0002.yaml) and its [immutable snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md).

## Changed files

- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test/report-contract.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/references/html-evidence-report-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/references/markup.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json

The commit hook advanced developer bundle publication metadata from 0.2.86 to 0.2.87. Both generated files are necessary and included.

## Validation results

Source commit: 2d72b100cfc241914253d93eb5c275c7cc21e8f5. Tree: eaa29312183904b1d7a433aa07c0ddba7d5e8f76.

- Scoped suite: 43 passed, 0 failed, 174 assertions. Actual generator and validator commands cover remote, missing and escaping alternate resources, local unsupported syntax, external citations and unchanged package hashes.
- CLI smoke: generate and complete a current report; validate it; relocate it; validate current and historical readers; reject the exact review remote srcset. Each validation preserved the package SHA256 inventory.
- Temporary reports were removed. No browser session opened because the rendered surface did not change.

[Suite log](../artifacts/evidence/fix-0008/suite.log). [CLI smoke and package hashes](../artifacts/evidence/fix-0008/cli-smoke.log).

## Review history

[review-0005](../events/review-0005.yaml) recorded FAILURE against f1ad37f1215e34f54ca0e41781888ade81da0d5b, tree 8dfc387bc236d0bac0345e281af6b9a1fd868a3c. Its [immutable review](../artifacts/reviews/review-review-0005.md) and [review-complete-0006](../events/review-complete-0006.yaml) remain unchanged.

## Resolved findings

ST1 and SP1: one targeted boundary correction rejects unsupported browser-selected resources. Regression coverage proves rejection without writes and preserves allowed external citations. Both findings have NO ADR.

## Remaining findings and questions

None. Latest reviewer verdict: null for the new source. The historical FAILURE is not a verdict on this commit. A fresh independent review is required.

## Merge status

FIXED. Source clean and committed. No merge, push, ticket completion or formal review ran. Ticket remains claimed.

## Supporting records

- [Fix authorization](../events/fix-start-0007.yaml).
- [Fix result](../events/fix-0008.yaml).
- [Implementation result](../events/implementation-0002.yaml).
- [Implementation completion](../events/start-complete-0003.yaml).
- [Review start](../events/review-start-0004.yaml).


## Independent review attempt 2

Latest verdict: FAILURE for source `2d72b100cfc241914253d93eb5c275c7cc21e8f5`. Review base: `d46288f222c4e85b64a147b6883a4134bc6dcadf`.

[Immutable review](../artifacts/reviews/review-review-0011.md). [Result](../events/review-0011.yaml). [Parent completion](../events/review-complete-0012.yaml).

ST1/SP1 are resolved for their reported cases. Open findings: ST2 and SP2. Encoded HTML attribute values bypass resource-policy and explicit contract selection. Full findings remain only in the immutable artifact.

Validation: 43 tests passed; actual owning commands exercised current/historical reports, relocation, rejection and package hashes. Browser checks proved decoded refresh and metadata semantics. Parent baseline validator passed. Source unchanged; all review-owned process shutdown confirmed after scoped approval. No merge or push performed. Earlier sections retain historical phase state.


## Fix attempt 2 — current disposition

This section supersedes prior source-specific status above. FIXED at d56840e47ce9aa93d40558777fcd1b639745f22b, tree 0eba44115c640ac4293242f8f4cda47e5c45e836. [fix-0014](../events/fix-0014.yaml) resolves ST2 and SP2. ST1/SP1 remain resolved. Open findings: none. Latest reviewer verdict: null for changed source. Fresh review is required.

[Current immutable draft](../artifacts/snapshots/pr-draft-fix-0014.md) lists all changed files and full validation. Scoped suite: 58 pass, 0 fail, 236 assertions. Actual CLI smoke preserves complete package hashes for current, historical, relocated and rejected encoded input.

[Current suite](../artifacts/evidence/fix-0014/suite.log). [Current CLI smoke](../artifacts/evidence/fix-0014/cli-smoke.log). Both immutable reviews remain authoritative for their frozen source: [review-0005](../artifacts/reviews/review-review-0005.md), [review-0011](../artifacts/reviews/review-review-0011.md). No merge, push or ticket completion ran.

## Independent review attempt 3

Latest verdict: FAILURE for source `d56840e47ce9aa93d40558777fcd1b639745f22b`, review base `ac75ff35dee81e88ad39c0bdd5edf4898eb43a34`.

[Immutable review](../artifacts/reviews/review-review-0017.md). [Result](../events/review-0017.yaml). [Parent completion](../events/review-complete-0018.yaml).

ST1/SP1/ST2/SP2 are resolved for their reported cases. Open findings: ST3 and SP3. Both axes identify one inconsistent percent-encoded screenshot URL resolution. Full findings remain only in the immutable review.

Validation: 58 tests passed; actual current/historical generation, relocation, corrected rejection cases and package hashes passed. The known failing encoded screenshot probe was not rerun; findings use pinned-code analysis and retained earlier observation. Parent baseline validation passed. Source unchanged; all review-owned process shutdown confirmed after scoped user approval. No merge or push performed. Earlier sections retain historical phase state.
