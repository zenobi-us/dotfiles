# Exact-source review: capture and reopen an idea

## Verdict

FAILURE. Standards has one P2 blocking finding, STD-05. Spec has no blocking finding.
This verdict covers only commit 1493e948121e18729d1fcff3574fde25b3067b9b and tree ed2cfb3ce73e5be8f1a7c1523a241bf89f3cd676.

## Identity and authority

- Timestamp: 2026-12-11T09:39:47.457Z.
- Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md, local-markdown.
- Initiative: tracker/initiatives/idea-capture-and-conversion/index.md.
- Source branch: feature/idea-capture-and-conversion-01-capture.
- Base branch: master.
- review_base_commit: 78485119efb5407f226480b7dc920d7973cd86af.
- Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture.
- Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- Workflow: workflows/idea-capture-and-conversion-01-capture, repository store.
- Authority: events/review-start-0031.yaml, attempt 6, parent fix-complete-0030.
- Reviewer: Tern block 700079669250, assigned muxer session/run and operation a3cf3c80-0c9a-483b-abb3-d454b6b1a969.

Both checkouts share the real Git common directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git.
The parent retains dispatch ownership. This review performs no source edit, tracker update, claim, commit, merge, push, or projection update.
The receipt writer independently checks the exact frozen clean source before publication.

## Scope

Full comparison: git diff 78485119efb5407f226480b7dc920d7973cd86af...1493e948121e18729d1fcff3574fde25b3067b9b.
Reviewed the original implementation and corrections: 12489cab, a0c482be, 5615efd4, 81c2ea4a, and 1493e948.
All 20 changed paths are in scope:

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

Relevant consumers include records.ts, record-schema.ts, validate-result.ts, shared-context CLI and resolver, and the existing delivery presenter.
LSP references confirm records.ts as the public ideaOperation caller. Public ideas tests exercise that caller and its human and machine output.
The review includes dependency and plugin registration metadata, validation, path containment, routing, persistence, and public result contracts.

Canonical ticket and initiative authority came from the publication checkout, not stale source tracker copies.
The reviewer read CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, docs/agents/issue-tracker.md, and docs/adr/index.md there.
The only indexed ADR concerns Pi Ink cleanup. No ADR governs this tracker persistence change.

The capture slice requires explicit immediate conversation-bounded persistence; exact original text; stable concepts; separate suggestions; named or canonical multiple relationships distinct from coverage; public create/read/list/check/approved-update; and typed resolution.
Ideas inherit initiative storage independently of the executable-ticket adapter. No implicit initialization, migration, claims, or execution workflows are allowed.
Herdr browsing, research, grilling, and conversion belong to later tickets.

## Standards

Standards verdict: FAILURE. One blocking finding.

STD-05 — P2 — mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts:112. Approved suggestion updates discard authored comments on unchanged retained suggestions. The generic document.set(key, value) path replaces the suggestions YAML sequence rather than retaining its existing scalar nodes. The public CLI evidence in workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/review-review-0032-suggestions.log shows an approved append returning exit 0 and ok:true: the original suggestion remains, but its preceding block comment and inline comment both disappear. The body remains intact. I independently inspected the probe source and implementation; I did not rerun the reported failure.

Documented standard: reading-and-writing-tickets/references/ideas.md:23 explicitly permits suggestions updates and promises: ‘Identity, original text, unknown authored metadata, comments, and body remain intact.’ This is authored-content loss, not a smell heuristic or the disputed concept-key rejection interpretation. No ADR applies: the supplied ADR index concerns Pi Ink cleanup, not idea persistence or YAML preservation.

Correction: retain existing YAML nodes and attached comments for retained suggestions; create nodes only for actual additions. Define deterministic matching for duplicate suggestion strings without silently dropping retained comments. Preserve sequence-level comments too.

Focused verification: exercise public read/update/read with block and inline comments on an unchanged suggestion, append another suggestion, then verify both comments, retained text, new text, unrelated metadata and body. Include a suggestion reorder and an identical no-op; the no-op must preserve bytes and return null changes/publication.

