# Exact-source review: Capture and reopen an idea

## Verdict

FAILURE. Standards: 2 blocking findings (P2). Spec: 0 blocking findings. Review completion does not establish acceptance.

## Source and authority

- Timestamp: 2026-12-11T00:14:21.988Z.
- Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md (local-markdown).
- Initiative: tracker/initiatives/idea-capture-and-conversion/index.md.
- Source branch: feature/idea-capture-and-conversion-01-capture. Base branch: master.
- Frozen commit: a0c482beedddd704c51d5c508b9a0fc9e38dc111.
- Frozen tree: 16431496d96f3d4f1ec0d46ae358403df2564d85.
- Exact review_base_commit: 7bf0829dce735c2adaad3ff71d306eaa021c7bd6.
- Diff: git diff 7bf0829dce735c2adaad3ff71d306eaa021c7bd6...a0c482beedddd704c51d5c508b9a0fc9e38dc111.
- Commits: 12489cab (capture implementation), a0c482be (relationship metadata fix).
- Source workspace: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture.
- Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Repository-backed alignment, tracker, initiative and workflow routes. Evidence follows workflow storage. No initialization or migration.
- Authority: events/review-start-0013.yaml, attempt 3; parent fix-complete-0012. Review result: review-0014.
- Fresh axis sessions: Standards 0489cd6c-e104-497d-92f4-f7d313878666, pane 369367187458; Spec b20cf00b-ac6c-49b6-a711-76fb45f01a99, pane 365072220162. Both transports were validated and acknowledged.

## Changed scope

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

## Affected contracts and integration

- tracker-idea/v1
- tracker record validation and public records CLI
- shared-context-resolution/v1 idea and ideas resolution
- initiative-store route inheritance
- capturing-ideas skill
- Bun workspace dependencies and plugin registration

Integration check:

`mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`

The review covers all changed paths and relevant public callers. The typed resolver keeps initiative-route inheritance separate from executable tickets. The relationship API uses explicit operations. Existing callers and documentation use that shape. No replacement-array compatibility shim exists.

The integration base changed plugin metadata for the developer bundle since the common ancestor. The source changes agent-core and matt-pocock version entries in the same marketplace file. This is file overlap, not a demonstrated incompatible interface. Observed master is 723b8a63c9d9c84763dd0fa7d55728dbcfb5461a. No changes since the exact review base appeared in affected bundle, resolver, dependency or tracker paths. Integration must retain every bundle version entry and run the declared checks on the combined candidate. This review does not approve an unobserved merge candidate.

## Standards

Two blocking documented-standard findings. No blocking smell judgement calls.

**STD-01 — P2 — scripts/ideas.ts:90** (reading-and-writing-tickets). Idea writes return only storage policy under publication. They omit publication.status and leave changes:null through records.ts:140. references/result-contract.md requires write changes with fields and dependency-edge arrays, plus an observed publication status. Consumers cannot distinguish a persisted write requiring publication from a read or know whether publication remains required. The permissive JSON schema does not enforce these documented requirements. Required fix: return write changes and an accurate publication status; retain route policy as additional metadata. Verification: assert create/update change results and publication state for repository and shared routes; assert read/list remain non-mutating.

**STD-02 — P2 — scripts/ideas.ts:90** (reading-and-writing-tickets). Idea references exist only under ideas. The existing delivery humanResult extractor (agent-core/skills/result-delivery/scripts/delivery.ts:370) does not inspect that field. Consequently, public --format human read/create/list results omit every canonical idea reference. references/result-contract.md requires human outcomes to include canonical references. Required fix: integrate idea references with the shared human presenter or its supported references field, without representing ideas as tickets or initiatives. Verification: public create/read/list with --format human must show the returned idea references.

No ADR applies: the indexed Pi Ink cleanup trust-boundary decision does not govern tracker result presentation or publication reporting.

Validation: independent static review of the frozen diff, capture guidance, public caller, result contract, delivery renderer, and behavioral tests. No tests rerun; the parent owns scoped execution.

Both findings block the documented public result contract. The parent reproduced both through the real public CLI in an isolated repository. Create and update returned changes:null and publication without status. Human create/read/list returned success and validation only; each omitted the saved canonical idea reference. See [contract evidence](review-review-0014-contract-evidence.log).

