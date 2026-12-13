# Exact-source review: Capture and reopen an idea

## Verdict

SUCCESS. No blocking findings on either axis. This verdict applies only to fe73fddd84943add65f2debf6f241206db730620, tree 90c1e7fb910996e2f58da90e7224f9226940d4af.

## Source and authority

Timestamp: 2026-12-13T06:33:23.959Z.
Canonical ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md, local-markdown.
Initiative: tracker/initiatives/idea-capture-and-conversion/index.md.
Source: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture-resolved.
Source branch: feature/idea-capture-and-conversion-01-capture-resolved. Base branch: master.
Publication checkout and alignment root: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
Workflow: workflows/idea-capture-and-conversion-01-capture, repository store. Alignment, tickets, initiatives and workflows use repository routes. Evidence follows workflows; sources follow alignment.
Both checkouts share /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git.
Authority: events/source-approval-0043.yaml and events/review-start-0044.yaml, attempt 8. Result: review-0045.
The operator approved the exact resolved source. Historical verdicts remain unchanged and were not inherited.

Exact comparison: git diff 2d0f41d49ac3719d6aa247d3fd6beff3c1c9227e...fe73fddd84943add65f2debf6f241206db730620.
Reviewed original implementation and corrections 12489cab, a0c482be, 5615efd4, 81c2ea4a, 1493e948, 976e7a20, plus resolved-base metadata commits f49a8086 and fe73fddd.

### review_base_commit

2d0f41d49ac3719d6aa247d3fd6beff3c1c9227e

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

`mise exec -- bun install --frozen-lockfile --ignore-scripts`

`mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.test.ts`

`mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.test.ts -t CLI failures retain|standalone ticket check`

These three checks remain the integration contract. The frozen-lockfile install is candidate preparation, not behavior proof. This review did not repeat installation.

## Standards

Standards review — SUCCESS

No blocking findings. No documented-standard violations or material heuristic smells found.

Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md, in the publication repository /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
Branch: feature/idea-capture-and-conversion-01-capture-resolved.
Reviewed commit: fe73fddd84943add65f2debf6f241206db730620.
Reviewed tree: 90c1e7fb910996e2f58da90e7224f9226940d4af.
Comparison: 2d0f41d49ac3719d6aa247d3fd6beff3c1c9227e...fe73fddd84943add65f2debf6f241206db730620.
Timestamp: 2026-12-13T06:30:58Z.

Documented standards

I inspected all 20 changed paths and the relevant resolver, validator, CLI, result-contract, and presentation consumers. The review used AGENTS.md, publication domain documents, canonical ticket/specification, and owner contracts.

The current implementation retains saved concept metadata and YAML nodes. Relationship operations preserve unselected records and reject ambiguous, missing, or repeated selections before replacing record bytes. Suggestions reuse saved scalar nodes in first-unmatched order. Read, list, check, and unchanged updates report no changes or publication. Human output receives canonical references through the supported references field. Machine output retains tracker-result/v2 and a distinct ideas array. Metadata versions agree between plugin and marketplace entries.

Heuristic smells

None worth reporting. The added record module owns one coherent responsibility. No speculative abstraction or repeated cross-module behavior warrants a blocking correction.

Validation and limits

This was a read-only static review, including LSP reference inspection. I ran no tests or typecheck; the parent owns those checks. I changed no source, tests, configuration, tracker, or workflow records. Historical verdicts did not determine this verdict. This review does not approve integration with the then-current base or renew historical capture-session proof.


## Spec

Spec review: SUCCESS. No blocking findings.

Ticket: idea-capture-and-conversion-01-capture. Canonical publication record: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/tracker/tickets/idea-capture-and-conversion-01-capture.md.

Reviewed branch: feature/idea-capture-and-conversion-01-capture-resolved. Reviewed commit: fe73fddd84943add65f2debf6f241206db730620; tree: 90c1e7fb910996e2f58da90e7224f9226940d4af. Comparison: 2d0f41d49ac3719d6aa247d3fd6beff3c1c9227e...fe73fddd84943add65f2debf6f241206db730620. Timestamp: 2026-12-13T06:31:05Z.

Scope: all 20 changed paths, their public tracker and resolver interfaces, and affected consumer references. Requirements came from the canonical first ticket and relevant initiative decisions. Later Herdr, research, grilling, and conversion slices were excluded.

The capture guidance requires explicit intent, bounded conversation input, immediate persistence, exact original text, stable concept IDs, and separate suggestions. Public record operations support validated create, read, list, check, and approved updates. Resolver targets use the initiative store independently of the ticket adapter. Existing routes retain their interpretation.

The implementation retains saved concept metadata and YAML nodes during wording and order updates. Explicit relationship operations preserve retained metadata and reject missing, ambiguous, or repeated selections before record writes. Suggestion edits retain matched scalar nodes in saved occurrence order. No-op results report null changes and publication. Human results expose idea references through the supported references field.

