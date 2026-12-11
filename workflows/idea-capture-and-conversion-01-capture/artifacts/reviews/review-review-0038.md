# Exact-source review: capture and reopen an idea

## Verdict

SUCCESS. Standards: zero findings. Spec: zero findings. No blocking finding remains on this exact source.

## Identity and authority

- Timestamp: 2026-12-11T10:51:53.064Z.
- Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md (local-markdown).
- Initiative: tracker/initiatives/idea-capture-and-conversion/index.md.
- Source branch: feature/idea-capture-and-conversion-01-capture. Base branch: master.
- Source commit: 976e7a208089f9672b74a16bbc0603df6b09d74a.
- Source tree: 2136087ea406a6d4065ab3e58799bde7b1db3223.
- review_base_commit: 43a928ad9854116205d45bee28f369e6fb28751e.
- Exact diff: git diff 43a928ad9854116205d45bee28f369e6fb28751e...976e7a208089f9672b74a16bbc0603df6b09d74a.
- Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture.
- Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- Workflow: workflows/idea-capture-and-conversion-01-capture, repository store.
- Authority: events/review-start-0037.yaml, attempt 7, parent fix-complete-0036.
- Result: review-0038. Reviewer block: 811748818946. Assigned run/operation: 049b39c8-a82b-4b91-b1d5-45560c812084.

Both checkouts resolve to the real Git common directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git.
Alignment, tickets, initiatives, and workflows use repository storage. Evidence inherits workflows; sources inherit alignment.
Canonical authority came from the publication checkout. The source tracker copies were not used as authority.

The review covers original implementation 12489cab and corrections a0c482be, 5615efd4, 81c2ea4a, 1493e948, and 976e7a20.
Earlier reviews establish historical findings only. Neither axis inherited a verdict.
Read inputs include the original implementation and draft, every fix event, the latest completion and draft, and the five prior immutable reviews.
Read standards include AGENTS.md, CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, docs/agents/issue-tracker.md, owner contracts, and docs/adr/index.md.
NO ADR applies. The only indexed ADR concerns Pi Ink cleanup, not idea records or YAML persistence.

## changed_scope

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

## affected_contracts

- tracker-idea/v1
- tracker record validation and public records CLI
- shared-context-resolution/v1 idea and ideas resolution
- initiative-store route inheritance
- capturing-ideas skill
- Bun workspace dependencies and plugin registration

The review includes public records.ts dispatch, canonical validation, typed resolver routes, result validation, and the existing human presenter.
LSP confirms records.ts as the public ideaOperation caller. Public tests exercise its machine and human output.
Dependency aliases, lockfile entries, plugin versions, and owner declarations are included.

## Standards

Standards: no documented violations or actionable smell-baseline findings.

I reviewed all 20 changed paths for the exact diff 43a928ad9854116205d45bee28f369e6fb28751e...976e7a208089f9672b74a16bbc0603df6b09d74a. Standards came from AGENTS.md, publication context/domain/tracker documents, and source-owned contracts. NO ADR applies: the index contains only the unrelated Pi Ink cleanup decision.

Under mise/conf.d/devtools-agent/bundles/, shared-context/scripts paths below are relative to agent-core/skills/; tracker paths are relative to matt-pocock/skills/reading-and-writing-tickets/.

The shared-context resolver retains the six existing routes. scripts/shared-context/lib.ts:496-518 derives idea storage from the initiative route and validates record IDs. Its existing containment and publication logic remains in use at lines 552-564. Skill instructions keep capture explicit, conversation-bounded, and separate from execution.

The correction boundaries are present in tracker scripts/ideas.ts. Lines 173-215 select saved relationships, reject ambiguous/missing/repeated selections, and preserve omitted relationships and metadata (SPEC-1). Lines 29-44, 78-79, 138-153 leave changes/publication null for reads and no-ops; writes report publication required or local-only without claiming commit/push (STD-01). Lines 150-151 expose all idea references through the presenter's supported references field. scripts/records.ts:110-112,139-140 keeps ideas distinct and produces tracker-result/v2 (STD-02).

