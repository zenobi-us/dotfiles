# Convert an idea into an initiative

## Ticket and problem

Ticket: tracker/tickets/idea-capture-and-conversion-05-to-spec.md. Initiative: tracker/initiatives/idea-capture-and-conversion/index.md.

Ideas need explicit conversion into planned work. Related links, old confirmations, and manual checkboxes must not imply coverage.

## Implementation

The tracker owns current-meaning coverage for initiatives and tickets. Conversion requires completed grilling and resolved clarifications for every concept. The to-spec playbook accepts canonical ideas and preserves ordinary inputs. Destination writes preserve specification content, discussion, and children. Candidate membership and dependencies validate before persistence. Coverage requires a saved proposal, a genuine user answer, current destination proof, and actual publication.

## Source

Branch: feature/idea-capture-and-conversion-05-to-spec. Base: master. Commit: 4a69f862e628a0185bec420be1d1619d237adbb6. Tree: 73a65cbf2b774b7c72bf223c5f52c8d6ea132445.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/coverage-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/coverage.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/destinations.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/grilling.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-markdown.mq`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-migration.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-spec/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-spec/how-to-publish-a-spec.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-spec/references/idea-conversion.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-spec/SKILL.md`

## Validation

- 126 tests passed in nine focused files, including all six inherited anchors and new coverage/dependency cases. Each file ran unfiltered.
- The unfiltered records caller file has 41 passes and one failure: legacy ticket stamping preserves fields and initiative spec consolidation is separate.
- The actual records CLI module build and both owner contract manifests pass.
- The scoped typecheck reports three diagnostics in unchanged worktree/scripts/preintegration.ts. It is not green.
- The real isolated conversion retained genuine coverage approval, preserved discussion and a child, and returned done with 2/2 coverage. Fresh final-source public reads and done-filtered lists passed without muxer environment variables. Fixture publication is local-only.

## Review history

Implementation-local Standards and Spec both pass on the final source. Earlier local findings were fixed and independently re-reviewed. See artifacts/evidence/start-0001/local-review-aggregate-05.md. No independent worktree review has run. Latest formal reviewer verdict: none.

## Remaining blocker

The required unfiltered records caller check remains failed. No unrelated migration repair or baseline waiver is authorized. The implementation phase is blocked rather than completed. See artifacts/evidence/start-0001/final-records.test-15.log and the final verification limitations.

## Merge and publication

No product-origin push, merge, ticket completion, or source removal occurred. The source and live fixture remain preserved. The dispatcher owns the next workflow decision.

## Evidence

- events/start-0001.yaml
- events/start-result-49f5433b-026c-4e7f-87ce-b643faa3d142.yaml
- artifacts/evidence/start-0001/final-check-results-15.json
- artifacts/evidence/start-0001/final-source-binding-15.json
- artifacts/evidence/start-0001/candidate-real-report-01.json
- artifacts/evidence/start-0001/candidate-pressure-report-01.json
- artifacts/evidence/start-0001/baseline-recovery-report-03.json