Validation: read-only diff, schema, guidance, and consumer inspection, including LSP references. I ran no tests or compiler checks; the parent owns those checks. Historical capture proof was not treated as fresh verification. This verdict applies only to the frozen source, not later base integration. No source, tracker, workflow, test, or configuration files were changed.


## Independent correction checks

SPEC-1: Explicit relationship add/update/remove retains canonical and unresolved metadata. Ambiguous, absent, and repeated selectors reject before record writes. No replacement-array shim remains.

STD-01: Real writes report changed fields and truthful required/local-only publication. Reads, lists, checks and no-op updates report null changes/publication. No commit or push is claimed.

STD-02: Public human create/read/list exposes all canonical references through the existing supported references field. Machine results remain tracker-result/v2, with ideas distinct from tickets and initiatives.

STD-03: Saved IDs select saved concepts. Approved text/order changes cannot overwrite saved metadata with null, replacement objects, or new submitted metadata. Ignoring unknown submitted fields satisfies preservation; whole-submission rejection is not required.

STD-04: Saved concept and relationship nodes retain block, inline and nested metadata comments. Public tests exercise wording/order and relationship operations. The additional probe confirms that unrelated scalar changes retain these nodes and comments. Rejected changes and no-op updates preserve exact bytes.

STD-05: Retained suggestion nodes and the sequence preserve comments through append/reorder. Duplicate values select the first unmatched saved occurrence. Removal drops the unmatched later occurrence and its comments. Public tests cover unrelated edits, exact no-op bytes, metadata and body. No IDs, schema additions or duplicate-value rejection were added.

NO ADR applies. The authoritative ADR index contains only the unrelated Pi Ink cleanup trust-boundary decision.

## Source-bound validation

All fresh behavior and compiler checks used fe73fddd84943add65f2debf6f241206db730620, tree 90c1e7fb910996e2f58da90e7224f9226940d4af. No source edits occurred.

| Check | Result | Evidence under artifacts/snapshots |
| --- | --- | --- |
| ideas.test.ts and record-schema.test.ts, --timeout 20000 | 24 pass, 0 fail, 432 assertions; exit 0 | test-review-0045.log |
| records.test.ts, filter CLI failures retain or standalone ticket check | 2 pass, 37 filtered, 8 assertions; exit 0 | callers-review-0045.log |
| Source bundle TypeScript with typecheck-config-resolution-0043.json | Exit 0; no diagnostics | typecheck-review-0045.log |
| Public CLI preservation probe | All assertions passed; exit 0 | probe-review-0045.log |
| Capture, tracker, shared-context and worktree manifest validators | All returned success | contracts-review-0045.log |

The probe checks an unrelated title edit with concept, relationship and suggestion comments together. It checks CRLF original text and authored body. It also checks ignored submitted concept metadata, relationship and suggestion exact no-ops, duplicate concept rejection and repeated relationship rejection. The evidence log retains its complete source. Temporary script and repository were removed.

LSP references identified the public records caller and existing validator/resolver consumers. Idea routing only adds explicit idea/ideas targets; existing target branches remain unchanged. Result-schema additional properties permit the distinct ideas array and supported references field. Dependencies and plugin versions agree in the changed metadata. No fresh UI or capture session ran. The retained capture-session-evidence-implementation-0002.json remains historical real capture and later-session reopen proof. Current public tests establish persistence after all corrections.

## Integration and coordination limits

Accepted base reconciliation de31ed2 remains separate input. The only manual merge conflicts concerned generated plugin versions. Current agent-core and marketplace versions agree at 0.1.56. No concrete current base defect was found.

The original parent retains dispatch ownership. The inspector's interrupted-review recommendation describes an assigned phase-start without a result; this session is that assigned reviewer, not a second dispatch. Incomplete inventory from unrelated missing checkouts and legacy goal kinds proves neither global compatibility nor a source blocker.

Future integration must combine this exact source with the then-current base. Recheck public contracts, route metadata, dependency lock and plugin registration, and execute all three preserved integration checks on that candidate. A clean textual merge alone is not compatibility proof.

## Independent sessions and cleanup

Standards: run e759d915-39c4-4293-beaf-6d8f2750dde8, Tern block 1881195675650.
Spec: run 18b9cf0d-f423-4092-b4ab-4c7272d4fff2, Tern block 1885490642946.
Both fresh sessions ran concurrently. Their checksum-validated prose references used result-delivery transport, not workflow events or an invented review-body schema. Both reports remain separate above.

Both owned blocks closed. Their launcher and OMP processes are stopped. Resource reports remain pending because harness-managed TypeScript language servers continue under the harness parent. The before/after JSON reports and lsp-preserved-review-0045.log identify them. They remain untouched. No application service started or remains. The parent owns this reviewer block and its closure.

No source, tests, configuration, tracker, manifest or projection changed. No commit, claim, merge, push or finish ran. The writer independently verifies frozen clean source before publishing this result.

## Axis summary

Standards: 0 findings, no worst issue. Spec: 0 findings, no worst issue.
