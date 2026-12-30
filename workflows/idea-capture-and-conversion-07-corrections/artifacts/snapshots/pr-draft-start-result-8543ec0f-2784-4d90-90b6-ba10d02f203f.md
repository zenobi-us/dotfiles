# Correct converted ideas without losing valid coverage

## Ticket and problem

Ticket: [idea-capture-and-conversion-07-corrections](../../../../tracker/tickets/idea-capture-and-conversion-07-corrections.md).
Specification: [idea capture and conversion](../../../../tracker/initiatives/idea-capture-and-conversion/index.md).

Approved accuracy corrections must preserve valid planning coverage. Changed meaning or questioned coverage must reopen only affected concepts. Destination implementation progress must not determine idea completion.

## Implementation

- Analyze original and confirmed intent before recommending correction or a new idea. New intent recommends a separate idea without capture.
- Persist scoped correction proposals. Require a new current user answer to the exact saved question before checklist changes. Reject stale or reused authority.
- Preserve stable IDs, original user text, research, interviews, valid links, unknown metadata, comments and authored content.
- Use one shared current-meaning authority. Approved accuracy equivalence preserves grilling and coverage. Changed meaning or questioned coverage gets a fresh revision, even with identical wording or a wording round trip.
- Reopen only affected clarification labels and confirmations. Keep unaffected interviews and mappings valid.
- Use current public read/list/status/count projections and the universal all-current-concept gate before conversion writes, including partial conversion.
- Add coverage/v2 requirement-content proof that excludes only destination work_status. Preserve exact-byte publication and meaningful requirement freshness. Read historical v1 without rewrite; safely upgrade only selected mutable ideas and retain prior proposal bytes.
- Keep correction playbooks and public CLI operations independent of applications, displays, multiplexers and /to-tickets. Reject immutable/evidence upgrade targets and ancestor aliases through the existing tracker guard convention.

Source branch: feature/idea-capture-and-conversion-07-corrections.
Base master: 12493704aaa9b3bf8a23b1bf8f09ebf6c1aa9320.
Final source: b185f0d721f1e6177425e6ad079eb9aae90da6b1.
Final tree: 764ec8b810be2dd4f05194bc61cb312240d2981e.

## Changed files

Exact source hashes and the26 unique paths are in [changed-files-final.json](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/changed-files-final.json).

- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/references/corrections.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/grilling/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/corrections-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/coverage-upgrade.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/coverage-v2.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/corrections.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/coverage.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/grilling.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/corrections.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage-upgrade.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/destinations.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/grilling.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/grilling.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/idea-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-spec/contracts.json`

## Validation

| Check | Observed result | Source binding |
|---|---|---|
| Complete correction and selected-upgrade edges | 8 passed; protected-path test exercises5 variants | Final guarded source |
| Owner/capture/grilling/to-spec contracts | 4 passed | Final guarded source |
| Fresh real activation and genuine-record proof | 3 scripts passed | Final guarded source; no answer replay |
| Ordinary idea, grilling and research callers | 26 passed | Earlier01c6d07787; unchanged core bytes are recorded |
| Production typing | Exit2; exactly3 inherited preintegration.ts diagnostics | Final guarded bytes |
| Changed modules plus caller-test typing | Exit2; same3 plus2 inherited grilling-test diagnostics | Final guarded source; output byte-equal to retained scoped baseline |

No new diagnostic appeared. Nonzero typing checks are not successful validation. No whole-repository suite or inherited full legacy-records file is declared green.

## Real acceptance

The genuine initiative fixture followed this sequence:

1. Done2/2 initially.
2. Genuine approved accuracy correction: done2/2, original grilling and coverage remain valid.
3. Genuine retention-only coverage challenge with identical wording: open1/2; reopening remains valid.
4. New genuine retention interview and explicit conclusion confirmation: still open1/2; an old destination link does not restore coverage.
5. Explicit /to-spec and genuine current coverage confirmation: still pending while publication is required.
6. Observed local fixture commit and fresh read/list/status: done2/2 restored.

The original sentence, research, both old interviews and the initiative bytes match the sealed archive. Only retention received a new interview. The current answer remains verbatim, including its original spelling. No destination specification changed. A labelled topic-search counterexample recommended a new idea without capture.

The fixture is local-only. No upstream push occurred. Complete original, pre-commit and final fixture archives retain Git metadata and modes outside the source tree.

## Review history and remaining findings

Final implementation-local Standards and Spec reviews cover b185f0d721f1e6177425e6ad079eb9aae90da6b1. Both used verified selected models, owner-validated result transports, confirmed owned-process shutdown and acknowledgements.

Standards: PASS with two non-blocking heuristics: possible Feature Envy in consent-source traversal and possible duplicated frontmatter readers. No hard violation.
Spec: PASS with no findings.

The immutable local review retains both reports separately. This is not an independent worktree review verdict. No independent phase review has run. No formal review finding was resolved or silently removed in this implementation phase.

## Merge and scope status

Implementation is committed locally. It is not integrated or pushed. The ticket is not completed. The source worktree and the phase worker pane remain for caller validation and closure.

No earlier-ticket source work, generated-ticket implementation, goal reset, phase recursion, worktree behavior change, tracker migration or route rewrite occurred. Canonical prerequisites and initiative membership remain unchanged. Current-base integration compatibility remains the caller's later check.

## Evidence

- [Phase start](../../events/start-0001.yaml)
- [Implementation result](../../events/start-result-8543ec0f-2784-4d90-90b6-ba10d02f203f.yaml)
- [Full implementation summary](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/implementation-summary-final.json)
- [Passing checks](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/validation-results-final.json)
- [Nonpassing baseline evidence](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/nonpassing-checks-final.json)
- [Genuine acceptance report](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/real-acceptance-final-report.json)
- [Final local review](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/local-review-final.md)
- [Evidence manifest](../evidence/8543ec0f-2784-4d90-90b6-ba10d02f203f/evidence-manifest.json)