Scope: inspected all 20 changed paths in the supplied frozen diff, owner guidance/contracts, resolver routing, record validation, CLI delivery and existing human reference presentation. No additional documented blocking breach found. General code-smell heuristics were not promoted to blockers. No source changes or tests run; parent owns the public test and scoped TypeScript verification.

### STD-05 evidence and acceptance impact

Classification: documented preservation breach, not a heuristic.
NO ADR: the Pi Ink cleanup decision does not apply to idea YAML. The owning idea-operation preservation rule applies directly.

The isolated public create/read/update/read probe starts with one suggestion and authored block and inline comments on it.
The approved update retains that exact suggestion and appends one new suggestion.
The update returns exit 0 and ok:true. A subsequent public read contains both suggestions but neither authored comment.
The body survives. The evidence log contains the full probe source and observed before/after booleans.
This loses authored explanation outside the approved change and therefore blocks acceptance.

Required correction: preserve retained suggestion YAML nodes and comments when changing the list. Create nodes only for additions.
Do not solve this by weakening the preservation promise or by removing the existing comment assertions.
Add a public behavioral case that fails on the current source. Cover append, reorder, duplicate-string handling, no-op bytes, unrelated metadata, and body preservation.
Verification command: mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts.
The current 17-test suite passes despite this reproduced loss.

## Spec

Spec verdict: no blocking findings. Independently reviewed all 20 changed paths at commit 1493e948121e18729d1fcff3574fde25b3067b9b against base 78485119efb5407f226480b7dc920d7973cd86af, the canonical capture ticket, and the applicable initiative requirements. No relevant ADR applies; the supplied ADR index concerns Pi Ink cleanup.

The capture instructions require explicit, immediate, conversation-bounded persistence, exact original text, separate suggestions, and canonical reference/checklist output. The public records caller selects ideas distinctly and retains tracker-result/v2. Resolver changes inherit initiative storage without changing existing route tables or requiring a ticket adapter.

The correction paths satisfy the supplied boundaries: relationship edits select saved records explicitly, preserve retained metadata, and reject ambiguous, missing, or repeated selections before record writes (ideas.ts:156–199). Concept updates retain saved stable IDs and metadata and copy only submitted text; conflicting null/object/new unknown metadata cannot replace or extend saved metadata (ideas.ts:66–74). Retained concept and relationship YAML nodes are reused, including unchanged nodes; no-op writes skip serialization and publication (ideas.ts:79–122). References reach the existing human presenter through references; read/list/check report neither changes nor publication (ideas.ts:127–137; delivery.ts:369–376).

The shipped phrase ‘unknown field … rejects the write’ does not clearly distinguish nested concept metadata from update-operation fields. This is wording ambiguity, not a proven acceptance defect: the explicit operator requirement protects saved metadata, and the implementation does so. I do not impose whole-submission rejection.

Limits: read-only source and consumer review. No source changes, tests, or CLI defect probes were made. Runtime test and scoped TypeScript results remain the parent’s verification responsibility; actual cross-session skill execution was not independently observed. Later Herdr, research, grilling, and conversion slices were excluded as requested.

## Correction boundaries

- SPEC-1: explicit add/update/remove selectors retain saved canonical and unresolved relationship metadata. Ambiguous, unmatched, and repeated selections reject before record writes. No replacement-array shim remains.
- STD-01: real writes report changed fields and publication requirements. Reads, lists, checks, and no-op updates report neither write nor publication. No commit or push is claimed.
- STD-02: human create/read/list expose every canonical idea reference through the existing supported references field. Machine output remains tracker-result/v2; ideas stay separate from ticket and initiative arrays.
- STD-03: saved IDs select saved concepts. Only submitted text and order change. Conflicting null/object metadata and new unknown submitted properties cannot replace or add saved metadata. The operator requires preservation, not whole-submission rejection.
- STD-04: retained concept and relationship YAML nodes now survive approved changes, including inline, block, and nested metadata comments. Focused cases verify unchanged nodes, no-op bytes, rejected writes, and unrelated scalar edits. This correction does not cover the remaining suggestions sequence replacement in STD-05.

