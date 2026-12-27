---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-03-research
receipt_id: start-result-ef9e39d8-d816-4609-99ff-7b0e7ec755d6
source_commit: 604ace9f9b8d9ad4e75def16b69d6842a723dd2f
source_tree: 80b92a51192bec5bcca499208a2a89d818de2cd6
---

# Research ideas and attach concept evidence

## Ticket and problem

[Ticket](../../../../tracker/tickets/idea-capture-and-conversion-03-research.md) adds real research for canonical ideas. The previous research skill had no stable concept selection, idea-owned exploration storage, or supporting-link operation.

[Initiative](../../../../tracker/initiatives/idea-capture-and-conversion/index.md) keeps research separate from grilling and conversion. No application shell, graphical interface, or multiplexer is a product dependency.

## Implementation

- Prepare the whole idea or selected stable concept IDs from current authoritative records.
- Resolve idea-owned exploration collections and files through the initiative route and configured tracker layout.
- Persist immutable versioned selections and cited findings through tracker-owned operations. Validate owner identity, freshness, concept boundaries, and safe paths.
- Attach only CITATION and NEEDS CLARIFICATION links to relevant concepts. Keep summaries in exploration records and preserve idea scope, text, checkboxes, metadata, comments, body, and status.
- Return saved research accurately when later attachment fails. Keep read access to historical research even if its idea changes or disappears.
- Add a real interface-independent research playbook and preserve standalone research.

Source commits: `b093bb3ee6366fd178c8729e13d5022bf42c437e` and `604ace9f9b8d9ad4e75def16b69d6842a723dd2f`.

## Changed files

All paths below are under `mise/conf.d/devtools-agent/bundles/`.

- `agent-core/skills/shared-context/references/contracts.md`
- `agent-core/skills/shared-context/references/layout.md`
- `agent-core/skills/shared-context/scripts/shared-context/cli.ts`
- `agent-core/skills/shared-context/scripts/shared-context/lib.ts`
- `agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts`
- `matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `matt-pocock/skills/reading-and-writing-tickets/references/contracts/exploration-selection-v1.json`
- `matt-pocock/skills/reading-and-writing-tickets/references/contracts/exploration-v1.json`
- `matt-pocock/skills/reading-and-writing-tickets/references/explorations.md`
- `matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.ts`
- `matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.test.ts`
- `matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `matt-pocock/skills/research/SKILL.md`
- `matt-pocock/skills/research/contracts.json`
- `matt-pocock/skills/research/how-to-research-ideas.md`
- `matt-pocock/skills/research/references/idea-research.md`

## Validation

| Check | Result | Evidence |
| --- | --- | --- |
| Exploration public API and CLI behavior | 10 passed | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/exploration-tests-02.log) |
| Relevant public idea callers | 5 passed | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/idea-callers-02.log) |
| Resolver layout and safe paths | 6 passed | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/resolver-layout-02.log) |
| Resolver API callers | 4 passed | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/resolver-api-callers-02.log) |
| Focused TypeScript check with owner declarations | Passed | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/focused-typecheck-02.log) |
| Tracker, research, and resolver contract manifests | Passed | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/contracts-02.log) |
| Both new contract definitions | Resolved | [Log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/exploration-contract-resolution-01.log) |
| Real selected-concept then whole-idea research | Passed; records removed | [Full command trace and cited records](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/research-playbook-smoke-01.log) |
| Package-defined typechecks | Unrelated existing errors remain | [Tracker](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/tracker-typecheck-02.log), [context](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/context-typecheck-02.log) |
| Initial four-file anchor run | 77 passed; 4 existing migration cases failed under mandated `.git` TMPDIR | [Full log](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/scoped-tests-01.log) |

The real research used first-party W3C sources for keyboard operation, keyboard traps, and visible focus. Separate-process public reads recovered the cited records. Fresh idea reads proved only labeled links changed. A focus-level decision remains a clarification, not a resolution.

[Validation notes](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/validation-notes.txt) explain environment limits, failed early checks, hook-cache recovery, and exact scope. No failed check was suppressed or converted into a pass.

## Review history and findings

[Implementation-local review](../evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/implementation-local-review.md) reports Standards PASS and Spec PASS, with no findings. Both selected-model reviewers have retained accepted activation and confirmed shutdown evidence. This local review does not create a worktree review verdict.

Resolved findings: none. Remaining implementation findings: none. Latest independent reviewer verdict: none; the dispatcher must schedule review for the exact committed source.

## Merge and open questions

Not merged or pushed. Ticket completion is unchanged. No grilling completion, clarification resolution, coverage, conversion, or corrections were implemented.

No product question blocks this slice. Package typechecks and four broader migration cases have the documented unrelated failures. Integration compatibility with advancing `master` remains a separate check before integration.

## Canonical provenance

- [Prepared start](../../events/start-0001.yaml)
- [Implementation result](../../events/start-result-ef9e39d8-d816-4609-99ff-7b0e7ec755d6.yaml)
- [Coordination assessment](start-0001-assessment.json)
- [Goal reservation](../../../goal-idea-capture-and-conversion/events/dispatch_reserved_0003.yaml)
- [Verified launch policy](launch-policy-start-0001.json)
- [Released worker model](worker-model-start-0001-ef9e39d8-d816-4609-99ff-7b0e7ec755d6.json)
