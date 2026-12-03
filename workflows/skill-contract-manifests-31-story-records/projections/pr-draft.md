# Story record implementation

## Source and ticket

Ticket: tracker/tickets/skill-contract-manifests-31-story-records.md.
Source commit: `6d1519c35289c312850949327ee65a82e5c223dc`. Source tree: `b413fadef316ef044b5695730e2acbdf8ae18ddf`.
Branch: `feature/skill-contract-manifests-31-story-records`; base: `master`.

## Problem and implementation

Story storage guidance defined persistent metadata but had no owner manifest or executable reader. The existing narrative workspace consumer now owns type-based story metadata. This implementation reuses `narrative-facet/v1` instead of defining a competing common story format.

The owning CLI creates current stories from complete authorised drafts, reads current and supported historical metadata, and appends authorised development notes through the shared safe writer. Creation preserves exact draft bytes. Additive revisions preserve existing YAML, choices, chronology, links, and authored narrative as an exact byte prefix. Reader output uses authoritative contract attribution outside raw metadataYaml.

## Compatibility and limits

Produces: explicit `narrative-facet/v1`. Accepts: explicit and unversioned common facets, plus the original unversioned five-field fallback as `story-record/v1`. The fallback is evidenced by Story Storage at `32f03b1de98d9a5de018ab21106e22fbc6395c65`. No upgrade edges exist. Missing identity/canon/era decisions prevent automatic fallback conversion. Unversioned common append requests also refuse undeclared identity conversion.

Ordinary scene prose, causal arc prose, and opaque assets remain unversioned. Narrative quality, canon truth, link existence and duplicate identity require the existing story process and workspace consumer. Commands do not claim cross-file facet/timeline transactions.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/contracts.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/examples/current.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/examples/historical.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/references/story-record-v1.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/references/story-records.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/story-architect/scripts/router.ts`

The commit hook changed writing bundle and marketplace metadata to `0.1.14`; both exact paths are listed above. No unrelated runtime preferences, tracker records, or workflow state changed in source.

## Exercised verification

- Public manifest validate and both contract resolutions passed.
- Actual owner create, read, no-op current upgrade, and append-note passed.
- Actual narrative workspace setup/reopen accepted produced stories and supported unversioned common records.
- Both historical readers preserved bytes; historical mutation and unsupported conversion refused writes.
- Unknown/dual/null identities, malformed or duplicate YAML, wrong type/prefix, immutable/evidence paths, invalid UTF-8/Unicode, symlinks, hard links and ordinary prose refused writes.
- Existing BOM/CRLF, comments, unsafe integer and signed-zero lexemes, narrative decisions, chronology and references survived persistence.
- Story/workspace suites: 12 tests, 140 assertions, exit 0.

Actual source-bound commands, stdout/stderr and checksums are in [operation evidence](../evidence/implementation-0002/final-operations.json) and [regression evidence](../evidence/implementation-0002/regressions.json). The reproducible smoke runner is [operations.ts](../evidence/implementation-0002/operations.ts). Earlier direct-import test runs failed to resolve version-qualified Ajv; permanent tests now use the existing CLI subprocess convention.

## Review and publication

Implementation only. No independent review or verdict exists. No merge, push, tracker completion, or mutable projection update was performed. The parent owns these steps and workflow metadata commits. No unresolved implementation questions remain.

## Services and handoff

Native child session: `01a23e0a-1583-7622-9d9e-b738d7b3fa6a`; pane: `t3qc`; assigned run/operation: `26c72dfa-7218-46e4-8c60-7272e4ecfec0`. Live resource observation registered LSP PID 43347. Normal `omp ps stop omp.lsp.mux --json` returned exited (143). No raw signal was sent. Agent/broker closure remains pending for the parent; do not infer total shutdown from delivery.

See [implementation report](../evidence/implementation-0002/implementation-report.json), [resource observation](../evidence/implementation-0002/resources-after-service-stop.json), and [start receipt](../../events/start-0001.yaml). The result receipt is `events/implementation-0002.yaml`.


## Latest finished state

FINISHED. Exact source `6d1519c35289c312850949327ee65a82e5c223dc` / tree `b413fadef316ef044b5695730e2acbdf8ae18ddf` passed [independent review](../artifacts/reviews/review-review-0005.md). Integration `a56faa20640b655002c8ab40a1eaa3c0bd372a25` and tracker completion are published on origin/master. All six criteria and five candidate-bound checks passed, including actual shared-workspace recognition of produced/revised stories.

[Terminal completion](../events/finish-complete-0014.yaml). Named source/candidate branches and workspaces removed; all four allocated runs stopped. Unrelated user files preserved.
