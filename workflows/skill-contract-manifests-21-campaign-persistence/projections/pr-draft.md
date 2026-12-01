---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: review-complete-0036
source_commit: 74d9c5436d8721822581cf75bdc4aa932ee9faee
source_tree: 27af390bb0bfb59c37ba27c131b896de40c190f3
---
# Campaign persistence fix — attempt 5

## Current source and status

State: REVIEW_FAILED. Latest review: review-0035. Branch: feature/skill-contract-manifests-21-campaign-persistence. Base: master.
Commit: 74d9c5436d8721822581cf75bdc4aa932ee9faee. Tree: 27af390bb0bfb59c37ba27c131b896de40c190f3.
Independent review review-0035 confirms the exercised P-009 fix but returns FAILURE for partially unresolved P-003 and new P-010. Fix both before another review. No SUCCESS, merge, rebase or push applies.

## Full feature context

The ttrpg-gm owner persists complete campaign Markdown through scripts/campaign.ts. Creation produces ttrpg-campaign/v2. Readers accept complete unversioned ttrpg-campaign/v1 and declared v2 without changing bytes. The public manifest declares production and acceptance separately and resolves authoritative owner definitions. Explicit upgrade and authorized mutation use only the declared lossless v1-to-v2 conversion.

Default reads expose only the validated title, visible metadata and public Current Situation. GM reads return exact private saved bytes. Authorized updates require exact expected content and preserve unrelated narrative, hidden state, safety settings and unknown sections. Identity ambiguity, malformed structure, stale writes and delimiter injections fail without changing the save. Extracted .skill packages use SKILL_CONTRACTS_ROOT for the authoritative installed runtime.

Earlier fixes remain for exercised boundaries, except P-003 is partially unresolved in scalar insertion context. Retained boundaries: S-001/P-001 title and metadata privacy; P-002 installed runtime; P-003 narrative identity; S-002 opaque adult notes; R-001 exact actual adult header and SETTINGS mutation; P-005 unique Lines/Veils; P-004 private corruption recovery; S-003 comment-aware ranges; P-006 public-only resumes; P-007 bounded hooks; P-008 complete visible level-two heading selection. Real duplicate, missing and reversed sections remain invalid.

## P-009 resolution

Compare heading lines against the exact prior selected body, preserving their text, order and count. Existing opaque headings no longer block a gauge-only update. Keep delimiter and identity rejection. Account for the actual preceding line boundary on scalar fields. Mask retained hook comments with spaces and newlines so inline text cannot become a visible heading through comment deletion.

