---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: fix-complete-0027
source_commit: 57285f1ff17ff58c3a9cd7510c29555a739317b1
source_tree: 6a0ca608085c4b9a469732912901f851ed0b915b
---
# Campaign persistence fix — attempt 4

## Current source and status

Branch: feature/skill-contract-manifests-21-campaign-persistence. Base: master.
Commit: 57285f1ff17ff58c3a9cd7510c29555a739317b1. Tree: 6a0ca608085c4b9a469732912901f851ed0b915b.
The clean source descends from reviewed a8c8b7e38483706ed8cc92a875f87a090cf512c0.
P-008 is the only selected finding. The fix is a resolution claim that needs a new independent formal review. No SUCCESS verdict applies to this source.

## Full feature context

The ttrpg-gm owner persists complete campaign Markdown through scripts/campaign.ts. Creation produces ttrpg-campaign/v2. Readers accept complete unversioned ttrpg-campaign/v1 and declared v2 without changing bytes. The public manifest declares production and acceptance separately and resolves the authoritative owner definitions. Explicit upgrade and authorized mutation use only the declared lossless v1-to-v2 conversion.

Default reads expose only the validated title, visible metadata and public Current Situation. Explicit GM reads return the exact private saved bytes. Authorized updates require exact expected content and preserve unrelated narrative, hidden state, safety settings and unknown sections. Identity ambiguity, malformed structure, stale writes and delimiter injections fail without changing the save. Extracted .skill packages load the authoritative installed shared runtime through SKILL_CONTRACTS_ROOT.

The previous eleven resolution claims remain preserved: S-001, P-001, P-002, P-003, S-002, R-001, P-005, P-004, S-003, P-006 and P-007. They cover title/metadata privacy, installed runtime, narrative identity, exact adult header/SETTINGS changes, unique safety fields, private corruption recovery, comment-aware boundaries, public-only resume, and bounded hooks with retained comments and following unknown sections.

## P-008 resolution claim

The private section locator now selects and counts complete line-start level-two headings in comment-masked content. Deeper headings and inline occurrences do not match, including occurrences before the real section. Header field and public header boundaries use that same locator. The mask and original extraction offsets remain unchanged. Real duplicate, missing and reversed required sections still fail.

No new Markdown dialect, shared abstraction, compatibility shim, contract version or unrelated runtime change was added. No ADR applies.

## Changed files in this fix

- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md`

The source commit is fix: skill-contract-manifests-21-campaign-persistence headings. Only these four owner files remain in it. Own hook-generated global bundle bumps were removed before the final target was pinned.

## Validation on this exact source

- Owner suite ran once after the final edits and source-only checks: 10 tests pass, 0 fail, 692 assertions.
- Public owner manifest validation and v1/v2 resolution all exit 0. The installed worktree manifest also validates.
- Final isolated synthetic proof runs 114 real commands. Both v1/v2 inputs accept deeper and inline occurrences before/after real boundaries through create, default read, private GM read, update and upgrade.
- Full reads preserve exact saved bytes. V1 upgrades add only the declared identity prefix. Location and hooks updates replace only the selected bytes. Opaque private headings, retained hook comments and following unknown sections survive.
- Public/private sentinel separation holds. True duplicate, missing and reversed sections, stale writes and injected headings reject with no stdout and no save changes.
- Actual package.ts creates a .skill archive. Extraction and create/read/update from outside the repository pass with the documented installed SKILL_CONTRACTS_ROOT. The suite covers both versions and missing/invalid runtimes.
- Fresh source-only Standards and Spec axes report no findings for this commit/tree. They are auxiliary checks, not formal worktree approval. Their deliveries are acknowledged. Resource observations remain in the auxiliary artifact.

Evidence: [validation](../artifacts/evidence/fix-0026/validation.json), [final command proof](../artifacts/evidence/fix-0026/command-smoke.json), [precommit proof](../artifacts/evidence/fix-0026/precommit-smoke.json), [harness and limits](../artifacts/evidence/fix-0026/acceptance.json), [auxiliary checks](../artifacts/evidence/fix-0026/auxiliary.json), and [history checksums](../artifacts/evidence/fix-0026/history-preservation.json).

## Historical formal reviews

All four reviews remain authoritative only for their original source. No historical event, review or snapshot is rewritten.

| Review | Verdict | Immutable artifact |
| --- | --- | --- |
| review-0005 | FAILURE | [review-review-0005.md](../artifacts/reviews/review-review-0005.md) |
| review-0011 | FAILURE | [review-review-0011.md](../artifacts/reviews/review-review-0011.md) |
| review-0017 | FAILURE | [review-review-0017.md](../artifacts/reviews/review-review-0017.md) |
| review-0023 | FAILURE | [review-review-0023.md](../artifacts/reviews/review-review-0023.md) |

The first three reviews led to the eleven retained fixes. Review-0023 confirmed those fixes and selected P-008. Its actual failure reproduction is the accepted baseline; this fixer did not rerun the known pre-fix failures.

## Limits and ownership

No static typecheck or live GM execution is claimed. The known TypeScript installation prerequisite remains unavailable. No formal review, merge, rebase, push, tracker mutation, claim transfer or ticket completion occurred. The original parent retains the claim. Typed delivery is acknowledged; main and auxiliary sessions are closed with confirmed shutdown. Parent completion is fix-complete-0027.

## Canonical inputs and outputs

Consumed: events/fix-start-0025.yaml, events/review-0023.yaml, events/review-complete-0024.yaml, events/implementation-0002.yaml, events/fix-0020.yaml, events/fix-complete-0021.yaml, artifacts/snapshots/pr-draft-fix-0020.md and owner-request-4 evidence.
Produced: events/fix-0026.yaml, artifacts/snapshots/pr-draft-fix-0026.md, artifacts/evidence/fix-0026/, manifest.yaml, projections/latest-status.yaml, projections/pr-draft.md and projections/implementation-log.md.


## Parent completion: fix-complete-0027

[Completion](../events/fix-complete-0027.yaml) records typed delivery acknowledgement, independent artifact/source checks and confirmed closure of main and auxiliary sessions. [Corrected independent proof](../artifacts/evidence/parent-fix-smoke-0027.json) passes 76 commands for both inputs, deeper/inline narrative before/after real headings, exact create/GM/public/upgrade/hooks behavior and true duplicate/missing/reversed rejection.

The first parent harness incorrectly expected v1 creation to save v1 bytes; creation actually produces declared v2. Its bare assertion failed and its temporary full logs were not retained. [Honest error record](../artifacts/evidence/parent-fix-harness-error-0027.json) preserves that limit. Corrected proof passes with full logs; no source defect is inferred from the harness error.

No static typecheck or live GM claim. Ticket remains claimed. No merge, rebase, push or completion. Fresh formal review is required because source changed.
