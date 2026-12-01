---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: review-complete-0024
source_commit: a8c8b7e38483706ed8cc92a875f87a090cf512c0
source_tree: a0de2f71dd385d52c070387f2c98066865aaa4c0
---
# Campaign persistence fix — attempt 3

## Source

Branch: feature/skill-contract-manifests-21-campaign-persistence. Base: master.
Source commits: 34f62e66, 01dccb90 and a8c8b7e3. Source is clean and descends from the reviewed a0d1887d776ebf1550754913a1de6507c1db1d07.

## Resolution claims

- S-003: resolved by comment-masked visible section selection, retaining original extraction bytes.
- P-007: resolved by exact expected-content checks and bounded Next Session Hooks replacement with verbatim opaque comment retention.
- P-006: resolved by a default-player-projection-only resume template and private GM reload instructions.

Independent review review-0023 confirms all eleven prior finding IDs resolved on this source, but returns FAILURE for new P-008. Fix P-008 before another fresh review. Earlier artifacts and events remain authoritative for their original sources.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md`

## Validation

Final commit: a8c8b7e38483706ed8cc92a875f87a090cf512c0. Final tree: a0de2f71dd385d52c070387f2c98066865aaa4c0.

- Scoped campaign command suite: 9 pass, 0 fail, 638 assertions.
- Public manifest validation and public v1/v2 resolution: all exit 0.
- Final synthetic command proof: 79 commands and two walkthroughs. Both supported inputs exercised through real create/read/update/upgrade. Reads preserve exact bytes; upgrades add only the declared prefix. Hooks preserve unrelated bytes and opaque comments; stale, structural, identity and delimiter injections reject.
- Actual package.ts archive creation/extraction and installed SKILL_CONTRACTS_ROOT commands pass. Missing and invalid runtimes leave saves unchanged.
- Resume walkthrough fills the corrected template from default player output only. Private gauge, companion, faction and pending markers remain private.
- Standards and Spec source-only auxiliary checks report no findings. Both owned sessions are acknowledged, removed and independently observed stopped.

Full logs: ../artifacts/evidence/fix-0020/final-source-validation.json and ../artifacts/evidence/fix-0020/final-source-command-smoke.json. Auxiliary records: ../artifacts/evidence/fix-0020/final-auxiliary.json.

## Limits and retained errors

No live GM execution, resume engine or static typechecking is claimed. The TypeScript installation prerequisite remains unavailable. The initial precommit smoke harness used hooks-to-EOF rather than the next visible heading; its rejection is retained in precommit-smoke.json. Correcting that harness produced passing precommit and final proofs. The first auxiliary deliveries predate final edits and remain retained. Two fresh final-source axes bind commit a8c8b7e38483706ed8cc92a875f87a090cf512c0 and diff SHA256 96574ae85dd90b3fe99d748bae30d7270c21d053d7f25942a3737ff322ce8de4; both report no findings. The final boundary guard rejects nonempty unterminated hook replacements when another section follows. The commit hook initially generated bundle version bumps; they were removed before the final source commits. No global-version changes remain.

## Canonical references

Consumed: events/fix-start-0019.yaml, events/review-0017.yaml, events/review-complete-0018.yaml and artifacts/reviews/review-review-0017.md.
Produced: events/fix-0020.yaml, artifacts/snapshots/pr-draft-fix-0020.md, artifacts/evidence/fix-0020/, manifest.yaml and projections/.

Parent completion: [fix-complete-0021](../events/fix-complete-0021.yaml). Typed delivery acknowledged; main and auxiliary terminals closed; owned-process shutdown independently confirmed. Parent 52-command proof passes on the exact clean source. Workflow metadata published locally. Review review-0023 now records FAILURE for P-008; no merge, push or ticket completion.


## Review history

- [review-0005](../events/review-0005.yaml): FAILURE on 0e94094fd2a33de6396b4954f08f3f1ef0a550cc; [immutable artifact](../artifacts/reviews/review-review-0005.md).
- [review-0011](../events/review-0011.yaml): FAILURE on 964fd6f25026b5f2ab55fca4a726d2ef1566157a; [immutable artifact](../artifacts/reviews/review-review-0011.md).
- [review-0017](../events/review-0017.yaml): FAILURE on a0d1887d776ebf1550754913a1de6507c1db1d07; [immutable artifact](../artifacts/reviews/review-review-0017.md). All eight earlier IDs resolved on that reviewed source; its three new IDs are addressed by this fix.

All historical events and immutable snapshots are retained. None of these verdicts approves the new source.


## Independent review: review-0023

- **Verdict:** FAILURE at `a8c8b7e38483706ed8cc92a875f87a090cf512c0` on `2026-12-01T05:42:40.748Z`. [Artifact](../artifacts/reviews/review-review-0023.md), [result](../events/review-0023.yaml), [completion](../events/review-complete-0024.yaml).
- **Standards:** No blockers. **Spec:** P-008 (medium), NO ADR. Unanchored section matching rejects valid deeper headings and inline narrative. Full finding and reproduction remain in the immutable artifact.
- **Prior findings:** All eleven previous IDs resolved on this exact source. Three historical review artifacts and all snapshots remain unchanged.
- **Validation:** 9 tests / 638 assertions; manifest and v1/v2 resolution pass. Reviewer logged 142 ordinary commands and 24 targeted observations, including 20 defect-reproducing rejected commands. [Parent proof](../artifacts/evidence/parent-review-smoke-0024.json): nine commands pass exact creation/reload, bounded hooks, private/public separation and stale-write preservation. Passing scenarios do not remove P-008.
- **Limits:** No static typecheck or live GM execution. Guidance walkthroughs are synthetic; no new privacy leak observed. Temporary handoff path duplication was corrected; canonical routing used.
- **Lifecycle:** Delivery acknowledged. Main and both auxiliary terminals removed; owned-process shutdown independently confirmed. Source clean and unchanged. Ticket verdict appended, held claim retained. No merge, rebase, push or completion.
- **Next:** Fix P-008, then obtain a fresh review of the changed source.