For STD-01 and STD-02, the required verification command after adding the described public-interface assertions is:

`mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`

The current tests pass but do not assert these result and human-output requirements. The reproduction command was `mise exec -- bun /tmp/idea-review-0014/reproduce.ts`; it asserted the two observed defects and removed its isolated fixture. No ADR applies to either finding: the only indexed ADR concerns the Pi Ink cleanup trust boundary.

## Spec

No blocking findings.

Reviewed the complete capture slice against the authoritative ticket and initiative in the publication repository. Scope includes the original feature and the relationship-metadata correction.

The interaction implements explicit, immediate capture without checklist approval. Its guidance restricts content to the sentence and conversation. It keeps original text, stable concepts, and suggestions separate. It excludes project inspection, research, grilling, execution claims, and workflow receipts.

The public tracker exposes create, read, list, check, and approved update. The canonical validator rejects unknown schemas, duplicate concept IDs, execution fields, and unsafe relationship paths. Creation requires open status and the resolved repository identity. Approved wording and order changes preserve concept identities. Original text remains immutable.

Typed idea and collection resolution inherit initiative storage and publication rules, independently of executable-ticket adapters. Existing route tables remain unchanged.

Relationship corrections select canonical associations by kind/ref and unresolved associations by kind/name. They preserve unknown authored metadata. Ambiguous, unmatched, and repeated selections reject the complete request. Removal is explicit; additions retain omitted relationships. Associations do not establish coverage. The API documentation and public CLI callers match this operation shape.

Retained real capture/reopen evidence shows matching original text, concept IDs, suggestions, unresolved relationship names, open status, and canonical references across sessions. Deterministic cases cover routing, old configuration, approved updates, metadata preservation, rejection paths, and relationship operations. I reviewed these cases but did not rerun tests; the parent owns scoped execution.

No missing capture requirement or unrelated implementation was identified. Herdr, exploration, and conversion remain outside this ticket. No applicable ADR governs this slice; the indexed ADR concerns Pi Ink cleanup.

## Source-bound validation

- The declared ideas test command passed: 11 tests, 136 assertions, zero failures, 18.68 seconds. It exercises repository/shared/mixed routing, external ticket adapters, historical routes, exact original text, concept IDs, canonical/unresolved relationship metadata, add/remove, ambiguity/no-match/repeated selection rejection, invalid schemas, unsafe paths and escaping symlinks.
- Scoped TypeScript passed (exit 0): mise exec -- bun mise/conf.d/devtools-agent/bundles/matt-pocock/node_modules/typescript/bin/tsc --noEmit -p /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/typecheck-config-implementation-0002.json.
- [Validation log](review-review-0014-validation.log) binds these runs to the frozen source named above. No code was edited.
- Capturing-ideas, tracker and shared-context contract manifests validated. The installed worktree contract manifest also validated.
- LSP references for ideaOperation identified the public records CLI and its behavioral tests. No source refactor occurred.
- Retained capture-session-evidence-implementation-0002.json records real capture and separate-session public reopen/list with matching original, stable concepts, separate suggestions and unresolved names. This evidence was inspected, not regenerated.
- Known default five-second Bun timeout failures were not repeated. The requested 20-second per-test deadline passed.
- Broader bundle checks were not run. Their reported unrelated domain-modeling/research import failures remain outside scope.

## Review history and limits

Prior review-0008 returned FAILURE only for 12489cabd906cd85dfcd00c1e818e7988a5df99c. SPEC-1 concerned loss of unknown relationship metadata. Fix-0011 and fix-complete-0012 establish the new source. This independent review verifies the canonical and unresolved metadata fix; it does not inherit either prior axis verdict. The two current Standards findings are new and remain unresolved.

No source, tests, configuration, tracker, views or generated files were changed. No commit, merge or push ran. Axis panes were closed. Their shells and agents stopped. Harness-managed LSP processes remain live and were preserved; cleanup is pending only for those managed resources and this parent-owned reviewer pane. No application service started. [Resource observations](review-review-0014-resources.log) retain process identity and shutdown limits. Unrelated user resources were preserved.

Standards: 2 findings; worst P2. Spec: 0 findings.
