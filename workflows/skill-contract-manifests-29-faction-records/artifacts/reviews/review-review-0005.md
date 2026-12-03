# Faction record review

## Scope

Ticket: tracker/tickets/skill-contract-manifests-29-faction-records.md.
Initiative: tracker/initiatives/skill-contract-manifests/index.md.
Branch: feature/skill-contract-manifests-29-faction-records. Base branch: master.
Frozen source: aa1735fa895a3ea123ce3b40ea74fda999c7ca35.
Frozen tree: b79b373bf77305a8b88b18e2ffbe101e39536b4a.
Review base: fa63bcf04a2fb362220a73cee4e37e7de36550f1.

The product comparison uses git diff fa63bcf04a2fb362220a73cee4e37e7de36550f1...aa1735fa895a3ea123ce3b40ea74fda999c7ca35. The sole source commit is aa1735fa, feat: adopt skill-contract-manifests-29-faction-records. Two-dot workflow metadata removals are base-only publication changes, not product deletions.

Reviewed scope: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer and the writing plugin/marketplace version changes. Affected contracts: faction-record/v1, faction-record/v2, skill-contract-manifest/v1.

## Inputs and boundaries

Read the six original criteria, complete initiative, CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, ADR index, implementation-0002, start-complete-0003, owner-request provenance, boundaries, operation assertions and PR draft. The only listed ADR concerns Pi Ink cleanup. NO ADR applies to faction records.

The pre-change fallback example contains id, kind, name, status, canon and era. This establishes v1 provenance. Repository-specific templates remain owned by their repository. Consumer guidance in world-builder, character-designer, continuity-keeper and narrative-session-recorder requires linked identity, directed/time-bound relationships, agendas, source attribution and approved consequences. It does not require a new common structured agenda schema.

The delivered adapter covers exact fallback creation, reading, approved note append and declared identity insertion. Existing-fact edits remain repository-authorised authored work. Append does not replace the faction design workflow or grant canon authority. Complete YAML/body comparisons cover relationships, resources, agendas, references, unknown metadata, comments and numeric lexemes. Ordinary fiction prose remains exempt.

## Coordination

The supplied coordination artifact matches SHA-256 b4746d2a4aea9997859b40478a4f25753f3cbb2b68bb54020ee118558f01fe66. It records no hard blockers or current ticket reservation. Its global inventory is incomplete because unrelated historical goal streams have noncanonical event kinds. Those records remain untouched. This source review does not claim integration compatibility with future base changes. The parent must recheck generated writing metadata and affected contracts during integration.

## Standards

No actionable Standards findings. NO ADR: the canonical ADR index contains no applicable decision. Reviewed the complete product diff, fallback-format provenance, owner adapter, shared upgrade boundary, schemas, declarations, examples, guidance, and plugin metadata. The adapter reuses the shared manifest validator and upgrade writer. It separates accepted historical input from produced current output. It retains exact YAML rather than serializing decoded metadata. The documented prose and extension-metadata boundaries remain intact. No baseline smell warrants a finding.

Verification: the actual executable entrypoint read historical input successfully. Nine independent command-level smoke checks passed: current creation and reading, inert historical reading, BOM/CRLF-preserving historical conversion, append preservation, unknown identity refusal, reserved identity refusal, immutable-content refusal, and canonical immutable-ancestor refusal. The public manifest validator resolved both definitions and the upgrade procedure. The existing focused suite passed: 4 tests, 84 assertions. Plugin and marketplace versions both equal 0.1.8. No builds, lint, formatters, repository edits, or workflow receipts were produced.

## Spec

<a id="spec-001"></a>

