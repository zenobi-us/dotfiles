---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: review-complete-0018
source_commit: a0d1887d776ebf1550754913a1de6507c1db1d07
source_tree: 098c6f500f5ea432ace3b0ad01d5dfed0176f467
---
# Campaign persistence

## Ticket and problem

Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md. Specification: tracker/initiatives/skill-contract-manifests/index.md. The owner delivers structured v2 saves with historical v1 input. Independent review review-0017 covers the complete owner diff and leaves three current blockers. No ADR applies.

## Latest fix implementation

- **S-002:** Read Adult Mode only from the unique visible header field. Compare it with adult_mode in INTERNAL_STATE SETTINGS. Narrative labels and other state subsections remain opaque.
- **R-001:** Check expected values at those selected ranges. Replace only the two values, from the later range first. Preserve misleading earlier GM notes and every unrelated byte.
- **P-005:** Require one visible Lines and one visible Veils field within Safety Settings. Reject duplicate-producing writes before persistence. Labels in unrelated lore remain opaque.
- **P-004:** Preserve corrupt saves. Keep recovered sections in private local drafts. Limit player responses to independently validated public recap and public questions. Exclude hidden state and unvalidated sections.

Produced v2 and accepted v1/v2 declarations, lossless upgrade ownership, installed runtime lookup and all earlier fixes remain unchanged.

## Changed files

- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md

Latest fix source commits: eb4bd735 (metadata and regressions); a0d1887d (guidance and changelog). Final source: a0d1887d776ebf1550754913a1de6507c1db1d07; tree 098c6f500f5ea432ace3b0ad01d5dfed0176f467.

## Fix validation (historical)

- **Command suite:** 7 pass, 0 fail, 524 assertions. Scoped suite ran once after source changes and auxiliary checks, against the final committed target.
- **Manifest router:** Validation and public definition resolution for ttrpg-campaign/v1 and v2 pass. Production remains v2 only.
- **Real command probes:** Both versions pass create/read/update/upgrade, exact unrelated-byte preservation, selected adult-mode mutation, opaque adult/schema prose, title privacy, stale-write guards, duplicate Lines/Veils rejection and unknown/mixed/malformed rejection. Rejected reads have no stdout and preserve exact bytes.
- **Archive execution:** Actual package.ts verify/package and tar extraction outside the repository pass. Owning commands use the installed SKILL_CONTRACTS_ROOT. Missing, empty and relative runtime paths reject without rewriting saves.
- **Recovery walkthrough:** Synthetic malformed saves with private markers fail public and GM reads safely. A private draft validates through separate authorized creation. The corrupt source remains unchanged; the example player response contains only public questions. This is a guidance walkthrough, not automated live GM execution.
- **Auxiliary checks:** Fresh concurrent Standards and Spec source-only axes report no actionable findings. Both deliveries are acknowledged, terminals removed, and owned-process shutdown confirmed. This is not an authorized formal worktree review.
- **Limits:** Known unavailable TypeScript LSP was not retried. No static typecheck is claimed.

Full logs: [final validation](../artifacts/evidence/fix-0014/validation.json), [command probes](../artifacts/evidence/fix-0014/command-smoke.json), [auxiliary evidence](../artifacts/evidence/fix-0014/auxiliary.json).

## Review history

- **Original review:** [review-0005](../events/review-0005.yaml), FAILURE for 0e94094fd2a33de6396b4954f08f3f1ef0a550cc; [immutable artifact](../artifacts/reviews/review-review-0005.md), [completion](../events/review-complete-0006.yaml).
- **Prior fix:** [fix-0008](../events/fix-0008.yaml), [snapshot](../artifacts/snapshots/pr-draft-fix-0008.md), [completion](../events/fix-complete-0009.yaml).
- **Consumed review:** [review-0011](../events/review-0011.yaml), FAILURE for 964fd6f25026b5f2ab55fca4a726d2ef1566157a; [immutable artifact](../artifacts/reviews/review-review-0011.md), [completion](../events/review-complete-0012.yaml). It confirms S-001, P-001, P-002 and P-003 resolved on its source.
- **Current fix:** [fix-start-0013](../events/fix-start-0013.yaml) → [fix-0014](../events/fix-0014.yaml) → [completion](../events/fix-complete-0015.yaml). All prior receipts, reviews and snapshots remain unchanged.

## Findings and status

State: REVIEW_FAILED. Independent review review-0017 confirms all eight prior finding IDs resolved on this exact source. Current open IDs: S-003 (P2), P-006 (P1), P-007 (P2). Full findings are in the immutable review artifact. Historical receipts, artifacts and verdicts remain unchanged. No current SUCCESS is claimed.

Parent validated [review-0017](../events/review-0017.yaml) and recorded [review-complete-0018](../events/review-complete-0018.yaml), with [independent runtime evidence](../artifacts/evidence/parent-review-smoke-0018.json). Main and auxiliary reviewers are closed; owned-process shutdown is confirmed. Source is clean and unchanged. Ticket remains claimed. No source mutation, merge, rebase, push or ticket completion occurred. Fix the three current blockers before another independent review.

## Canonical references

[Implementation receipt](../events/implementation-0002.yaml). Current snapshot: artifacts/snapshots/pr-draft-fix-0014.md. Generated views: projections/pr-draft.md, projections/implementation-log.md, projections/latest-status.yaml and manifest.yaml.

## Independent review: review-0017

- **Verdict:** FAILURE at `a0d1887d776ebf1550754913a1de6507c1db1d07` on `2026-12-01T01:26:26.560Z`. [Artifact](../artifacts/reviews/review-review-0017.md) · [Result](../events/review-0017.yaml) · [Completion](../events/review-complete-0018.yaml).
- **Standards:** S-003 (P2). **Spec:** P-006 (P1), P-007 (P2). Full findings remain only in the immutable artifact.
- **Prior findings:** All eight IDs resolved on this exact source: S-001, P-001, P-002, P-003, S-002, R-001, P-005, P-004. Earlier artifacts and verdicts remain unchanged.
- **Validation:** 7 tests and 524 assertions pass; public manifest validation and v1/v2 resolution pass. The reviewer recorded 126 ordinary command observations plus 16 targeted boundary observations. [Eight-command parent smoke](../artifacts/evidence/parent-review-smoke-0018.json) passes creation, private/public reload and exact selected adult update. These passes do not remove the three current blockers.
- **Limits:** No static typecheck. Resume disclosure remains INFERENCE; no live GM response was exercised. Standards auxiliary commit metadata contains the tree hash; its original delivery is preserved, and the primary reviewer independently verified the source and reproduced S-003.
- **Lifecycle:** Delivery acknowledged; main and both auxiliary reviewer terminals closed; owned-process shutdown independently confirmed. Source remains clean and unchanged. Ticket verdict comment appended; held claim retained. No merge, rebase, push or ticket completion.
- **Next:** Fix the current usable FAILURE findings, then obtain a fresh independent review of the changed source.
