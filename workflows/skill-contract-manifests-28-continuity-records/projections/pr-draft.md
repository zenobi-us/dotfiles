---
receipt_id: fix-0026
schemaVersion: worktree-pr-draft/v1
source_commit: a066cfaf0f4fcca630fc390b16382de1fa22c205
source_tree: eddc58537bbf2ef5d5bf08d72d8b206d86dc7421
title: Continuity record launch fix
type: Report
workflow_id: skill-contract-manifests-28-continuity-records
---

# Continuity record launch fix

## Result

Resolve Standards-1 and SPEC-1 from review-0023. Explicit Bun command guidance and all three real regression subprocess launchers now use --install=fallback. No domain behavior, schema, import, or executable-mode change.

## Source

Branch: resolution/skill-contract-manifests-28-continuity-records-final-launch. Base: master. Commit: a066cfaf0f4fcca630fc390b16382de1fa22c205. Tree: eddc58537bbf2ef5d5bf08d72d8b206d86dc7421. Source is committed and clean. No integration or push.

## Full acceptance coverage

| Criterion | Delivered behavior and exercised evidence |
| --- | --- |
| 1. Trace review, promise and approval boundaries | Existing owner guidance and schemas retain chronology, finding evidence, verdict, reader/character knowledge, and separate approval. Isolated commands read all three families, record review and promise, and refuse approval without matching caller attestation. |
| 2. Owner contracts, validation and compatibility | Three owner-local v1 schemas and independent declarations remain unchanged. Public validate and all three resolve operations pass. Story prose, facets and workspace formats remain with story-architect, character-designer and narrative-session-recorder. No competing owner identity or historical format was introduced. |
| 3. Preserve chronology, evidence, narrative, verdict and authority | Fixture Ava dies on 2040-01-01, then speaks on 2040-01-02 without an exception. Critical open finding yields FAIL. Suggested recording explanation leaves story bytes unchanged. A fixture-only story-owner approval changes only the later appearance to a recording; dates remain unchanged. Recording the approved change leaves the original FAIL review and authored source bytes unchanged. |
| 4. Real review, authorised update and refused conversion | Actual corrected owner commands run in an unrelated temporary workspace. Review and promise creation verify checksums. Separate approval refusal, successful approved recording, stale and foreign-family evidence refusal, unsafe identity, false PASS, overwrite, upgrade and conversion refusal preserve prior bytes. Raw 9007199254740993 and -0 survive read and record exactly. Fixtures removed. |
| 5. Independent produced and accepted declarations | Public validator accepts contracts.json; public resolver resolves continuity-review/v1, promise-reveal-record/v1 and continuity-approved-change/v1. Declarations and authoritative schemas remain owner-local and unchanged. |
| 6. Owning guidance and examples | references/records.md now consistently uses mise exec -- bun --install=fallback. Existing example structures and prose/opaque exemptions remain unchanged. Corrected documented command forms ran against isolated fixtures. |

## Changes

- **Changed path:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper/references/records.md
- **Changed path:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper/scripts/records.test.ts
- **Changed path:** mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json
- **Changed path:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

Only normal commit hooks changed version metadata: writing 0.1.15 to 0.1.16. Agent-core 0.1.49, platform 0.1.4, all plugin entries and non-version fields are unchanged.

## Actual verification

- **Regressions:** mise exec -- bun test <owner>/scripts/records.test.ts; 3 pass, 0 fail, 82 assertions. All existing behavioral regressions remain.
- **CLI smoke:** 27 actual operations after regression, including fixture source-owner editing and four public manifest operations. Exact argv, cwd, output and exit codes are in ../evidence/fix-0026/cli-checks.json.
- **Evidence snapshots:** ../evidence/fix-0026/fixture-snapshots.json contains semantic review, approved correction, raw JSON snapshots and file checksums.
- **Source binding:** ../evidence/fix-0026/source-binding.json binds committed source to the exercised runtime file checksums. Checks ran before commit; runtime files remain unchanged.
- **Dependency state:** ignored node_modules stays present, empty and on inode 27712542. Router mode remains 0644. No dependency install into, rename, removal, configuration change or error suppression.

## Review history and findings

Retain implementation-0002, review-0005, fix-0008 and review-0011 history. source-candidate-approved-0021 authorises the exact restored candidate; review-0023 is immutable FAILURE on 8d35c7bf11693d09f5063089bae01ac58a3b3cd6 / 6596bb06ae6fcf9ff8e6788768c49bed26214978. fix-start-0025 authorises this new independent fixer. Standards-1 and SPEC-1 are resolved by this fix; no unresolved consumed findings. Prior verdicts are not transferred to the new source.

## Limits and handoff

No supported historical structured input or upgrade exists. No build, lint, formatter, static typecheck or independent review ran. No source-text test was added. Fresh exact-source review remains required. Parent owns tracker, manifest, projections, phase completion, integration, push and workspace cleanup. No unresolved implementation questions.

Owned process shutdown is pending, not confirmed. Broker PID 2757617, boot 5991de78-8389-4819-a4c0-3afc5e717e55, start ticks 48790421, run 5c49981f-ae64-41d2-9bf2-4c44a4733da7 remains reported in ../evidence/fix-0026/resources.json. No raw signals were sent. Parent must close the child normally and verify current identities.
