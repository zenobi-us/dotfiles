# Exact-source review: capture and reopen an idea

## Verdict

FAILURE. Standards has one blocking P2 finding. Spec has no blocking finding.
This verdict applies only to source commit 81c2ea4ae5a8c62978552e457ea7faffe4c9e91f and tree 773fc24e2edb7bbe4039fa4e17ec7036d583e6fe.

## Identity and authority

- **Timestamp:** 2026-12-11T02:59:58.760Z.
- **Ticket:** tracker/tickets/idea-capture-and-conversion-01-capture.md (local-markdown).
- **Initiative:** tracker/initiatives/idea-capture-and-conversion/index.md.
- **Source branch:** feature/idea-capture-and-conversion-01-capture.
- **Base branch:** master.
- **Review base:** ab279ca79dc58f9747500a16eb0bef49cdc7d086.
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-01-capture.
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- **Workflow:** workflows/idea-capture-and-conversion-01-capture, repository store.
- **Authority:** events/review-start-0025.yaml, attempt 5, after fix-complete-0024.
- **Reviewer:** OMP session 01a26305-14a7-75de-b8b7-91f2198da2e5, Tern block 511101108226.
- **Assigned run:** e2af4eba-7d16-4a5d-ade6-a9444c085fc5. Operation ID is the same.

Both checkouts share the real Git common directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git.
The source was clean at inspection. This review changed no source, test, configuration, tracker, or projection.
The receipt writer also requires the frozen clean source before publication.

## Scope

The comparison is the complete original implementation and every correction:

`git diff ab279ca79dc58f9747500a16eb0bef49cdc7d086...81c2ea4ae5a8c62978552e457ea7faffe4c9e91f`

The commits are 12489cab (capture), a0c482be (relationships), 5615efd4 (public results), and 81c2ea4a (concept metadata).
The review covers all 20 changed paths, not only the latest correction.

