# Implementation evidence

Ticket: tracker/tickets/idea-capture-and-conversion-06-to-tickets.md
Source commit: 01fa62976d7344a981a2e8e0af8282cc1c83191a
Source tree: 029e0677ffc36908471106aa682a7ea4886bd871

## Delivered behavior

- Add explicit canonical-idea /to-tickets conversion with complete breakdown approval, separate from persisted concept-coverage confirmation.
- Extend the normal destination writer for whole-plan create/update, optional existing-initiative membership and exact partial persistence outcomes.
- Reuse complete membership and dependency validators over proposed records before any write. Preserve existing IDs, work state, metadata, intent, comments, specification and unrelated children.
- Require containing-initiative publication for ticket coverage, including split stores. Parentless tickets remain valid and need no initiative.
- Fix the shared named-section updater so adding a missing section preserves frontmatter, intent and discussion.

## Verification

| Check | Observed result |
|---|---|
| Coverage and normal graph tests | 39 pass, zero failures |
| Affected record callers | 5 pass, zero failures; 37 unrelated cases filtered |
| Actual records CLI bundle | Pass |
| Release metadata and owner contracts | Pass |
| Actual-module typing | Three retained preintegration diagnostics; nonzero |
| Final local review | Standards pass; Spec pass; no hard or blocking findings |

All behavior checks ran after the final source edit. The normal commit hook included matching plugin and marketplace version 0.1.57. The selective commit output listed the selected ten feature files; actual committed scope includes the hook's two release files. This discrepancy was reported through report_issue.

## Genuine playbook acceptance

The original sealed ticket05 fixture remains unchanged. Its archive SHA-256 is d36b9b5fb1f02524db4d32e7e4cd2f8d2fba8c6c3afc96408b36d2656c8f6922. Read-only Git-object extraction selected the exact preconversion snapshot 27948ec56c80a756937544dd335723f270999915. An external isolated fixture retained the same repository identity, original sentence, concepts, meanings, questions, genuine operator answers and grilling confirmations. All fourteen original records have byte/mode evidence. Only the three approved mutable records changed; every original exploration record remained byte-equal. No nested Git directory is stored in tracked evidence: the complete final fixture is a checksum-bound tar archive. The original and live fixture remain safely retained outside the project.

The user explicitly typed /to-tickets tracker/ideas/manual-notes.md and approved complete breakdowns A and B through functions.ask. Both genuine answers are retained separately from deterministic simulated test answers.

A created retain-reopen-notes without a parent, blockers or a new initiative. After local publication, proposal 859f3e93-cf7a-49a1-98b8-3d067fcba239 received a separate genuine coverage confirmation. A later public read, status and done-list returned done with 2/2 concepts, backed only by that ticket.

B updated existing-note-fixture acceptance criteria and created verify-note-reopening in the existing retained-interview-notes initiative. Its direct blocker is retain-reopen-notes. Normal discovery validates the parent field and index link. Removing only the approved new link from the resulting initiative is byte-equal to the prior index. Existing specification, metadata, discussion and child survived. The existing ticket retained its ID, title, state, intent and discussion. Both generated tickets and the existing fixture remain unclaimed.

After all three affected records were committed locally, proposal 00bd2cc3-7a91-4f19-96c5-b149cf867588 received another separate genuine coverage confirmation. A fresh process returned done, 2/2, and canonical ticket links for both proposals. The graph returns the correct direct blocker. Linked confirmed interviews reopen through public exploration reads. Later reads, coverage status and discovery also pass with env -i: no host, application, multiplexer, delivery, or agent variables. Mise warned about the absent DOTFILE_REPO_ROOT but the operations succeeded. No upstream exists and no remote push is claimed.

One real existing-ticket update failed before any destination persisted because the shared section updater mishandled an absent heading. Its exact request, failed result and stack are retained. The root cause was fixed and regression-tested. The same approved request then completed through the normal owner; no approval, source concept or original interview was rewritten.

## Boundaries and limitations

- Actual-module typing retains exactly three unchanged worktree/preintegration.ts diagnostics (87:106,175:68,175:98). No changed-module diagnostics appeared.
- The broader manifest typecheck also reported unrelated domain-modeling and prior grilling-test diagnostics. Its nonzero result is retained, not relabeled green.
- The inherited full records.test.ts legacy canonical-identity failure was not rerun. Five affected caller tests pass; 37 unrelated cases are explicitly filtered. Prior independent baseline evidence remains canonical.
- Configured TypeScript LSP failed to initialize for actual references; retain the original tool output. No fake reference result or global environment repair was used.
- Real acceptance is committed local-only in an isolated routed repository. It has no upstream and was not pushed. No generated ticket was implemented, claimed, reviewed or finished.
- One optional local standards smell remains: the publication parent walk resembles membership parent navigation. It is not a hard finding or behavior blocker.

## Artifact map

- inventory.json binds each retained log, request, real answer, public result, review model record, acknowledgement, shutdown observation and fixture archive.
- validation-checks.json records scoped commands, exits and exact source identity.
- source-files.json binds the twelve committed changed files.
- real-preservation-proof.json binds original byte/mode preservation, genuine consent and final public status.
- local-review-final.md retains both final axis reports without converting them into an independent phase verdict.

No source integration, source push, source finish, tracker completion or generated-ticket execution occurred. Parent owns independent review, later phases, shutdown and acknowledgement.
