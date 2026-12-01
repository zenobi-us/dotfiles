---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: review-complete-0030
source_commit: 57285f1ff17ff58c3a9cd7510c29555a739317b1
source_tree: 6a0ca608085c4b9a469732912901f851ed0b915b
---
# Campaign persistence fix — attempt 4

## Current source and status

Branch: feature/skill-contract-manifests-21-campaign-persistence. Base: master.
Commit: 57285f1ff17ff58c3a9cd7510c29555a739317b1. Tree: 6a0ca608085c4b9a469732912901f851ed0b915b.
The clean source descends from reviewed a8c8b7e38483706ed8cc92a875f87a090cf512c0.
Independent review review-0029 confirms all twelve earlier IDs, including P-008, resolved on this source, but returns FAILURE for new P-009. Fix P-009 before another review. No SUCCESS verdict applies.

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

No static typecheck or live GM claim. Ticket remains claimed. No merge, rebase, push or completion. Current review review-0029 is FAILURE; fix P-009 before another independent review.


## Independent review: review-0029

- **Verdict:** FAILURE on `57285f1ff17ff58c3a9cd7510c29555a739317b1`, tree `6a0ca608085c4b9a469732912901f851ed0b915b`, reviewed `2026-12-01T08:29:38.628Z`. [Artifact](../artifacts/reviews/review-review-0029.md), [result](../events/review-0029.yaml), [completion](../events/review-complete-0030.yaml).
- **Standards:** No hard violations; one low nonblocking duplication heuristic. **Spec source axis:** No findings. **Main runtime:** P-009 (medium), NO ADR. Accepted INTERNAL_STATE bodies cannot persist a gauge-only change while retaining an existing opaque heading. Plain controls save; rejected writes preserve bytes and print no state. Full finding remains only in the immutable artifact.
- **Prior findings:** All twelve earlier IDs, including P-008, resolved on this exact source. Four historical review artifacts and all prior receipts/snapshots remain unchanged.
- **Validation:** Suite once: 10 tests / 692 assertions. Manifest and v1/v2 resolution pass. Reviewer records 191 campaign commands, 293 checks and 12 targeted reproduction commands; passing continued-harness exit does not remove P-009. [Parent nine-command smoke](../artifacts/evidence/parent-review-smoke-0030.json) passes exact create/reload, privacy, hooks and stale-write boundaries. Full three-dot/direct diff equality is independently verified.
- **Limits:** No static typecheck or live GM. Axes use explicit human contexts and unversioned prose under parent transport amendment. A supplementary Standards correction turn hit a provider limit; no retry or missing result is claimed. Both complete diff forms are byte-identical, so full scope remains covered.
- **Lifecycle:** Formal delivery acknowledged; main and both manual axis terminals closed. All eight main-run-owned process identities independently observed stopped. Ticket verdict appended without claim change. Source clean and unchanged. No merge, rebase, push or completion.
- **Next:** Fix P-009, then review the changed source in a new independent session.
