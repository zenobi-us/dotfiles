# Convert a canonical idea into an initiative

Run this branch only after the user invokes `/to-spec` with a canonical idea reference. Do not interview again or start grilling as a detour. Do not use a multiplexer, application shell, or worktree to run conversion.

## Read and gate before writing

1. Resolve the current repository and idea through shared-context. Load `reading-and-writing-tickets`, its idea, exploration, grilling, coverage, and initiative references. Resolve that installed skill directory as `TRACKER_SKILL_ROOT`. All script paths below belong to that skill, not the caller repository. Invoke its absolute `scripts/records.ts` from the target repository with an absolute `--repository`.
2. Read the idea through `records.ts read --idea <id>`. Verify the returned canonical reference. Read linked explorations through `records.ts exploration read`, not guessed paths. Use current stable concepts as required scope. The original sentence and expansion supply context. Unapproved suggestions are not requirements or completion blockers.
3. Run `records.ts exploration status` with `{"idea_ref":"<canonical-ref>"}`. Every current concept must have `completed_grilling: true` and no unresolved clarification, even if the proposed coverage is partial. If any prerequisite fails, name the affected concepts, leave all destinations unchanged, explain the missing prerequisite, and wait for user direction. Do not auto-start grilling, ask a replacement interview, or create a partial initiative.

## Create or update through the tracker

1. Select a new or existing normal initiative. For an existing initiative, use the tracker's normal read/discovery to retain its identity, full specification, discussion, and children. Do not implicitly migrate a legacy specification ticket. Obtain explicit migration approval through the owning procedure if needed.
2. Synthesize the specification from current concepts and confirmed exploration conclusions. Use the ordinary to-spec template. Reuse confirmed testing decisions; ask only for an actual missing decision. Do not repeat answered grilling questions.
3. Use `records.ts coverage write`, not a direct file write. Pass the current idea hash, `idea_ref`, `invocation: "/to-spec"`, and a `destination` request. The tracker repeats the complete pre-write gate. Create uses `operation: "create"`, `kind: "initiative"`, `id`, current `record` frontmatter, and complete `body`. Update uses `operation: "update"`, the same identity, current destination `expected_sha256`, and a `sections` map of approved specification changes. Omitted sections, metadata, Tickets, and Comments remain intact. Follow the current initiative owner for any legacy upgrade or coordinated membership change.
4. Inspect `persisted`, validation, and publication separately. On failure, report exact saved records and incomplete work. Do not repeat an exclusive create. Apply the actual resolved store's publication rules. A required publication result is not proof of publication. Read back through `records.ts destination read` and normal tracker discovery before proposing coverage.

## Propose and confirm coverage

1. Use `records.ts coverage propose` with the current idea hash, explicit invocation, and mappings. Each mapping names a current `concept_id`, explains its coverage, and selects the discovered canonical destinations by `kind`, `id`, and `ref`. The tracker binds current meanings and exact persisted destination proof. Related links and checked boxes are not coverage.
2. Show the actual persisted initiative reference, proposal ID, current concept meanings, and coverage explanation to the user. Present the exact saved proposal question, including its ID and complete mappings. Ask that question without changing it. One genuine answer can confirm several mappings. Grilling answers, implementation approval, broad consent, preselected defaults, and simulated pressure inputs do not confirm coverage.
3. After an explicit positive response, use `records.ts coverage confirm` for that persisted `proposal_id` with the latest idea hash. Include `confirmation: {approved: true, question, answer: {text, source}}`. Preserve the actual answer and its new message reference. Repeat the saved proposal’s exact question. Never reuse a prior coverage answer source, even after current grilling or with an updated question. Repeated yes wording is valid only for a genuinely new answer. Historical pending proposals without a saved question require a new proposal and new consent. Never generate approval or use another conversation's answer. If scope or destination changed, propose again and obtain new confirmation.
4. Publish the changed idea when required. Then read the idea, run `coverage status`, and list `--ideas --status done` through fresh public operations. Trust the owner's resulting status, counts, and checked coverage projection. Do not calculate completion yourself or set checked/status fields. An initiative alone can cover every concept and finish conversion. No child tickets or implementation are required. Partial coverage remains open and retains valid proof. Failed publication never grants new coverage.
5. Return the canonical idea and initiative references, covered/total counts, observed publication, and any incomplete state. Deliver the owner's current tracker result through result-delivery only at the required final boundary.

## Common mistakes

- A ready subset does not waive the all-concept pre-write gate.
- A related record, manual checkbox, or old confirmation does not establish current coverage.
- An exit code or `publication: required` does not prove publication.
- A specification is an initiative, not an executable ticket or separate spec document.
