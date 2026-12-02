---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: fix-0057
source_commit: 609b04badea598883fa7b5aab6292748c7161517
source_tree: 6e70e07e52df1efd65616f7cbcfdc7aa92954260
---
# Campaign persistence fix — P-012

State: FIXED for selected P-012 only. No current formal SUCCESS or merge approval.

## Problem and implementation

Creation and mutation accepted whitespace-only or comment-only public metadata, but player reload rejected it. Validation now selects the complete Character, Location, Session and Universe scalar ranges with the same headerFieldRange mechanism as the player reader. Values must remain nonblank after masking complete comments. Adult Mode retains its strict paired-setting check. No new contract, conversion or ADR applies.

Source and destination validation reject before persistence. Valid multiline-comment values remain supported, including visible suffixes. The declared valid v1 upgrade still only adds the v2 prefix.

## Changed files

Commit: 609b04badea598883fa7b5aab6292748c7161517. Tree: 6e70e07e52df1efd65616f7cbcfdc7aa92954260.

- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md

## Verification

- Scoped campaign.test.ts ran once: 15 passed, 0 failed, 5,276 assertions. New regressions cover both accepted versions, all four fields, whitespace-only and inline/multiline comment-only source and destination values, absent rejected creations, unchanged rejected mutation/upgrade bytes, and private error output. Existing multiline positive cases remain green.
- Public manifest validate and resolve ttrpg-campaign/v1 and v2: all passed.
- Actual campaign.ts smoke: 108 commands, 212 checks, zero failures. Invalid creation leaves no save. Rejected source update/upgrade and blank destinations preserve exact bytes. Valid update preserves unrelated bytes; player suffixes and exact GM reload pass. Stale requests reject unchanged. Valid v1 upgrade is prefix-only.
- Evidence: [validation](../evidence/fix-0057/validation.json), [command smoke and retained harness source](../evidence/fix-0057/command-smoke.json). Runnable throwaway harness and synthetic fixtures removed. These checks ran on the same owner bytes before commit.

## Findings and limits

Consumed [review-0054](../reviews/review-review-0054.md). Resolved: P-012. Unresolved selected findings: none. The demonstrated pre-fix review proof was accepted as ground truth and was not rerun unchanged. P-011 positive multiline cases remain covered.

Known TypeScript/LSP prerequisites were not retried. Synthetic saves only; no live GM conversation or visual proof. No services or auxiliary agents launched. Commit skipped only bundle-versions to avoid unrelated global version changes. No merge, rebase, push, tracker completion or new formal review. Parent owns independent acceptance, acknowledgement, main closure and fix-complete-0058.

## Canonical records

Inputs: events/fix-start-0056.yaml, events/review-0054.yaml, events/review-complete-0055.yaml, events/fix-0051.yaml and artifacts/snapshots/pr-draft-fix-0051.md. Output: events/fix-0057.yaml and artifacts/snapshots/pr-draft-fix-0057.md. Workflow metadata is published only in the designated publication checkout.

## Retained source-bound review and implementation history

Every earlier receipt and artifact remains immutable. Earlier FAILURE verdicts bind only their original source.

| Receipt | Phase | Outcome | Source commit |
|---|---|---|---|
| [implementation-0002](../../events/implementation-0002.yaml) | implementation | completed | 0e94094fd2a33de6396b4954f08f3f1ef0a550cc |
| [review-0005](../../events/review-0005.yaml) | review | FAILURE | 0e94094fd2a33de6396b4954f08f3f1ef0a550cc |
| [fix-0008](../../events/fix-0008.yaml) | fix | completed | 964fd6f25026b5f2ab55fca4a726d2ef1566157a |
| [review-0011](../../events/review-0011.yaml) | review | FAILURE | 964fd6f25026b5f2ab55fca4a726d2ef1566157a |
| [fix-0014](../../events/fix-0014.yaml) | fix | completed | a0d1887d776ebf1550754913a1de6507c1db1d07 |
| [review-0017](../../events/review-0017.yaml) | review | FAILURE | a0d1887d776ebf1550754913a1de6507c1db1d07 |
| [fix-0020](../../events/fix-0020.yaml) | fix | completed | a8c8b7e38483706ed8cc92a875f87a090cf512c0 |
| [review-0023](../../events/review-0023.yaml) | review | FAILURE | a8c8b7e38483706ed8cc92a875f87a090cf512c0 |
| [fix-0026](../../events/fix-0026.yaml) | fix | completed | 57285f1ff17ff58c3a9cd7510c29555a739317b1 |
| [review-0029](../../events/review-0029.yaml) | review | FAILURE | 57285f1ff17ff58c3a9cd7510c29555a739317b1 |
| [fix-0032](../../events/fix-0032.yaml) | fix | completed | 74d9c5436d8721822581cf75bdc4aa932ee9faee |
| [review-0035](../../events/review-0035.yaml) | review | FAILURE | 74d9c5436d8721822581cf75bdc4aa932ee9faee |
| [fix-0038](../../events/fix-0038.yaml) | fix | completed | 86b0bff21b164d97bdc497cdc9a3bce0b4b93131 |
| [review-0041](../../events/review-0041.yaml) | review | FAILURE | 86b0bff21b164d97bdc497cdc9a3bce0b4b93131 |
| [fix-0044](../../events/fix-0044.yaml) | fix | completed | e0e53b94782c13505889f30af46f271d3ed6801a |
| [review-0047](../../events/review-0047.yaml) | review | FAILURE | e0e53b94782c13505889f30af46f271d3ed6801a |
| [fix-0051](../../events/fix-0051.yaml) | fix | completed | 349089c7727fadb01a23a5e5497a74f311981a2c |
| [review-0054](../../events/review-0054.yaml) | review | FAILURE | 349089c7727fadb01a23a5e5497a74f311981a2c |

Previous full feature context: [fix-0051 snapshot](pr-draft-fix-0051.md). Latest reviewer verdict: [review-0054 FAILURE](../reviews/review-review-0054.md), before this fix. A fresh independent review is required.

