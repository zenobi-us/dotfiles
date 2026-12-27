---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-03-research
receipt_id: start-result-33014624-6421-4ca5-b910-603b6fec2e35
source_commit: 604ace9f9b8d9ad4e75def16b69d6842a723dd2f
source_tree: 80b92a51192bec5bcca499208a2a89d818de2cd6
---

# Research ideas and attach concept evidence

## Ticket and problem

[Ticket 03](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/tracker/tickets/idea-capture-and-conversion-03-research.md) requires real research for canonical ideas and stable concept selections. Findings belong in separate idea-owned exploration records. The compact idea receives supporting links only.

The [approved initiative](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/tracker/initiatives/idea-capture-and-conversion/index.md) requires no application shell, graphical interface, or multiplexer. Ticket 02 is removed.

## Implementation

The existing committed implementation remains unchanged. Its commit is `604ace9f9b8d9ad4e75def16b69d6842a723dd2f`. Its tree is `80b92a51192bec5bcca499208a2a89d818de2cd6`.

- **Current selection:** Prepare whole-idea or selected stable concept IDs from authoritative idea reads.
- **Separate storage:** Resolve exploration records through shared-context. Persist cited findings through tracker-owned versioned operations.
- **Scope protection:** Reject stale, unsafe, foreign, missing, and out-of-scope input. Preserve concept wording, checkboxes, coverage, and status.
- **Supporting links:** Attach CITATION and NEEDS CLARIFICATION links only beneath relevant concepts. Keep summaries in the exploration record.
- **Failure integrity:** Retain saved research when later attachment fails. A missing or failed result receives no success link.
- **Independent playbook:** Run real research directly. Preserve standalone research and keep grilling and conversion separate.

## Changed files

This list includes all 21 implementation paths, including bundle metadata. Recovery adds no source file changes.

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/layout.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/exploration-selection-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/exploration-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/explorations.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/how-to-research-ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/references/idea-research.md`

## Validation

All current scoped checks pass. The anchor command ran all four files without name filters under `TMPDIR=/var/home/zenobius/.cache/idea-goal.FYfrvk`.

| Check | Result | Evidence |
| --- | --- | --- |
| 81 passed, 0 failed, 717 assertions across all four unfiltered anchor files, including all four migration/setup cases. | Exit 0 | [Full log](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/anchors-full-01.log) |
| Focused affected modules and both owners declarations passed again without source edits. | Exit 0 | [Full log](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/focused-typecheck-01.log) |
| Current source owner contract manifest validated again. | Exit 0 | [Full log](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/contracts-reading-and-writing-tickets-01.log) |
| Current source owner contract manifest validated again. | Exit 0 | [Full log](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/contracts-research-01.log) |
| Current source owner contract manifest validated again. | Exit 0 | [Full log](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/contracts-shared-context-01.log) |
| Retained genuine selected/whole research for unchanged source. Current owner schemas, 11 public outputs, artifact hashes, scope and cleanup revalidated; not a new smoke run. | Exit 0 | [Full log](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/research-playbook-smoke-01.log) |

The complete anchor run passed 81 tests and 717 assertions. All four earlier migration/setup failures now pass. The focused affected-module typecheck and all three owner contract manifests pass.

The genuine earlier smoke remains valid for the identical source. It ran selected-concept research, then whole-idea research, through public operations. It read cited persisted records in separate processes. Fresh idea reads proved unchanged scope and relevant labeled links. Temporary smoke records remain removed.

Recovery validated 11 retained public results against current owner contracts. It also validated all prior checksum-bound artifacts, selections, link boundaries, and scope equality. Recovery reread all three first-party W3C sources. This validation is not a claim that recovery reran the smoke.

[Retained evidence validation](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/retained-evidence-verification-02.json) records this proof. [Source-bound commands](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/source-bound-checks-01.json) retains exact commands, source identity, environment, and exits.

## Limitations and preserved failures

Package-wide typechecks did not pass. Both packages retain untouched `preintegration.ts` typing errors. Matt-pocock also retains unrelated domain-modeling `yaml@2.8.1` import and callback typing errors.

[Recovery limitations](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/recovery-limitations-01.json) retains exact failed commands, exits, original log hashes, and prior findings. The rejected result remains immutable. Its 77-pass/four-fail anchor attempt remains historical evidence, not a current product exception.

The first recovery evidence verifier used the wrong schema-registration order. The throwaway verifier was corrected. Product code already used the correct order. The original verifier failure log remains separate from accepted source checks.

No unrelated module, old result, review, or history record changed. No failed baseline appears as a passing validation entry.

## Review history and findings

[Implementation-local review](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/evidence/ef9e39d8-d816-4609-99ff-7b0e7ec755d6/implementation-local-review.md) reported no Standards or Spec findings. It is not an independent phase review verdict.

Resolved findings: the temporary-directory validation failure is resolved. Remaining implementation findings: none identified during recovery. Latest independent reviewer verdict: none.

[Rejected first result](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/snapshots/rejected-result-start-0001.json) and [blocked parent closure](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/events/start-complete-0002.yaml) preserve attempt 1. This draft does not relabel that result or acknowledge it.

## Merge status and open questions

No product question blocks ticket 03. No new source commit was necessary. The source remains on `feature/idea-capture-and-conversion-03-research` with base `master`.

No merge, push, ticket completion, self-acknowledgement, or worker closure occurred. Independent review, exact integration compatibility, parent validation, shutdown, and acknowledgement remain parent-owned.

## Canonical provenance

- **Recovery start:** [start-0003](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/events/start-0003.yaml).
- **Recovery result:** [start-result-33014624-6421-4ca5-b910-603b6fec2e35](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/events/start-result-33014624-6421-4ca5-b910-603b6fec2e35.yaml).
- **Goal reservation:** [dispatch_reserved_0007](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/goal-idea-capture-and-conversion/events/dispatch_reserved_0007.yaml).
- **Launch policy:** [exact policy](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/snapshots/launch-policy-start-0003.json).
- **Worker model:** [released live model](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/snapshots/worker-model-start-0003-33014624-6421-4ca5-b910-603b6fec2e35.json).
- **Coordination:** [takeover assessment](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/artifacts/snapshots/start-0003-assessment.json).
- **Prior source evidence:** [original implementation result](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-03-research/events/start-result-ef9e39d8-d816-4609-99ff-7b0e7ec755d6.yaml).