- **Changed path:** `bun.lock`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/package.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/SKILL.md`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/contracts.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/idea-v1.json`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/idea-schema.ts`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.ts`.
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`.

### Affected contracts

- **Contract:** tracker-idea/v1.
- **Contract:** tracker record validation and public records CLI.
- **Contract:** shared-context-resolution/v1 idea and ideas resolution.
- **Contract:** initiative-store route inheritance.
- **Contract:** capturing-ideas skill.
- **Contract:** Bun workspace dependencies and plugin registration.

Relevant public callers include records.ts, record-schema.ts, the shared-context CLI, and the existing result presenter.
Ideas remain separate from ticket and initiative arrays. The records CLI uses tracker-result/v2.
The review includes canonical validation, route inheritance, path containment, preservation, and public human references.

### Authoritative scope boundaries

The ticket requires explicit immediate capture and complete public create/read/list/check/approved-update operations.
It requires exact original text, stable concepts, separate suggestions, and named or canonical relationships distinct from coverage.
Idea storage follows the initiative route independently of the executable-ticket adapter.
Herdr browsing, research, grilling, and conversion belong to later tickets.
No implicit initialization, migration, claims, or workflow receipts belong to capture.

The reviewer read the canonical ticket, initiative, CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, and ADR index from the publication checkout.
The only indexed ADR concerns the Pi Ink cleanup trust boundary. It does not govern tracker YAML updates.
The owning idea operations reference supplies the preservation rule for the Standards finding.

## Standards

One documented preservation breach remains. Approved concept corrections retain metadata values but delete authored YAML comments inside the concepts list. The owning references/ideas.md promises that comments remain intact. A public-operation probe reproduced the loss of both a text-field comment and a nested custom-metadata comment. Preserve existing YAML nodes when changing concept wording or order. The reviewed relationship selectors, metadata protection, typed routing, public references, and change/publication reporting have no additional evidence-backed Standards findings. No heuristic smell warrants a separate finding. The only indexed ADR concerns Pi Ink cleanup and does not apply. This review did not rerun the parent's scoped suite or capture-session proof.

### STD-04 — P2 — Approved concept updates delete authored comments

**Classification:** Documented contract breach, not a heuristic smell.

**NO ADR:** The indexed Pi Ink cleanup decision does not apply to tracker records.
The tracker owner's preservation rule applies directly.

**Location:** mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts:85.
The concept reconstruction at lines 66–73 supplies plain objects to this assignment.

**Documented rule:** references/ideas.md states: “Identity, original text, unknown authored metadata, comments, and body remain intact.”

**Evidence:** An isolated record contained a comment on concept text and another comment on nested custom metadata.
The public approved update changed only the concept text.
The operation returned ok:true. The saved metadata value remained unchanged, but both authored comments disappeared.
The parent independently repeated the probe against the frozen source.
The checksum-bound comments log records true before and false after for both comments.
The existing test preserves a top-level comment, but it does not exercise comments inside the replaced concepts array.

**Cause and impact:** document.set replaces the complete concepts YAML node with reconstructed objects.
Those objects retain metadata values but cannot retain YAML comments.
An ordinary approved wording correction therefore deletes authored explanation outside the requested change.
This data loss blocks acceptance of the documented preservation contract.

**Required correction:** Select saved YAML concept nodes by stable ID.
Change only the approved text values, and reorder the retained nodes when requested.
Preserve comments on concept text and nested metadata.
Audit retained relationship nodes for the same whole-array replacement behavior.
Keep the metadata protections from STD-03 and the explicit relationship selectors from SPEC-1.

**Required verification:** Add public behavioral cases with comments on concept text and nested custom metadata.
Exercise wording changes and display-order changes. Assert retained comments, IDs, metadata, original text, and body.
Also exercise retained relationship comments during add/update/remove operations.
Run:

`mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`

The current suite passes despite the reproduced loss. A new preservation assertion must detect this failure before the correction.

## Spec

No evidence-backed Spec findings. Reviewed the complete 20-path change against the canonical capture ticket and initiative, including the original implementation and all corrections. The capture skill requires an explicit request, bounds expansion to supplied conversation, preserves the exact sentence, separates suggestions, and returns the saved reference and concepts without an approval interview. Public create/read/list/check/update operations and typed resolution satisfy this slice. Ideas use initiative storage independently of the executable-ticket adapter. Relationship edits preserve saved metadata and require unambiguous saved selections. Concept wording/order updates select saved IDs and copy only submitted text. Read/list/check and no-op updates report no changes or publication. Human references reach the existing presenter through the public references array. Herdr, research, grilling, conversion and converted-idea correction requirements remain outside this ticket. The retained real-skill capture/reopen evidence is historical; it is not new execution proof for the frozen corrections. No applicable ADR: the indexed Pi Ink cleanup ADR governs a different component.

No missing or incorrect requirement in the authoritative capture slice produced a separate Spec finding.
The Standards preservation breach remains blocking regardless of this result.

## Correction checks

- **SPEC-1:** Explicit relationship operations retain canonical and unresolved metadata. Ambiguous, absent, and repeated selectors reject before the record write.
- **STD-01:** Create and real updates report changed fields and required publication. Read/list/check and no-op updates report neither write nor publication.
- **STD-02:** Human create/read/list return canonical references through the existing presenter. List exposes every saved idea reference.
- **STD-03:** Saved concept IDs select existing metadata. Only submitted text changes. Null conflicts, nested replacements, and new unknown fields do not overwrite saved metadata.

These conclusions use current-source tests and independent probes. Earlier verdicts do not establish this verdict.
The original and earlier fix receipts establish history only.

## Source-bound validation

All current checks used source commit 81c2ea4ae5a8c62978552e457ea7faffe4c9e91f and tree 773fc24e2edb7bbe4039fa4e17ec7036d583e6fe. No source edits followed.

| Check | Observed result | Evidence |
|---|---|---|
| Public ideas.test.ts with --timeout 20000 | 15 passed, 206 assertions, exit 0 | review-review-0026-validation.log |
| Scoped TypeScript using retained typecheck-config-implementation-0002.json | Exit 0, no diagnostics | review-review-0026-typecheck.log |
| Canonical record-schema.test.ts | 6 passed, 49 assertions, exit 0 | review-review-0026-boundaries.log |
| Four selected resolver layout/path cases | 4 passed, 23 assertions, exit 0 | review-review-0026-boundaries.log |
| Independent comment preservation probe, repeated by parent | Both comments disappeared, metadata value survived, operation returned ok:true | review-review-0026-comments.log |
| Capture and tracker contract manifests | Both validated, exit 0 | Review transcript and receipt validation metadata |

The comment probe exit 0 means that the reproduction completed. It does not mean that comment preservation passed.
The evidence log retains the probe source so the observation remains reproducible after temporary script cleanup.
The Spec axis separately exercised exact CRLF text, metadata attacks, relationship transitions, rejected selections, and no-op results in an isolated repository.

The retained capture-session-evidence-implementation-0002.json records real capture and later-session public reopen proof on the original implementation.
This review inspected that historical evidence. It did not start new capture sessions or claim new live interaction proof.
The current public-operation tests exercise persistence and reopen after all corrections.

The reviewer did not repeat the slow 82-test boundary run or the known five-second timeouts.
The known unrelated domain-modeling/research import failures remain outside this scope.

### Declared integration checks

`mise exec -- bun test --timeout 20000 mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`

## Independent sessions

The Standards and Spec axes ran concurrently in new Tern sessions.
Standards used run 217b0ea0-85e6-4a99-9863-5007fe9972af, block 523986010114.
Spec used run 907ace6b-fe91-46f7-8a70-431f87b47ff6, block 532575944706.
Both delivered checksum-validated code-review-axis/v1 reports through assigned result-delivery/v2 contexts.
The parent checked their frozen source and complete changed-path coverage before acknowledgement.
The parent retained both reports separately and did not combine their rankings.
Full finding text exists only in this aggregate review artifact, apart from temporary transport reports.

## Coordination and integration limits

The original parent retains dispatch ownership. No competing source writer or proposed reservation was identified in the assigned authority.
The inspector reports the active phase-start as an interrupted review because external session liveness is not workflow state.
This reviewer is the assigned fresh child for review-start-0025, not a second dispatch.
Unrelated missing checkouts and legacy goal records limit inventory. They do not prove compatibility or block this read-only source review.

At inspection, master had no additional diff on the 20 changed paths from the frozen review base.
Later base changes can still affect public contracts, dependency metadata, registration, or generated outputs.
A future integration must combine this exact source with the then-current base and run the declared integration check.
A clean textual merge alone does not prove compatibility. This review performs no merge or publication commit.

## Resources and delivery

Both axis blocks closed after typed result validation and acknowledgement.
Their shell and OMP process identities report stopped.
Harness-managed TypeScript language servers remain alive and untouched, as instructed.
Resource observers therefore report pending shutdown, not complete process cleanup.
No owned application service started or remains. The parent owns this reviewer block and must close it after result validation.
The resources log retains the before/after observations and exact remaining process identities.
Temporary probe repositories were removed. No source commit, merge, push, claim, tracker comment, or projection update ran.

## Axis summary

Standards: one P2 blocking finding, STD-04. Spec: zero blocking findings. Overall verdict: FAILURE.
