---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: fix-complete-0015
source_commit: a0d1887d776ebf1550754913a1de6507c1db1d07
source_tree: 098c6f500f5ea432ace3b0ad01d5dfed0176f467
---
# Campaign persistence — fix attempt 2

## Ticket and problem

Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md. Specification: tracker/initiatives/skill-contract-manifests/index.md. The current failed review identifies metadata searches that interpret opaque narrative, ambiguous safety fields, and unsafe recovery guidance. No ADR applies.

## Implementation

- **S-002:** Read Adult Mode only from the unique visible header field. Compare it with adult_mode in INTERNAL_STATE SETTINGS. Narrative labels and other state subsections remain opaque.
- **R-001:** Check expected values at those selected ranges. Replace only the two values, from the later range first. Preserve misleading earlier GM notes and every unrelated byte.
- **P-005:** Require one visible Lines and one visible Veils field within Safety Settings. Reject duplicate-producing writes before persistence. Labels in unrelated lore remain opaque.
- **P-004:** Preserve corrupt saves. Keep recovered sections in private local drafts. Limit player responses to independently validated public recap and public questions. Exclude hidden state and unvalidated sections.

Produced v2 and accepted v1/v2 declarations, lossless upgrade ownership, installed runtime lookup and all earlier fixes remain unchanged.

## Changed files

All paths are under mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/:

- **Owner code:** scripts/campaign-owner.ts.
- **Command regressions:** scripts/campaign.test.ts.
- **Guidance:** session-management.md.
- **Release notes:** CHANGELOG.md.

Source commits: eb4bd735 (metadata and regressions); a0d1887d (guidance and changelog). Final source: a0d1887d776ebf1550754913a1de6507c1db1d07; tree 098c6f500f5ea432ace3b0ad01d5dfed0176f467.

## Final validation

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
- **Current fix:** [fix-start-0013](../events/fix-start-0013.yaml) → [fix-0014](../events/fix-0014.yaml). All prior receipts, reviews and snapshots remain unchanged.

## Findings and status

State: FIXED. Resolution claims: S-002, R-001, P-005, P-004, supported by this fix's evidence. Unresolved IDs: none. Current-source independent review verdict: null. Historical FAILURE verdicts remain bound to their original sources. No current SUCCESS is claimed.

Parent acknowledged [fix-0014](../events/fix-0014.yaml) and recorded [fix-complete-0015](../events/fix-complete-0015.yaml). The [50-command parent smoke](../artifacts/evidence/parent-fix-smoke-0015.json) confirms v1/v2 field boundaries, rejected-byte preservation and malformed-save privacy on this exact source. Main fixer and both auxiliary sessions are closed; owned-process shutdown is confirmed. No merge, rebase, push, claim transfer or ticket completion occurred. Ticket remains claimed. No open implementation questions. Fresh independent review is required before integration.

## Canonical references

[Implementation receipt](../events/implementation-0002.yaml). Current snapshot: artifacts/snapshots/pr-draft-fix-0014.md. Generated views: projections/pr-draft.md, projections/implementation-log.md, projections/latest-status.yaml and manifest.yaml.
