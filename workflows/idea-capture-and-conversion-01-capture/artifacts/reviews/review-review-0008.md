# Exact-source review: capture and reopen an idea

## Verdict

FAILURE. Standards has no findings. Spec has one blocking P2 finding. Review completion is not implementation success.

## Frozen scope

- Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md (local-markdown).
- Initiative: tracker/initiatives/idea-capture-and-conversion/index.md.
- Source branch: feature/idea-capture-and-conversion-01-capture.
- Base branch: master.
- Frozen source commit: 12489cabd906cd85dfcd00c1e818e7988a5df99c.
- Frozen source tree: 23617dd34aa1483d7e1b036057a6a1aa3a773541.
- review_base_commit: 081a1f2bcae02817b7c1d6586044393753407398.
- Diff: git diff 081a1f2bcae02817b7c1d6586044393753407398...12489cabd906cd85dfcd00c1e818e7988a5df99c.
- Source workspace: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture.
- Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- Authority: workflows/idea-capture-and-conversion-01-capture/events/review-start-0007.yaml.
- Implementation: workflows/idea-capture-and-conversion-01-capture/events/implementation-0002.yaml and events/start-complete-0003.yaml.
- Draft: workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/pr-draft-implementation-0002.md.
- Timestamp: 2026-12-10T23:35:34.858Z.

### changed_scope

