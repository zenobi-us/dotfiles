---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-24-learning-records
receipt_id: implementation-0002
source_commit: 4f5f8715a45208905dd069bb92f5576acecd6b89
source_tree: 9e1e5de276a44ff6c988dfa3c1072cc162ef8071
---
# Adopt contracts in learning workspace records

## Ticket summary

Implement `tracker/tickets/skill-contract-manifests-24-learning-records.md` under `tracker/initiatives/skill-contract-manifests/index.md`.
Teach owns mission, resources, glossary, and numbered learning records.

## Problem

The original skill had prose templates but no owning workspace command, manifest, or guarded conversion path.
The approved owner-request-7 identified these boundaries. Teach source did not change between its cited commit `32f03b1de98d9a5de018ab21106e22fbc6395c65` and implementation baseline `1871e4cf2a16bbe9845eeebeec137868a7196426`.

## Implementation

- **Contract support:** Produce four explicit v2 record families. Accept those records and four documented unversioned v1 detector shapes. Explicit v1 labels are unsupported; historical evidence did not establish such a producer.
- **Owning commands:** Add create, read-only resume, append, targeted body revision, and explicitly selected bulk conversion. Use shared safeUpgrade and bulkUpgrade before authorized mutation. Require learner confirmation for mission changes. Retain learning history through append-only supersession notes.
- **Preservation:** Keep unknown YAML, comments, body bytes, learner choices, explanations, and opaque assets. Compare authored metadata meaning as well as bytes. Refuse unknown explicit versions, overlapping legacy shapes, unsafe envelopes, immutable content, invalid requests, and invalid destinations without writes.
- **Guidance:** Update the four format examples, owning workflow, compatibility guide, inventory, and changelog. Lessons, reference HTML, CSS/JS assets, and ordinary notes keep their existing external or prose formats.
- **Required hook metadata:** Repository commit hooks advanced only the matt-pocock bundle version from 0.1.24 to 0.1.26 in its plugin and marketplace entry. No shared owner code changed.

## Source

Branch: `feature/skill-contract-manifests-24-learning-records`. Base: `master`.
Source commits: `4b7a7a21e600265ec14a027158aa0e8a2cbf194d`, then `4f5f8715a45208905dd069bb92f5576acecd6b89`.
Final tree: `9e1e5de276a44ff6c988dfa3c1072cc162ef8071`. The source was clean after the final commit.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/GLOSSARY-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/LEARNING-RECORD-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/MISSION-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/RESOURCES-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/WORKSPACE-CONTRACTS.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/contracts/records.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/contracts/upgrade.txt`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts`

## Validation

| Check | Actual result |
| --- | --- |
| Public contract operations | Manifest validation and all eight declarations resolved |
| Owning CLI matrix | 78 public/owning invocations; all persisted-value and refusal assertions passed |
| Owning regression suite | Two tests passed: mixed-newline metadata preservation and overlapping-detector refusal |
| Scoped TypeScript | Passed with isolated compiler dependencies; no source dependency files added |
| Refusal digests | Five final-source cases retained identical before/after SHA-256 values |
| Outside caller | Create and resume passed outside the repository |

The matrix exercised all four current and historical shapes, creation numbering, read-only resume, confirmed updates, targeted revisions, bulk partial outcomes, current no-op conversion, invalid UTF-8, links, CRLF and mixed line endings, immutable history, and opaque bytes.

Development failures remain in the evidence. Initial runs exposed subprocess input handling and a learning-directory check. A later fixture used text output that appended a newline; fixtures and creation now use raw mq output. The first 76-case matrix passed, but a separate overlap probe then exposed priority-based legacy detection. The final commit evaluates every detector and the 78-case matrix includes that refusal. Initial typechecking lacked ambient type packages; an isolated compiler environment resolved it. Its exact inputs are retained.

## Review history

No independent review ran in this implementation session. Latest reviewer verdict: FAILURE; see Review attempt 1 below.
Resolved findings: no formal review findings existed. The implementation regression failures described above were fixed.
Remaining findings: STD-01 and SPEC-01 from review-0005; full findings remain in the immutable review.