scripts/ideas.ts:65-73 derives each concept from its saved ID and changes only submitted text/order. Unknown submitted metadata cannot overwrite saved metadata (STD-03). Lines 86-110 retain concept and relationship YAML nodes, including nested metadata and comments (STD-04). Lines 111-128 retain suggestion scalar nodes and their sequence. Duplicate values consume saved occurrences in original order; unmatched later occurrences disappear on removal (STD-05). Lines 78-79,138 skip serialization for exact no-ops.

I inspected public behavioral assertions and traced ideaOperation callers with LSP. I ran no tests or TypeScript check; the parent owns those checks. This is a static review, not fresh runtime or capture-session proof. No source, configuration, test, tracker, or workflow event changed.

## Spec

No blocking Spec findings. Reviewed all 20 changed paths against the canonical publication ticket and initiative. Target: 976e7a208089f9672b74a16bbc0603df6b09d74a; base: 43a928ad9854116205d45bee28f369e6fb28751e.

The capture skill requires explicit, immediate, conversation-bounded persistence. It preserves the original sentence, separates suggestions, and excludes research, grilling, conversion, and execution workflows. Its public record commands provide create/read/list/check/approved-update.

The resolver changes use the initiative route for ideas independently of the ticket adapter (shared-context/lib.ts:495-520). Existing route tables remain unchanged. The authoritative idea validator rejects unsupported schemas, duplicate concept identities, unsafe references, and ticket execution fields (idea-schema.ts:7-31; idea-v1.json:27-40).

SPEC-1: Relationship edits use explicit add/update/remove operations. Selectors must match one saved relationship and cannot select it twice. Updates retain unknown metadata; replacement arrays fail before record writes (ideas.ts:172-211).

STD-01/02: Public results expose canonical references through the existing presenter field. Reads, list, check, and exact no-ops return null changes/publication. Writes report required or local-only publication, not a fabricated commit or push (ideas.ts:145-154; records.ts:146-148).

STD-03/04: Saved IDs select saved concept metadata. Submitted unknown fields cannot replace or add metadata. Retained YAML concept and relationship nodes preserve comments through approved updates (ideas.ts:65-111). Ignoring submitted unknown concept fields satisfies the stated preservation requirement.

STD-05: Suggestions reuse retained scalar nodes and the saved sequence. Duplicate strings consume the first unmatched saved occurrence. Removal drops unmatched later nodes; no-op detection avoids serialization (ideas.ts:79-139).

No missing capture requirement, incorrect implementation, or unrelated scope expansion identified. Later Herdr, research, grilling, and conversion work remains outside this ticket. No smell heuristic was promoted into a Spec violation. NO ADR: the indexed Pi Ink cleanup decision does not govern this change.

Validation: independent static review and LSP caller-reference inspection only. Parent owns the public ideas tests and scoped TypeScript check; this axis did not repeat them. Retained capture/reopen evidence is historical, not a fresh session observation.

## Correction boundaries and current evidence

- SPEC-1: Public add/update/remove retains canonical and unresolved relationship metadata. Missing, ambiguous, and repeated selectors reject before record writes. Replacement arrays reject.
- STD-01: Real writes return changed fields and required/local-only publication. Read/list/check and no-op updates return changes:null and publication:null. No commit or push is claimed.
- STD-02: Human create/read/list exposes all canonical references through the supported references field. Machine results remain tracker-result/v2; ideas stay distinct from tickets and initiatives.
- STD-03: Saved stable IDs select saved concepts. Only approved text and order change. Null, nested-object, and new unknown submitted metadata cannot replace or extend saved metadata. Ignoring those fields is permitted; whole-submission rejection is not required.
- STD-04: Retained concept and relationship YAML nodes preserve block, inline, and nested metadata comments through approved operations. The public boundary probe confirms unrelated title changes retain these nodes and comments. Rejected updates retain exact commented bytes.
- STD-05: Retained suggestion scalars and sequence preserve comments through append/reorder. Duplicate strings match the first unmatched saved occurrence. Removing a duplicate drops the unmatched later occurrence and its comments. Identical suggestion updates retain exact bytes and report null changes/publication. No IDs, schema changes, or duplicate rejection were added.

These conclusions use the frozen implementation and fresh public execution, not only previous assertions.
The latest suggestion preservation code retains saved scalar nodes; it does not reconstruct them from plain strings.

## Source-bound validation

