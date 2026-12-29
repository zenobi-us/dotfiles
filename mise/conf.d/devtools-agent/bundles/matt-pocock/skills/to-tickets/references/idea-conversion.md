# Convert a canonical idea into tickets

Run this branch only after the user explicitly invokes `/to-tickets` with a canonical idea reference. Use skill interaction and public tracker operations. No application shell, graphical interface, multiplexer, or worktree is required.

## Read and gate

1. Resolve the current repository and idea through shared-context. Read the tracker owner's idea, grilling, coverage, initiative, and store references. Resolve its installed directory as `TRACKER_SKILL_ROOT`. Invoke its absolute `scripts/records.ts` with an absolute `--repository`. Use the actual routed store; never construct paths.
2. Read the idea through `records.ts read --idea <id>`. Verify its canonical reference. Read linked explorations through `exploration read`. Current concepts define scope. Retain the exact original sentence and confirmed conclusions. Unapproved suggestions are not requirements.
3. Run `exploration status` with `idea_ref`. Every current concept must pass completed grilling and clarification checks, including concepts outside a proposed partial conversion. If the gate fails, report affected concepts and leave every destination unchanged. Do not start grilling automatically or publish a partial plan.

## Present the complete breakdown

1. Reuse the ordinary vertical-slice rules and documentation assessment. Each slice must deliver complete, independently verifiable behavior. Include its title, new or existing identity, intended content changes, acceptance criteria, and direct start-time blockers. Sequence is display order only. Do not infer edges from shared files or display order.
2. For existing destinations, read their full intent, metadata, work state, comments, blockers, and membership through normal discovery. Preserve everything outside approved changes. Keep IDs. Do not silently migrate legacy records or reparent an existing hierarchy.
3. Tickets-only is valid. Do not create an initiative or force a parent. If the user selects an existing initiative, disclose the membership change in the breakdown. Preserve its specification, discussion, unknown metadata, and unrelated children.
4. Present the COMPLETE numbered breakdown, including direct edges and membership. Ask the ordinary granularity, merge/split, and dependency questions. Iterate until the actual user approves it. Retain the exact question, answer, and conversation reference. Coverage approval cannot retroactively approve undisclosed slices. A default, grilling answer, agent suggestion, or simulated test response is not user approval.

## Write through the normal owner

1. Read the current idea hash. Use `records.ts coverage write` with `idea_ref`, `expected_sha256`, `invocation: "/to-tickets"`, and `breakdown: {destinations, confirmation}`. The confirmation is `{approved: true, question, answer: {text, source}}` from the actual breakdown approval. Send the whole approved plan once. The owner repeats the all-concept gate before any destination write.
2. Each create destination has `operation: "create"`, `kind: "ticket"`, stable `id`, current `record` metadata, and complete `body`. New tickets remain `unclaimed`; parent is optional. Each update has `operation: "update"`, the existing identity and destination `expected_sha256`, plus approved `sections` and optional `planning`. Sections update named specification sections, not Comments or Tickets. Planning permits only `blocked_by`, `sequence`, and approved membership in an existing initiative. Preserve existing work state and unrelated intent.
3. The tracker owns coordinated membership and full-graph validation. It rejects duplicate destinations, missing or ambiguous blockers, self-edges, cycles, and inconsistent membership before writing any destination. It updates both child parent fields and initiative ticket links. Scalar `records.ts update` is not a membership transaction. Do not add raw file writes or another graph/schema implementation.
4. Inspect `persisted_records`, validation, and publication separately. On partial failure, report the exact saved references and hashes. Preserve pending state; do not retry an exclusive create or infer success. Follow normal store publication rules for every affected ticket and initiative. `publication: required` is not publication. Then read every destination through `destination read` and normal graph discovery. Required publication or membership failure blocks new coverage.

## Confirm coverage separately

1. Use the shared `coverage propose` operation with current idea hash and explicit invocation. Map current concept IDs to canonical persisted ticket references and explain coverage. The owner binds exact destination bytes and current meanings. A related record does not establish coverage.
2. Show the saved proposal, actual ticket references, concept meanings, and coverage explanations. Ask the user whether those exact saved tickets cover those concepts. Obtain a SEPARATE genuine coverage answer after publication. One answer can confirm multiple mappings. Breakdown approval, prior grilling consent, defaults, and simulated answers cannot substitute.
3. Use `coverage confirm` for the persisted proposal ID, latest idea hash, and actual confirmation provenance. If destination bytes or concept meanings changed, propose again and obtain fresh confirmation.
4. Publish the changed idea when required. Reopen through fresh `read`, `coverage status`, and `list --ideas --status done` operations. Report authoritative status, counts, canonical links, publication, and incomplete work. Full confirmed ticket coverage marks the idea done immediately. No initiative, implementation, claim, review, merge, or finish is required. Partial coverage stays open.
5. Deliver the owner's current `tracker-result/v2` through result-delivery only at the required final boundary. Never claim, implement, review, or finish generated tickets as part of conversion.