No new target, Markdown dialect, contract version, compatibility shim or shared abstraction was added. No ADR applies. Existing guidance and changelog describe the behavior.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md`

Source commits: 3ac5e04c (guard and behavioral regressions), 74d9c5436d8721822581cf75bdc4aa932ee9faee (owning guidance). Own hook-generated global bundle bumps were removed from our own commit before freezing source. No unrelated files are committed.

## Preceding fix verification on this frozen source

The owner suite ran once after final source edits and substantive source-only reviews: 11 tests passed, 0 failed, 1364 assertions. Public manifest validation and v1/v2 resolution passed. Final commit-bound real commands prove exact GM reload, safe default output, retained-heading INTERNAL_STATE gauge updates, stale-write rejection and full persisted byte comparisons for historical v1 and current v2.

The precommit command matrix also exercises all ten private-body targets, heading levels and multiplicity, changed heading context, new headings, identities and delimiters. Raw historical reads preserve v1; creation from either input produces v2; explicit historical upgrade adds only the declared prefix. Actual package.ts creates/extracts a .skill archive and installed-runtime commands create, update and reload outside the repository. The final suite repeats real archive compatibility on the frozen source.

Both fresh source-only axes bind this exact commit/tree and have no unresolved findings. Spec found a hook-context gap during implementation; the final guard and regression resolve it. Standards withdrew its initial substring analysis; all original and final prose is retained in JSON evidence. These checks are not formal worktree review.

Evidence: `artifacts/evidence/fix-0032/validation.json`, `command-smoke.json`, `auxiliary.json`, and `history-preservation.json`.

## Historical formal reviews

All five FAILURE reviews bind only their original source. All old events, reviews and snapshots remain byte-identical.

| Review | Verdict | Immutable artifact |
| --- | --- | --- |
| review-0005 | FAILURE | artifacts/reviews/review-review-0005.md |
| review-0011 | FAILURE | artifacts/reviews/review-review-0011.md |
| review-0017 | FAILURE | artifacts/reviews/review-review-0017.md |
| review-0023 | FAILURE | artifacts/reviews/review-review-0023.md |
| review-0029 | FAILURE | artifacts/reviews/review-review-0029.md |

Review-0029 confirmed all twelve earlier fixes and established P-009. Its failure is the accepted baseline; this fix did not rerun reported pre-fix failures.

## Ownership and limits

No static typecheck or live GM execution is claimed. The known TypeScript prerequisite remains unavailable. Review verdict appended without claim change or ticket completion. The original parent retains the claim. Formal delivery is acknowledged; main and auxiliary sessions are closed with confirmed process shutdown. Parent completion is fix-complete-0033.

Both owned auxiliary tabs closed normally. Their exact OMP processes remained suspended after terminal removal. Parent approved exact-identity SIGCONT/SIGTERM cleanup. Fresh boot/start/run checks preceded signals; both identities are independently absent and observed stopped. No SIGKILL or unrelated signals occurred. Main terminal is closed and all owned process shutdown is confirmed.

## Canonical records

Consumed: events/fix-start-0031.yaml, events/review-0029.yaml, events/review-complete-0030.yaml, events/implementation-0002.yaml, events/fix-0026.yaml, events/fix-complete-0027.yaml, artifacts/snapshots/pr-draft-fix-0026.md, original owner-request-4 evidence, ticket and initiative.
Produced: events/fix-0032.yaml, artifacts/snapshots/pr-draft-fix-0032.md, artifacts/evidence/fix-0032/ files, manifest.yaml and projections/latest-status.yaml, pr-draft.md, implementation-log.md.


## Parent completion: fix-complete-0033

[Completion](../events/fix-complete-0033.yaml) records authoritative delivery/source/artifact validation, formal acknowledgement and confirmed main/axis closure. All nine run-owned process identities are stopped; only the two exact approved auxiliary identities needed CONT/TERM.

[Independent parent proof](../artifacts/evidence/parent-fix-smoke-0033.json) passes 42 commands on the exact final source: both accepted versions, exact retained-heading gauge updates, heading multiplicity/order, safe player/private reloads, plain controls and byte-preserving stale/structure/comment/delimiter/identity rejection. A heading already private does not authorize new public structure. Creation produces declared v2; historical mutation adds only its declared prefix outside the intended change.

Final suite: 11 tests, 1364 assertions. The precommit matrix and final source-bound evidence remain distinguished. No static typecheck or live GM proof. Ticket remains claimed; no merge, rebase, push or completion. Current review is FAILURE; fix P-003 and P-010 before another independent review.


## Independent review: review-0035

- **Verdict:** FAILURE on `74d9c5436d8721822581cf75bdc4aa932ee9faee`, tree `27af390bb0bfb59c37ba27c131b896de40c190f3`, reviewed `2026-12-01T10:43:00.452Z`. [Artifact](../artifacts/reviews/review-review-0035.md), [result](../events/review-0035.yaml), [completion](../events/review-complete-0036.yaml).
- **Standards:** No hard breaches; optional nonblocking N-001 duplication smell. **Spec:** Retained opaque comments block preserving updates. **Runtime blockers:** P-003 (P2) is partially unresolved for scalar insertion-context identity; P-010 (P2) rejects exact retained comments outside hooks. Both have observed v1/v2 reader/update mismatches and plain controls. Full findings remain only in the immutable report.
- **Prior dispositions:** Twelve prior IDs, including P-009, resolve for exercised boundaries; P-003 remains partially unresolved. Five prior formal reports and all old records remain source-bound and unchanged.
- **Validation:** Fresh suite capture interrupted before return; no pass/fail or exit claimed and no rerun. Prior fix 11/1364 is historical evidence only. Public manifest/v1/v2 checks pass. Reviewer retained the 391-check matrix, its selector harness bug, separate corrected 60-check proof and 100-observation compatibility probes. Continued-harness exit0 does not remove product failures. [Parent ten-command proof](../artifacts/evidence/parent-review-smoke-0036.json) passes exact create/reload/privacy/gauge retention and safe stale/new-heading rejection.
- **Limits:** No static typecheck or live GM. Axes use explicit human contexts and unversioned prose; reports remain separate. No old review body or verdict reused.
- **Lifecycle:** Formal delivery acknowledged; main and both axis terminals removed. All 17 registered owned identities independently stopped. The suspended main OMP needed exact boot/start/run-bound TERM/CONT after terminal closure; no unrelated signal. Ticket verdict appended, claim retained. Source clean/unchanged. No merge, rebase, push or completion.
- **Next:** Fix P-003 and P-010, then obtain a fresh independent review of the new source.
