---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-23-domain-records
receipt_id: fix-0020
source_commit: 7c4f743aac5bbc31fe48cd4f75de7df4d7bc2efa
source_tree: 19c8cd670452a7bd6387a092a620b18d12fc5ac6
---
# Explicit domain identity fix

## Result

Resolved DOMAIN-SPEC-004, P2, NO ADR. Recognised explicit identifiers now select the family for validation. Only absent identities use historical prose classification. Canonical paths, family/path checks, identity rejection and safe lossless upgrades remain in force. Authored titles and Language sections no longer override a current ADR identity. Prior four resolved findings remain covered by the scoped suite.

Ticket: tracker/tickets/skill-contract-manifests-23-domain-records.md. Branch: feature/skill-contract-manifests-23-domain-records. Base: master.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/ADR-FORMAT.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/references/contracts.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts

Product changes remain inside domain-modeling. The commit hook increments only the shared marketplace and Matt Pocock plugin version from 0.1.21 to 0.1.22. These fields remain integration hazards. No shared-owner abstraction was added.

## Validation

Both public-command regressions failed before the fix with Unsupported record identity or record kind. The focused explicit-identity regression passed afterward: three tests and 69 assertions. The final complete scoped suite passed: 12 tests, 302 assertions, zero failures. Public manifest validation passed and resolved every declaration.

Actual owning shebang commands exercised both current ADR prose variants on canonical numbered paths. Check, read, status and exclusive create passed. Status changed only its scalar value. Metadata, comments, links and decision prose stayed exact. Unknown and mixed identities and valid-family/path mismatches rejected with byte equality. Rejected creation left targets absent. Twenty-six owning commands ran in isolated fixtures; fixtures were removed. Historical detection remains covered by the regressions and prior current/historical operations remain covered by the suite.

The initial full-suite output consumer timed out; its unobserved outcome is not proof. The durable final run above completed successfully. LSP could not initialize because the workspace has no TypeScript installation. Full final argv, cwd, exit status, output and byte assertions are in [validation evidence](../evidence/fix-0020/validation.json). Source hashes bind exercised files to this commit.

## Canonical references

[Consumed review](../../events/review-0017.yaml), [immutable finding](../reviews/review-review-0017.md), [parent authorization](../../events/fix-start-0019.yaml), [fix result](../../events/fix-0020.yaml), [prior snapshot](pr-draft-fix-0014.md). Existing receipts and snapshots remain unchanged.

State: FIXED. Latest review verdict: null. Resolved finding IDs: DOMAIN-SPEC-004. Unresolved finding IDs: none. Questions: none. No new phase, review launch, rebase, merge, push or tracker change occurred. Parent owns validation, acknowledgement, tab closure and phase completion.

## Resources

No services or child agents were launched. CLI commands have stopped. The temporary validation harness and fixtures were removed after evidence capture.



## Parent validation fix-complete-0015

Verified [fix-0014](../events/fix-0014.yaml) and [parent completion](../events/fix-complete-0015.yaml) for source `7cc4b89ff041029dc6d702ad2d17676bf17421b7`. DOMAIN-SPEC-003 resolved; previous reviews remain historical. [Parent public-command smoke](../artifacts/evidence/parent-fix-smoke-0015.json) confirms insertion before Notes, subsequent correction and byte-preserving duplicate rejection. Fixer tab closed; owned process shutdown confirmed. Fresh review required; no current SUCCESS verdict, merge or push.


## Review review-0017

Verdict: **FAILURE** for source `7cc4b89ff041029dc6d702ad2d17676bf17421b7`. Standards: zero blockers. Spec: DOMAIN-SPEC-004 P2. Earlier DOMAIN-STD-001 and DOMAIN-SPEC-001/002/003 resolved. See [immutable review](../artifacts/reviews/review-review-0017.md), [result](../events/review-0017.yaml), [completion](../events/review-complete-0018.yaml) and [validation](../artifacts/evidence/review-0017/validation.json).

Nine tests/233 assertions and public manifest validation pass; real ADR fixtures expose explicit-identity interpretation failure. Source unchanged. Reviewer and axis tabs closed; process shutdown confirmed after approved cleanup. Next action: fix current finding. No merge or push.




## Parent validation fix-complete-0021

Verified [fix-0020](../events/fix-0020.yaml) and [completion](../events/fix-complete-0021.yaml) for source `7c4f743aac5bbc31fe48cd4f75de7df4d7bc2efa`. DOMAIN-SPEC-004 resolved; prior reviews remain historical. [Parent smoke](../artifacts/evidence/parent-fix-smoke-0021.json) confirms both explicit ADR prose variants create/check/read/status correctly while preserving unrelated bytes. Twelve tests/302 assertions and manifest validation passed. Fixer tab closed; process shutdown confirmed after scoped approved cleanup. Fresh review required; no current SUCCESS verdict, merge or push.

## Parent review validation review-complete-0024

SUCCESS for `7c4f743aac5bbc31fe48cd4f75de7df4d7bc2efa`, tree `19c8cd670452a7bd6387a092a620b18d12fc5ac6`. [Immutable review](../artifacts/reviews/review-review-0023.md). All five prior findings resolved; no blockers. Twelve tests/302 assertions, public manifest, and 33 smoke scenarios across 67 commands passed. Independent parent navigation reader and manifest validation passed. Typed result acknowledged, source clean and unchanged. Reviewer and axis tabs removed, shutdown confirmed after scoped user-approved cleanup. Prior reviews and pending-at-delivery cleanup remain immutable historical records. No merge or push.
