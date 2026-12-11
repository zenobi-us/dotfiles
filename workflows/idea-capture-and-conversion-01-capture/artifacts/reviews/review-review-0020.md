# Exact-source review: Capture and reopen an idea

Verdict: FAILURE. Timestamp: 2026-12-11T01:48:35.771Z.

## Scope and authority

Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md (local-markdown). Initiative: tracker/initiatives/idea-capture-and-conversion/index.md. Authoritative context checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.

Source worktree: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture. Source branch: feature/idea-capture-and-conversion-01-capture. Base branch: master. Source commit: 5615efd4f4319ff9799de32d872eea153171ef98. Source tree: cb9bcced9af997b619d006204406e8b4c4a00b4f. review_base_commit: 9be5a6189f06484da8f90c36dffc61f657bf184f.

Diff: `git diff 9be5a6189f06484da8f90c36dffc61f657bf184f...5615efd4f4319ff9799de32d872eea153171ef98`. Commits: 12489cab (original implementation), a0c482be (relationship metadata correction), 5615efd4 (public result correction). Review authority: events/review-start-0019.yaml, attempt 4, parent fix-complete-0018. Prior verdicts concern earlier source only.

### changed_scope

- bun.lock
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md
- mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/package.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/contracts.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/idea-v1.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/idea-schema.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts

### affected_contracts

- tracker-idea/v1
- tracker record validation and public records CLI
- shared-context-resolution/v1 idea and ideas resolution
- initiative-store route inheritance
- capturing-ideas skill
- Bun workspace dependencies and plugin registration

### integration_checks

- `mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`

## Standards

Standards: FAILURE. Reviewed 9be5a6189f06484da8f90c36dffc61f657bf184f...5615efd4f4319ff9799de32d872eea153171ef98.

STD-03 — medium — documented contract violation. File: mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts:70. The owning references/ideas.md requires approved wording/order updates to retain unknown concept metadata. The update spreads the entire submitted concept over the saved concept. Therefore a valid request containing the same id and corrected text, plus custom:null, replaces saved custom:{source:"authored"}. The schema permits that unknown property, so assertRecord does not reject it. The existing metadata test omits custom from the request and does not cover this overwrite. Root metadata and relationship corrections already restrict writable fields; concept corrections do not. Required correction: restrict concept correction input to id/text, or reject changes to unknown saved properties before writing. Preserve existing unknown properties verbatim. Add a regression case that supplies conflicting unknown metadata and confirms rejection without changed bytes, or preservation under the chosen contract. Verification command: mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts.

Coverage: inspected the complete changed record/resolver operations, schemas, manifests, capture instructions, tests, public records CLI, result validator, and shared human presenter. STD-01 change/dependency arrays, no-op updates, and observed publication fields are corrected. STD-02 canonical references reach the human presenter through references; machine results retain tracker-result/v2. Relationship selectors reject ambiguous, unmatched, and repeated selections before record writes. Reviewed retained capture/reopen proof without fabricating a session run. No additional actionable baseline smell found.

NO ADR rationale: the sole accepted ADR concerns Pi Ink device cleanup, not tracker records or idea routing. Validation was read-only static inspection. Parent owns integration checks; no tests or source mutations ran.

### Independent corroboration: STD-03

Blocking severity: medium. This permits loss of authored metadata during a wording correction and violates the preservation contract in references/ideas.md and the ticket's cross-session criterion. NO ADR applies: the indexed Pi Ink cleanup trust-boundary decision governs a different subsystem.

A public CLI reproduction created concept `keep` with `custom: {source: authored}`. An approved update retained its ID, corrected its text, and supplied `custom: null`. The public result passed validation and the saved concept lost the authored value. Evidence: review-review-0020-metadata-evidence.log. The root cause is scripts/ideas.ts:70, which merges the full submitted object over saved concept data. Restrict correction fields or reject unknown-property changes before writing. Preserve saved metadata. Add a public regression and run the integration check above.

## Spec

No blocking findings. Reviewed 9be5a6189f06484da8f90c36dffc61f657bf184f...5615efd4f4319ff9799de32d872eea153171ef98 against the authoritative publication ticket tracker/tickets/idea-capture-and-conversion-01-capture.md and its initiative.

Coverage: all 20 scoped files; capture instructions and public create/read/list/check/update routing; canonical idea schema and validation; repository identity; initiative-store routing independent of ticket adapters; existing route compatibility; path containment; exact original text; stable concept identities; separate suggestions; unresolved and multiple relationships; execution-field rejection; no implicit initialization, migration, claims, or workflow receipts.

SPEC-1: relationship updates use explicit operations, preserve omitted relationships and unknown metadata, and reject replacement arrays. Selectors reject ambiguous, unmatched, and repeated selections before record writes. Concept wording/reordering merges saved metadata by stable ID.