## Coordination and merge status

The scoped reassessment remained inventory-incomplete because of unrelated stale linked tickets and malformed historical PI goal events. This ticket had no competing reservation. The assigned parent pane was `t33d`; this child is `t33j`, run `29ad3191-d09c-41a5-8e78-2aa609fd0c16`.
The only reported file overlap concerned retained recovery work in marketplace metadata. This implementation changed only the matt-pocock version entry; preserve other bundle entries during integration. Campaign work and all unrelated records remain unchanged.
No merge, base push, ticket completion, or fresh review ran.

## Open questions

None for this implementation. Unsupported or decision-dependent artifacts remain byte-preserved and require an explicit owner decision.

## Receipts and immutable outputs

- [Consumed start receipt](../events/start-0001.yaml)
- [Implementation result](../events/implementation-0002.yaml)
- Canonical ticket: `tracker/tickets/skill-contract-manifests-24-learning-records.md`
- Canonical initiative: `tracker/initiatives/skill-contract-manifests/index.md`
- Approved source assessment: `workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json`; its byte-identical retained copy is linked below.

- [precommit-smoke-01.log](../artifacts/evidence/implementation-0002/precommit-smoke-01.log)
- [precommit-smoke-02.log](../artifacts/evidence/implementation-0002/precommit-smoke-02.log)
- [precommit-smoke-03.log](../artifacts/evidence/implementation-0002/precommit-smoke-03.log)
- [precommit-mixed-newline.log](../artifacts/evidence/implementation-0002/precommit-mixed-newline.log)
- [source-commit.log](../artifacts/evidence/implementation-0002/source-commit.log)
- [coordination.json](../artifacts/evidence/implementation-0002/coordination.json)
- [child-run.json](../artifacts/evidence/implementation-0002/child-run.json)
- [child-resources-observed.json](../artifacts/evidence/implementation-0002/child-resources-observed.json)
- [approved-owner-assessment.json](../artifacts/evidence/implementation-0002/approved-owner-assessment.json)
- [owning-regression.log](../artifacts/evidence/implementation-0002/owning-regression.log)
- [typecheck.log](../artifacts/evidence/implementation-0002/typecheck.log)
- [refusal-byte-equality.json](../artifacts/evidence/implementation-0002/refusal-byte-equality.json)
- [pre-fix-detector-ambiguity.json](../artifacts/evidence/implementation-0002/pre-fix-detector-ambiguity.json)
- [source-4b7a7a21-smoke.log](../artifacts/evidence/implementation-0002/source-4b7a7a21-smoke.log)
- [source-fix-commit.log](../artifacts/evidence/implementation-0002/source-fix-commit.log)
- [owning-regression-final.log](../artifacts/evidence/implementation-0002/owning-regression-final.log)
- [typecheck-final.log](../artifacts/evidence/implementation-0002/typecheck-final.log)
- [refusal-byte-equality-final.json](../artifacts/evidence/implementation-0002/refusal-byte-equality-final.json)
- [outside-caller.json](../artifacts/evidence/implementation-0002/outside-caller.json)
- [typecheck-config.json](../artifacts/evidence/implementation-0002/typecheck-config.json)
- [typecheck-dependencies.json](../artifacts/evidence/implementation-0002/typecheck-dependencies.json)
- [owning-smoke-final.log](../artifacts/evidence/implementation-0002/owning-smoke-final.log)
- [owning-smoke.py](../artifacts/evidence/implementation-0002/owning-smoke.py)

## Review attempt 1

Verdict: FAILURE. Reviewed source: `4f5f8715a45208905dd069bb92f5576acecd6b89`. Open findings: `STD-01`, `SPEC-01`.

[Immutable review](../artifacts/reviews/review-review-0005.md). [Review result](../events/review-0005.yaml). [Parent completion](../events/review-complete-0006.yaml).

Source remains unchanged. Fix is required before a new review. No merge or push occurred.