All fresh checks ran against commit 976e7a208089f9672b74a16bbc0603df6b09d74a, tree 2136087ea406a6d4065ab3e58799bde7b1db3223.
No source, test, configuration, tracker, or generated projection was changed by this review.

| Check | Result | Evidence under artifacts/snapshots |
| --- | --- | --- |
| Public ideas.test.ts with --timeout 20000 | 18 pass, 0 fail, 383 assertions; exit 0 | review-review-0038-tests.log |
| Scoped TypeScript with retained typecheck configuration | No diagnostics; exit 0 | review-review-0038-typecheck.log |
| Existing record-schema.test.ts | 6 pass, 49 assertions; exit 0 | review-review-0038-consumers.log |
| Existing records.test.ts selected CLI failure and standalone ticket cases | 2 pass, 8 assertions, 37 filtered out; exit 0 | review-review-0038-consumers.log |
| Public no-op, rejected-write, and unrelated scalar probes | All assertions pass; exit 0 | review-review-0038-boundaries.log |
| Capture, tracker, shared-context, and installed worktree contract manifests | All four validate; exit 0 | review-review-0038-contracts.log |

Commands ran from /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture:

- mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts
- mise exec -- bun mise/conf.d/devtools-agent/bundles/matt-pocock/node_modules/typescript/bin/tsc --noEmit -p /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/typecheck-config-implementation-0002.json
- mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.test.ts
- mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.test.ts -t 'CLI failures retain|standalone ticket check'
- mise exec -- bun /tmp/idea-review7/boundary-probe.ts

The boundary log retains the complete probe source. It exercises concept-metadata no-op, relationship correction no-op, empty relationship operations, unmatched/repeated relationship selection, duplicate concept IDs, and unrelated scalar changes.
It confirms exact commented bytes, null changes/publication, CRLF original text, retained metadata, and authored body.
Its temporary script and fixture were removed after execution.

### integration_checks

- mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts

The retained artifacts/snapshots/capture-session-evidence-implementation-0002.json records actual capture and later-session public reopen on the original implementation.
Matching saved and reopened records retain exact text, stable concepts, separate suggestions, and the unresolved Moon Garden name.
This review inspected that historical evidence. It did not start a new capture session or claim a fresh UI observation.
Current public tests verify persistence and reopen after all corrections.
No whole suite, broad 82-test boundary rerun, known five-second timeout, or unrelated missing-bundle-import check ran.

## Independent axes and cleanup

Standards: fresh run f1bfb436-5e9e-43fa-8d8a-2f98f8776a88, block 824633720834.
Spec: fresh run e9c7e2bf-f3e1-49c5-bdab-876b26db87ca, block 833223655426.
Both ran in parallel. Both returned independent prose reports through checksum-verified report transport, not workflow events.
Both reports cover all 20 changed paths. Both were validated and acknowledged before their owned blocks closed.
Shell, launcher, and OMP identities are stopped for both axes.
Resource observers report pending because harness-managed TypeScript language servers remain alive. Their root parent is harness PID 16634, not either axis launcher.
Those processes and their tsserver/typingsInstaller children remain untouched. The resource JSON and harness-process log retain exact identities.
No review-owned application service started or remains. The parent owns this reviewer block and its shutdown.
The parent directory anchor, unrelated base panes, user muxer/model changes, and all unrelated resources remain untouched.

## Coordination and integration limits

The original parent retains user-authorized dispatch. No competing source writer or proposed reservation was identified in the assigned authority.
The read-only inspector sees review-start-0037 without a child result as an interrupted review. This reviewer is its assigned fresh child, not a duplicate dispatch.
Unknown inventory from unrelated missing checkouts and legacy goal kinds proves neither compatibility nor a global blocker for this read-only review.

The recorded base-only comparison includes creator/developer version changes in the shared marketplace file and unrelated creator content plus tracker/workflow metadata.
Source changes target the agent-core and matt-pocock entries. Preserve all bundle entries during eventual integration; file overlap alone is not an incompatible contract.
Frozen source review does not approve any future merge candidate. Integration must combine it with the then-current base, assess affected producer/consumer contracts, and run the declared check on that combined candidate.
No merge, push, claim, tracker comment, projection update, publication commit, or finish ran.

## Axis summary

Standards: zero findings; no worst issue. Spec: zero findings; no worst issue. Verdict: SUCCESS.