Spec: FAIL — one P2 finding. SPEC-001 (NO ADR), faction-designer/scripts/owner.ts:28–30: The ticket requires: “Reject ambiguous, unsupported, or lossy changes without mutation.” append-note accepts {"note":"bad \ud800 text"}, reports completed, and persists U+FFFD instead of the requested code unit. Evidence: mise exec -- bun /tmp/spec-axis-faction-smoke.ts; actual router exit 0 and replacementPersisted: true. Reject ill-formed Unicode before persistence and retain original bytes on rejection. Add current/historical command regressions. All six criteria and the full initiative were reviewed. The implementation otherwise identifies fallback boundaries and consumers, separates produced/accepted contracts, resolves public definitions, preserves historical bytes, and keeps repository templates and ordinary prose outside its contract. Public manifest validation passed. Actual commands from /tmp exercised create/read/append-note/upgrade, BOM/CRLF history, overwrite refusal, unknown/conflicting/duplicate metadata, incompatible local templates, immutable evidence through an ancestor alias, unsafe request keys, and partial bulk conversion. No further spec gap or scope creep was found. Owner-request-12 provenance, boundaries.json, operations.json, and the implementation snapshot were inspected; their claims were not used as the verdict.

Finding location: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/owner.ts:28–30. Severity: P2. ADR: NO ADR. This blocks completion because the writer reports success after a lossy requested change. The parent independently reproduced the same public-command behavior. The ASCII JSON escape is valid input; the decoded lone UTF-16 surrogate has no lossless UTF-8 encoding. Reject it rather than replace it.

Reproduction command: mise exec -- bun /tmp/spec-axis-faction-smoke.ts. A retained copy of this throwaway harness is artifacts/evidence/review-0005/spec-smoke-harness.ts. Full argv, stdout, stderr and the replacementPersisted observation are in artifacts/evidence/review-0005/spec-consumer-smoke.json. The harness exits zero because it records the defect rather than treating it as accepted behavior.

## Validation

The required mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.test.ts passed: 4 tests and 84 assertions. Both required mise exec -- bun router.ts read commands passed for examples/current.md and examples/historical.md. The documented absolute executable entrypoint also passed without a runner workaround. Public shared validate and resolve passed for both declared contracts.

Independent parent production smoke proved exact current creation, inert historical reading, BOM/CRLF-preserving historical append, current no-op upgrade, opaque metadata/source attribution, unsafe-request refusal, unknown/cross-family/reserved identity refusal, immutable-content and canonical immutable-ancestor refusal, and partial bulk persistence. Refused source bytes remained unchanged. No helper-only result substitutes for these actual operations.

Full command logs are in artifacts/evidence/review-0005/commands.json, smoke.json and bulk-and-refusals.json. The focused suite misses ill-formed request strings. Its passing result does not override SPEC-001.

## Sessions and limits

Fresh review coordinator: run/operation 506ebd1c-cc98-4dff-9cb8-9135305e0a62, pane t3nd. Fresh Standards: run/operation fb20e8e2-cbc4-4274-b077-6224b09757f1, pane t3nf. Fresh Spec: run/operation 903ecb8f-69a0-43b9-b08a-81eb15234d4f, pane t3ng. Both axes used independent depth-2 omp/herdr-app sessions. No failed pre-resource launch occurred. One native Spec wait timed out; observation showed active delivery, and the next wait confirmed completion. Both delivered identities and hashes were validated and acknowledged. Both owned child terminals were killed and removed. Resource observations confirmed shutdown for each run; see artifacts/evidence/review-0005/nested-resources.json.

No source, test, tracker, manifest or projection edits occurred. No commit, merge or push occurred. The source remained clean at the exact frozen commit/tree. Review logs and receipt publication stay in the designated surviving checkout. Parent smoke fixtures were removed. The Spec child reported residual /tmp fixtures; they are not services or workflow evidence. No concurrency stress, filesystem-race injection, or production narrative edit was performed. The parent retains tracker publication, integration and final session closure.

## Verdict

FAILURE. Standards: 0 findings, no worst issue. Spec: 1 finding; worst issue SPEC-001, P2.

Timestamp: 2026-12-03T04:51:17.891Z.