STD-01/STD-02 cross-check: inspected result producers, records.ts callers, and shared human presenter. Results carry tracker-result/v2, every idea reference, actual changed fields, empty dependency-edge arrays, and observed publication requirements. Read/list and unchanged updates report no write or publication. No commit or push is claimed.

Retained proof: inspected capture-session-evidence-implementation-0002.json for real capture and separate-session public read/list evidence. That evidence predates the final public-result correction; current result behavior was reviewed statically, not presented as fresh runtime proof.

NO ADR: the indexed Pi Ink cleanup trust-boundary ADR does not govern idea capture, tracker records, or resolver routing. Herdr, research, grilling, and conversion remain outside this ticket slice.

Validation limit: read-only source/spec review. No integration tests or new sessions were run; the parent owns integration verification.

The Spec axis found no blocking issue. The Standards finding remains blocking independently; this review does not merge or rerank the axes.

## Validation

- Declared public idea test command: exit 0; 14 tests, 196 assertions. All existing assertions remained unchanged. It exercised repository/shared/mixed routes, external-ticket and historical routes, invalid inputs, metadata preservation when omitted, ambiguous/unmatched/repeated relationship selections, human multi-record references, write results, and no-op/read/list non-mutation. Log: review-review-0020-validation.log.
- Scoped TypeScript: `mise exec -- bun mise/conf.d/devtools-agent/bundles/matt-pocock/node_modules/typescript/bin/tsc --noEmit -p /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/typecheck-config-implementation-0002.json`: exit 0. Log: review-review-0020-typecheck.log.
- Public metadata reproduction: `mise exec -- bun /tmp/idea-review4-metadata-repro.ts`: exit 0; observed the STD-03 overwrite. This is a bug reproduction, not a passing preservation check. Log: review-review-0020-metadata-evidence.log.
- Extra records/result validation/delivery boundary run: command used the three directly affected records.test.ts, validate-result.test.ts and delivery.test.ts files with --timeout 20000. The enclosing command reached its 60-second deadline before a test summary. Exit 124; not counted as passing. Log: review-review-0020-boundaries.log. Negative-fixture mq diagnostics alone are not test failures. Existing fixer evidence records 82 tests and 436 assertions passing on this exact source; this review does not claim a new successful boundary run. No whole suite ran.

### Retained real capture and later reopen

Inspected artifacts/snapshots/capture-session-evidence-implementation-0002.json. Capture run 8891b8b6-c5ee-412a-a541-3cfc019f06df and reopen run e85703c4-d09a-4189-a947-fda2a343d124 differ. Capture/read hashes both equal bf781d5e7b2253636c1b40b5c702bbf2d8bc46b803e01a101a891f50cf5253f9. Original sentence, concept identities, separate suggestions, unresolved Moon Garden association, and public list content agree. Retained process shutdown is confirmed. The evidence predates public-result corrections; current result fields rely on the fresh public tests, not rewritten historical evidence. No capture or reopen session was fabricated.

## Independence, integration, and cleanup

Fresh Standards run: 4bafe780-59f1-46e4-b8d0-9e38e1a58cfa. Fresh Spec run: 0daea538-4d29-463e-bee7-ae10101968ca. Both reports used typed review-axis/v1 transport, not workflow events. Their verified payload hashes were e00aee14a628ca6c087ae0d5c7c24bda21b3a427b2a0ceb992af98a68b75d188 and 1fb6a1c3f7ac842c157228221d3218e0368f0a4fedb2f70957f529703d8f00f6. Both panes closed; owned-process shutdown confirmed in review-review-0020-resources.log. No application service started. Tool-managed language servers remain untouched. The active review pane belongs to the parent to close.

Standards sources included supplied AGENTS rules, authoritative CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, ADR index, owning record/result contracts, schemas, and capture guidance. All twelve smell heuristics were considered as judgments, not hard rules. No additional actionable smell was reported. No applicable ADR was identified.

The read-only inspector had no workflow diagnostics. It could not infer ownership from session metadata; the supplied phase authority records the live original parent, explicit review request, prior fixer shutdown, and unique clean source. This is the assigned review, not another phase dispatch. Unrelated incomplete inventory and user-owned muxer/model changes were preserved. No scoped base-file overlap was observed from the frozen base to master. Future integration still requires the combined candidate and declared checks; this source verdict does not certify an advancing base.

No source, tests, configuration, tracker, manifest, or projection changed. No fix, commit, merge, push, claim, or ticket completion ran.

## Axis totals

Standards: one blocking medium finding (STD-03). Spec: zero blocking findings. Overall: FAILURE.
