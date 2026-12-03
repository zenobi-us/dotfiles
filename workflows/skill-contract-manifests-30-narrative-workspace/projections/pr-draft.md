---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-30-narrative-workspace
receipt_id: fix-0008
source_commit: 89a50ca2e49167a96b302497d1a52da03020a6f0
source_tree: 4a4ade7483496860ad51ca6314356ca1b5ba2ceb
---

# Narrative workspace repair

## Scope

Fix STD-01, SPEC-1 and SPEC-2. No findings remain unresolved in this fix. Fresh independent review remains required.

The owner validates normalized destination roles across repository and alignment roots before setup writes or reopen reads facets. Distinct anchors and instruction files cannot alias, contain another destination, or replace a directory. Shared and nested facet directories remain supported; each record is read once.

Ordinary prose with empty, scalar, sequence or unrelated YAML metadata stays exempt. Explicit identities and claimed facets retain strict owner validation. No records are converted. Authored anchors and opaque assets remain byte-preserved.

## Changed files

- narrative-repo-setup/scripts/router.ts: preflight, shared-directory reads and prose classification.
- narrative-repo-setup/scripts/router.test.ts: destination collisions, complete directory snapshots, sharing and YAML prose.
- narrative-repo-setup/SKILL.md and examples/layout.json: repaired behavior and shared-directory example.
- writing plugin and marketplace versions: maintained by the existing commit hook.

## Verification

Seven owner tests passed with 107 assertions. The public manifest validator resolved all five accepted contracts. Produces and upgrades remain empty. The original actual separate-root integration passed. Actual setup/reopen scenarios preserved complete path/hash snapshots on read-only and refused operations; supported same-root and separate-root workspaces, custom shared directories, unknown and reserved identities, empty/scalar/sequence prose and opaque bytes were exercised. Existing tests exercised common current/unversioned and all accepted specialist historical/current inputs. All temporary fixtures were removed.

## Evidence and references

Consumed: workflows/skill-contract-manifests-30-narrative-workspace/events/review-0005.yaml and events/review-complete-0006.yaml. The full immutable review and failed-command artifacts were checksum-verified before edits.

Produced: artifacts/evidence/fix-0008/checks.json, scenarios.json, summary.json and owned-resources-live.json. These retain full stdout/stderr and directory/file hash snapshots. The fix receipt binds their checksums.

## Limits

No formatter, build, tsc or LSP check was run. No success is claimed for them. No service was started. The parent owns final agent closure. The unallocated shell and unrelated user files remain untouched. An initial smoke-harness stdin error was corrected; later actual scenarios passed. No tracker or mutable workflow projection was changed.

## Open questions

None. Parent owns acknowledgement, phase completion and fresh review.

## Latest finished state

FINISHED. Reviewed source `89a50ca2e49167a96b302497d1a52da03020a6f0` / tree `4a4ade7483496860ad51ca6314356ca1b5ba2ceb` passed [independent review](../artifacts/reviews/review-review-0011.md). Integration `9bb81bcc0a36833e9b3c7aa07f037a37bc391899` and tracker completion are published on origin/master. All six criteria and four candidate-bound checks passed.

[Terminal completion](../events/finish-complete-0022.yaml). Named source/candidate branches and workspaces are removed; all eight allocated runs stopped. The separately approved matching zsh was normally closed. No raw signals; user config and untracked status projection remain unchanged. Pre-resource launch failures remain immutable empty/unconfirmed signals, not claimed stopped resources.
