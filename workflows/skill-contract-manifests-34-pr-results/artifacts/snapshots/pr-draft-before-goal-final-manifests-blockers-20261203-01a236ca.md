# Adopt contracts in derived PR results

Implementation draft for parent review. This phase did not open, publish, reply to, resolve or merge a PR.

## Source

- **Ticket:** `skill-contract-manifests-34-pr-results`.
- **Commit:** `3c4b08d0423bd6683a25e48a299b792e55faec72`.
- **Tree:** `a6b3992cade085ff9a2e5b803fbec9b94031c5d7`.
- **Branch:** `feature/skill-contract-manifests-34-pr-results`.
- **Base:** `master`.
- **Assessment:** `owner-request-17`, pinned to `32f03b1de98d9a5de018ab21106e22fbc6395c65`.

## Delivered behavior

The PR skill now identifies and validates its derived JSON results. Native GitHub formats remain unchanged.
The [owner guidance](../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/contracts.md) records every producer, reader, authority and exclusion.

| Contract | Production | Executable acceptance |
| --- | --- | --- |
| pr-metadata/v1 | meta | Metadata formatter |
| branch-verdict/v1 | branch validate/build | Router validity selection |
| pr-review-state/v1 | threads list | Thread formatter and watch assessment |
| pr-watch-event/v1 | watch | Router exit selection |
| pr-thread-reply/v1 | threads reply | None; output only |
| pr-thread-resolution/v1 | threads resolve | None; output only |
| pr-line-comment/v1 | threads comment | None; output only |

Owned readers require the exact current identity. They reject missing, null, unknown and conflicting identities before interpretation.
They preserve unknown extension metadata. Source author, body and location fields remain authoritative.
There was no saved-result import operation. This change adds no historical import, legacy detector, conversion or mutation authority.
Existing unversioned stdout can remain stored unchanged, but current owned readers do not interpret it.

The [thread producer](../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/threads.ts#L310-L334) now reads nested comment pages as well as thread pages.
Its source-bound baseline omitted the last comment in a 101-comment fixture. The current configured command returned all comments with exact bodies and source authors.
The [watch reader](../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/watch.ts#L106-L115) rejects review state for another PR.
The [owner validator](../../../../mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/results.ts#L18-L55) checks identity, structure and meaningful count invariants without rewriting input.

## Verification

All checks ran against the committed source above. Exact argv, cwd, expected exit and actual exit are in the checksum-bound [evidence index](../evidence/implementation-0002/index.json).
The [summary](../evidence/implementation-0002/summary.json) lists all 26 recorded command observations.

| Check | Observed result |
| --- | --- |
| Configured metadata entrypoint | Correct branch, changed file, PR number and title from isolated native inputs |
| Configured thread entrypoint | Two threads; one unresolved; 101 exact nested bodies; reviewer filtering and pagination |
| Configured watch entrypoint | Typed closed event; expected exit 12 |
| Configured branch build/validate | Correct constructed name; typed invalid verdict for reserved base branch |
| Cross-repository PR input | Refused after repository lookup; no review request followed |
| Owned metadata/review readers | Current records accepted; unknown, conflicting and malformed identities refused; eight saved files byte-identical |
| Authored fixture files | Exact bytes unchanged after operations |
| Source-bound baseline operation | Nested comment truncation reproduced at the assessment commit |
| Checkout with existing node_modules | Configured executable remained runnable with dependency flags |
| Permanent regression suite | Two tests passed; no failures |
| Public manifest validator | All declarations validated; all seven contracts resolved independently from /tmp |

The fixture isolated GH configuration and used invalid fixture-only credentials. It rejected every unknown command and every mutation request.
The preserved request log contains no mutation query, POST, PATCH or DELETE request.
These observations prove fixture behavior, not live GitHub behavior.

## Scope and limits

- **Mutation checks:** No reply, resolve, comment, publication or other PR/review write command ran. Those commands were outside verification authority.
- **Historical inputs:** No historical result reader existed. No legacy import or conversion was invented.
- **TypeScript:** LSP initialization failed because a valid TypeScript installation was unavailable. No typecheck is claimed.
- **Services:** The owned LSP mux service stopped through its scoped service command. Parent owns child pane closure and broker natural exit.
- **Publication:** This phase committed source only. Parent owns workflow metadata publication and every later phase.
- **Questions:** No unresolved implementation question remains.

## Changed files

- **Source path:** `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/SKILL.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/contracts.json`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/contracts.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/contracts/results.schema.json`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/github-api.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/branch.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/create.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/resolve.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/watch.md`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/branch.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/meta.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/threads.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/watch.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/fixture.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/pr.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/reader-scenarios.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/results.test.ts`.
- **Source path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/results.ts`.

The commit hook changed the developer plugin and global marketplace metadata at the first two paths above.
No preferences, mods, tracker state, workflow projections, retired skills or unrelated artifacts changed in source.

## Evidence

The [complete evidence index](../evidence/implementation-0002/index.json) binds every artifact by SHA-256 and byte count.
It includes raw command observations, fixture request logs, preserved records, the source-bound smoke operation and the resource observation.
No full logs are embedded in the phase receipt. Parent review remains required.


Parent accepted exact-source review SUCCESS; receipt `review-complete-0006`. Source unchanged; finish remains required.


FINISHED. Published integration `43538e0099b57949c3f4f1ab78af9a6b9013751e`; canonical ticket completed. Terminal proof: `events/finish-complete-0014.yaml`. Named owned cleanup and installed-base safe CLI smoke passed.