- `bun.lock`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/package.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/idea-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/idea-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`

### affected_contracts

- tracker-idea/v1
- tracker record validation and public records CLI
- shared-context-resolution/v1 idea and ideas resolution
- initiative-store route inheritance
- capturing-ideas skill
- Bun workspace dependencies and plugin registration

### integration_checks

- `mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`

## Standards

Standards: PASS. No blocking findings.

Hard rules: No documented standard violation found in the reviewed changes. The capture guidance uses the domain glossary's terms consistently. Ideas remain distinct from executable tickets. Exploration suggestions remain separate from concepts and coverage. The tracker owns record validation. Shared-context owns storage resolution and publication rules. The new guidance routes operations through those owners rather than introducing another record format.

Heuristics: No actionable baseline smell found. The new operation dispatcher follows the existing procedural style. Its small helper functions do not justify an abstraction-only refactor.

NO ADR applies. The authoritative docs/adr/index.md lists only the Pi Ink cleanup trust-boundary decision. That decision does not govern idea capture, tracker records, or storage routing. No missing ADR is evidence of a violation.

Scope: Commit 12489cabd906cd85dfcd00c1e818e7988a5df99c against merge base 081a1f2bcae02817b7c1d6586044393753407398. Read the complete changed implementation, schemas, documentation, and tests. Read the public records caller, resolver return path, and existing validator consumers. Compared the changes with AGENTS.md, CONTEXT.md, docs/agents/domain.md, and the authoritative ticket and initiative.

Validation: Static review only. Used git diff and mq with the required OKF import. No tests, reproductions, or full suites ran. No repository files or workflow receipts changed. This verdict covers Standards only; it does not establish functional acceptance.

## Spec

### SPEC-1 — P2 — blocking

Spec verdict: FAIL. Reviewed 081a1f2bcae02817b7c1d6586044393753407398...12489cabd906cd85dfcd00c1e818e7988a5df99c against tracker/tickets/idea-capture-and-conversion-01-capture.md and its initiative in the publication checkout.

P2 — Preserve unknown relationship metadata during approved corrections. File: mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts:69,76. Ticket requirement: ‘Preserve unknown authored metadata during approved updates.’ The schema explicitly permits unknown relationship properties. Concept updates merge existing properties, but relationship updates replace the entire array. A correction that supplies the same ticket reference and a corrected name silently removes its existing custom metadata.

Evidence: Ran `mise exec -- bun /tmp/spec-review-relationship.ts`. This isolated reproduction used public records.ts create, update, and read commands. Before correction, the relationship contained `custom: {source: "authored"}`. The approved request changed its name while retaining its canonical reference. Update succeeded, but both its result and the subsequent read omitted custom. Temporary repository data was removed.

Required fix: Preserve unknown properties on retained relationships when approved known fields change. Reject ambiguous corrections rather than silently discarding metadata. Verify through public create/update/read operations with both canonical and unresolved relationships carrying custom metadata. Keep an explicit relationship-removal path distinct from field correction.

NO ADR: docs/adr/index.md lists only the Pi Ink cleanup trust-boundary ADR. It does not govern idea capture or tracker records. The glossary and initiative supply the applicable domain rules.

Scope reviewed: capture instructions, tracker schema and validation, create/read/list/check/update paths, shared-context resolution, existing result validation, and focused behavior cases. Later Herdr, exploration, and conversion work was excluded. No repository files changed. No full suites ran.

Verification command: run the public create/update/read metadata-preservation regression in `mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`. Add canonical and unresolved relationship corrections with unknown metadata. This blocks acceptance because an approved name correction silently deletes unrelated authored data.

## Validation

- Required ideas.test.ts: 7 passed, 0 failed, 114 assertions. Covers repository/shared/mixed routes, external ticket adapter, historical routes, exact text, updates, duplicate IDs, execution fields, traversal, escaping symlinks, and unknown schema preservation.
- Existing record-schema.test.ts and dep-tree-markdown.test.ts: 16 passed, 0 failed, 72 assertions.
- Existing records.test.ts caller cases, filter `CLI failures retain|standalone ticket check`: 2 passed, 37 filtered out, 0 failed, 8 assertions.
- Scoped TypeScript: `mise exec -- bunx --no-install tsc --noEmit -p /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/typecheck-config-implementation-0002.json`: exit 0.
- Shared skill-contracts validator: capturing-ideas, reading-and-writing-tickets, and shared-context manifests passed.
- Independent reviewer reproduction used public create/update/read and observed lost relationship metadata.
- Aggregator reproduction: `mise exec -- bun /tmp/idea-review-metadata-proof.ts`: exit 0. Both canonical and unresolved relationships lost custom metadata after an approved name correction. Exit 0 means the defect reproduced, not that acceptance passed.
- No source or test files changed. No full suite or bundle-wide typecheck ran.

The implementation's retained capture-session-evidence-implementation-0002.json records real skill capture and separate-session public read/list. Their SHA-256 values match. Original text, stable concepts, separate suggestions and unresolved Moon Garden survived. This review consumed that evidence; it did not claim a new capture-session run.

Bundle-wide static checks previously encountered unrelated missing versioned imports in domain-modeling and research. The scoped check passed. No bundle-wide success is claimed.

## Integration assessment

Reviewed the public records caller, tracker validator consumers and typed resolver route mapping. Idea resolution selects the initiative route, not the executable-ticket adapter. Existing ticket and initiative selectors remain separate. The result envelope permits the new ideas field through its existing additionalProperties policy. Contract manifests resolve their authoritative definitions.

The selected base diff shows no additional changes in the assessed shared-context runtime and tracker contract manifest paths. Concurrent contract-inventory metadata work remains an integration hazard, not a demonstrated source defect. Recheck owner declarations and run the named integration check on the eventual combined candidate. A clean textual merge alone does not prove compatibility.

The coordination inventory remains incomplete because unrelated checkouts and legacy goal kinds are unavailable. That limitation does not establish a blocker for this frozen read-only review. Later Herdr, research, grilling and conversion slices are excluded.

## Independent sessions and cleanup

- Standards: fresh run fec3610f-d528-4ee3-b77f-2461aa0675dc, Tern block 287762808834. Typed result verified and acknowledged. Block closed; shutdown confirmed.
- Spec: fresh run 2927f9f1-5593-436f-9b6b-12566c321c01, Tern block 283467841538. Typed result verified and acknowledged. Block closed; shell, launcher and agent stopped.
- Spec resource observation still reports pending because harness-managed TypeScript language-server processes remain. Their PIDs are 168845, 168859, 168860 and 168873. The root language server has harness parent PID 16634, not the stopped axis launcher. Preserve these tool-managed resources. No review-owned application service was started. Do not interpret pending harness resources as confirmed total process shutdown.
- Parent-owned directory anchor and unrelated resources remain untouched.

Checksum-bound command and resource evidence: workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0008-evidence.log.

Summary: Standards 0 findings; no worst issue. Spec 1 finding; worst issue P2 authored relationship metadata loss.
