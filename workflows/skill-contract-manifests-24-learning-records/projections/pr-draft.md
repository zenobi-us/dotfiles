---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-24-learning-records
receipt_id: fix-0020
source_commit: b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9
source_tree: c5d7a65fdb97293c97621a9f3e9451f2a60ca6b1
---

# Teach physical parent ownership fix

## Ticket and problem

Ticket: [Adopt contracts in learning workspace records](../../../../tracker/tickets/skill-contract-manifests-24-learning-records.md).
Initiative: [Skill contract manifests](../../../../tracker/initiatives/skill-contract-manifests/index.md).

STD-03 allowed append and upgrade to reach unrelated nested records through a symlinked learning-records directory. Creation already refused this alias. The reported independent CLI failure is the reproduction evidence; this phase did not repeat the faulty-source probe.

## Implementation

The owning contained() boundary now requires the resolved parent to equal the declared parent after workspace-root normalization. Append, revision, and bulk selection share this check. Existing lexical ownership and realpath containment checks remain. The shared upgrade engine is unchanged.

The new owning CLI regression checks inside and outside parent aliases, creation consistency, exact refusal bytes, caller-state preservation, and successful direct conversion and append through a normalized workspace-root alias. All six earlier tests remain.

## Source and changed files

Commit: `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9`. Tree: `c5d7a65fdb97293c97621a9f3e9451f2a60ca6b1`.
Branch: `feature/skill-contract-manifests-24-learning-records`. Base: `master`.

- **Changed path:** `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/CHANGELOG.md`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/WORKSPACE-CONTRACTS.md`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts`

The required commit hook advanced only matt-pocock plugin and marketplace version entries to 0.1.31. No other bundle entry changed. Source is committed and clean. Workflow and evidence writes remain in the designated publication checkout, outside source.

## Validation

- **Owning suite:** Seven tests passed, zero failed, 100 assertions, 204.49 seconds. [Full log](../evidence/fix-0020/workspace-tests.log).
- **Public manifest validation:** All declared definitions and upgrade procedures resolved. [Full log](../evidence/fix-0020/manifest-validation.log).
- **Actual owning CLI:** Eight scenarios passed. Inside and outside parent aliases each refused upgrade, append, and creation with exit 1. Targets remained byte-identical. Direct upgrade and append through a workspace-root alias exited 0 and retained authored metadata and explanation bytes. Caller files and stale mq.lock remained unchanged. [Full log](../evidence/fix-0020/owning-smoke.log).
- **Source binding:** [Exact argv, cwd, exits and source hashes](../evidence/fix-0020/validation-results.json). [Final clean source](../evidence/fix-0020/source-final.json).

The retained suite also covers root records, historical titles, structural ambiguity refusal, mixed line endings, unknown metadata, caller lock isolation, nested discovery and direct numbering. No unrelated repository-wide check ran. Temporary fixtures were removed. No service was launched.

## Implementation and fix history

- **Initial implementation:** [implementation-0002](../../events/implementation-0002.yaml), [draft](pr-draft-implementation-0002.md).
- **First fix:** [fix-0008](../../events/fix-0008.yaml), [draft](pr-draft-fix-0008.md). STD-01 and SPEC-01 resolved.
- **Second fix:** [fix-0014](../../events/fix-0014.yaml), [draft](pr-draft-fix-0014.md). STD-02 and SPEC-02 resolved.
- **Current fix:** [fix-0020](../../events/fix-0020.yaml), parent [fix-start-0019](../../events/fix-start-0019.yaml). Consumes review-0017; STD-03 resolved. No unresolved selected finding remains.

## Review history

| Review | Exact reviewed source | Verdict | Immutable findings |
|---|---|---|---|
| [review-0005](../../events/review-0005.yaml) | 4f5f8715a45208905dd069bb92f5576acecd6b89 | FAILURE | [Findings](../reviews/review-review-0005.md) |
| [review-0011](../../events/review-0011.yaml) | 18abf6d247f6919195120af440d0bc5c8c5a9606 | FAILURE | [Findings](../reviews/review-review-0011.md) |
| [review-0017](../../events/review-0017.yaml) | e589d890c6a108e04a15a6c076a375826bf3afd6 | FAILURE | [Findings](../reviews/review-review-0017.md) |

Latest reviewer verdict: FAILURE on the prior source. It is stale for this changed source. No SUCCESS verdict exists for the new commit. Immutable findings and historical receipt bytes remain unchanged and single-copy.

## Open questions and merge status

No open question remains for STD-03. Fresh independent review is required. Parent validation, acknowledgement, child closure, and fix-complete-0021 remain parent operations. No review, merge, push, claim change, ticket completion, reset, or rebase occurred. The generic inspector reports unknown ownership for the active parent start; this is its explicitly assigned fresh child, not a takeover.

## Canonical outputs

- **Result:** events/fix-0020.yaml.
- **Snapshot:** artifacts/snapshots/pr-draft-fix-0020.md.
- **Views:** manifest.yaml, projections/pr-draft.md, projections/implementation-log.md, projections/latest-status.yaml.
- **Evidence:** artifacts/evidence/fix-0020/.

## Parent completion of fix-0020

[fix-complete-0021](../events/fix-complete-0021.yaml) records validated source, immutable artifact checks, parent owning smoke, delivered-result verification, child closure and confirmed process shutdown. [Parent owning smoke](../artifacts/evidence/fix-0020/parent-smoke-0021.json). Fresh independent review must cover this new source.

## Review attempt 4

Verdict: SUCCESS. Reviewed source: `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9`. Standards and Spec have no blockers. All five earlier findings are resolved.

[Immutable review](../artifacts/reviews/review-review-0023.md). [Review result](../events/review-0023.yaml). [Parent completion](../events/review-complete-0024.yaml).

Source remains unchanged and clean. Integration is the next phase; this review did not merge or push source or complete the ticket.

## Finish

Reviewed source `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9` passed independent Standards and Spec review. Squash integration `971b325182bfb03b8b40a97fcc9f8b6812afe97d` was validated in its isolated candidate and published to `origin/master`. The canonical ticket is completed and published in `bb31b4d0ef1771f579f0129fda7a3b08bed2381f`.

Candidate pre-merge hooks, owning regressions, public manifest validation and real create/resume/append/historical-upgrade/refused-alias operations passed. Authored history, refused targets, caller lock and the developer catalogue entry remained intact.

Only the recorded source and candidate branches/workspaces were removed; no cleanup refusals remain. The squash reviewed-source retention ref remains. Unrelated dirty settings and Herdr files retain their original bytes.

[Terminal finish receipt](../events/finish-0031.yaml). [Candidate plan](../artifacts/snapshots/integration-plan-finish-0025.json). [Integration evidence](../artifacts/evidence/finish-0025/integration-apply.json). [Tracker publication](../artifacts/evidence/finish-0025/tracker-publication.json). [Cleanup verification](../artifacts/evidence/finish-0025/cleanup-verification.json).