Earlier verdicts remain historical and apply only to their own commits. No verdict was inherited.

## Source-bound validation

All fresh checks ran on commit 1493e948121e18729d1fcff3574fde25b3067b9b, tree ed2cfb3ce73e5be8f1a7c1523a241bf89f3cd676. No source changes followed.
SHA-256 values for all changed source paths are retained in review-review-0032-source-hashes.json.

| Check | Result | Snapshot evidence |
| --- | --- | --- |
| Public ideas.test.ts, --timeout 20000 | 17 pass, 0 fail, 298 assertions, exit 0 | review-review-0032-tests.log |
| Scoped TypeScript, retained typecheck-config-implementation-0002.json | Exit 0, no diagnostics | review-review-0032-typecheck.log |
| Existing record-schema.test.ts | 6 pass, 0 fail, 49 assertions, exit 0 | review-review-0032-schema.log |
| Public no-op/rejection/unchanged-node probes | All assertions pass, exit 0 | review-review-0032-boundaries.log and review-review-0032-probe-evidence.log |
| Public retained suggestion comments probe | Defect reproduced; exit 0 means probe completed | review-review-0032-suggestions.log |

The independent boundary probe verifies three no-op operations, including ignored submitted concept metadata, and their null changes/publication results.
It verifies unmatched/repeated relationship selectors and duplicate concept IDs leave exact commented bytes unchanged.
An unrelated title update preserves concept and relationship comments, nested metadata, CRLF original text, and authored body.
Capture and tracker skill-contract manifests also validated successfully through the installed owning validator.

The retained capture-session-evidence-implementation-0002.json records real capture and later-session public reopen on the original implementation.
This review inspected that historical evidence. It did not claim a new live capture session or a new UI check.
The current public tests cover persistence and reopen after all corrections.
No whole suite, 82-test boundary run, known five-second timeout, or unrelated domain-modeling/research check was repeated.

### integration_checks

- mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts

## Independent axes and handoff correction

The final Standards and Spec reports above came from two fresh parallel sessions:

- Standards: run bb1600b7-fed9-430a-a01e-bdd2ec68fde6, block 738734374914.
- Spec: run 89292180-b4ca-44e6-b137-aca87c005fa3, block 747324309506.

Their prose reports used checksum-verified result-delivery transport, not workflow events or a new review-body schema.
The parent inspected the Standards evidence and retained both axes separately.
Standards received the parent's public suggestion-comment reproduction and checked its source and implementation independently.

An earlier pair of axis sessions received an incorrect stronger paraphrase of STD-03 that required whole-submission rejection.
Those reports were excluded. Both sessions were closed, and both final axes started fresh with the operator's exact preservation boundary.
The excluded runs were 8d8a51b5-0d2f-4792-a55f-9b54ad8588f7 and 916f911a-f4d5-4436-adcf-5e14ddc753b0.
Their transport acknowledgements establish receipt only, not acceptance of their unsupported interpretation.
No immutable aggregate or workflow review result existed before this artifact.

## Coordination, integration, and resources

The source remains frozen while the base can advance. At observation, the base-only comparison showed no additional changes on the assessed bundle and dependency paths.
Unknown unrelated work streams and missing legacy checkouts limit inventory. They prove neither compatibility nor a global blocker for this read-only review.
Future integration must validate the combined candidate against the then-current base, including dependency, plugin registration, resolver, and public tracker contracts.
The declared integration command must run on that combined candidate. This review performs no merge.

All four owned axis blocks closed after report collection. Shell and OMP agent identities stopped.
Both Spec runs report confirmed process shutdown. Both Standards runs report pending because harness-managed TypeScript language servers remain.
The process evidence identifies their CLI, tsserver, and typingsInstaller commands under the harness parent. They remain untouched as instructed.
No owned application service started or remains. The parent owns this reviewer block and will close it after result validation.
Temporary probe repositories and scripts were removed. User base panes, the parent directory anchor, and unrelated muxer/model changes remain untouched.

## Axis summary

Standards: one P2 blocking finding, STD-05. Spec: zero blocking findings.
