---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-23-domain-records
receipt_id: fix-0008
source_commit: 3c8dd6be14e0b1d0a99ec197cea0fc699a739b40
source_tree: 4308990e17ca1b72d9b5d8f0152a262a82216174
---
# Domain record review fixes

## Ticket and source

Ticket: tracker/tickets/skill-contract-manifests-23-domain-records.md. Initiative: tracker/initiatives/skill-contract-manifests/index.md.
Branch: feature/skill-contract-manifests-23-domain-records. Base: master.
Source commit: 3c8dd6be14e0b1d0a99ec197cea0fc699a739b40. Source tree: 4308990e17ca1b72d9b5d8f0152a262a82216174.

## Problem and implementation

The failed review found broken block-scalar status changes, no existing-definition correction operation, and inline emphasis mistaken for canonical terms.

- DOMAIN-STD-001: Change only block-scalar content. Preserve folded/literal indicators, comments, indentation, final newlines, following metadata and decision bytes.
- DOMAIN-SPEC-001: Add the owning correct operation with term/from/to requests. Apply declared safe upgrades first. Require one literal prose match in the selected existing definition. Preserve unrelated terms, metadata, comments and links. Reject absent, ambiguous and invalid requests without writing.
- DOMAIN-SPEC-002: Recognise line-start canonical **Term**: labels only inside Language, including grouped entries. Ignore inline emphasis and other sections. Genuine duplicate labels still fail.

All findings retain NO ADR. The repository Pi Ink ADR does not govern these domain owner defects. Existing domain contracts and the ticket govern the fixes. No new ADR or shared-owner redesign was needed.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CONTEXT-FORMAT.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/references/contracts.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.ts

The commit hook changed both Matt Pocock plugin version fields from 0.1.19 to 0.1.20. These metadata-only increments remain separate integration hazards; they do not change shared owners.

## Verification

The new public-CLI regressions failed before the fix and passed afterward. The committed focused suite passed: 8 tests, 201 assertions, zero failures. Public manifest validation resolved all six contracts and three declared upgrades. Independent public shebang smoke passed 14 commands, with historical/current status and glossary fixtures, explicit block indentation, repeated emphasis, real duplicates, correction and byte-equal rejection. Fixtures were removed.

Full commands, cwd, exit codes and output are retained in immutable [evidence](../evidence/fix-0008/). Final checks bind to the exact source hashes above. The first standalone smoke harness encoded its fixture incorrectly and failed title validation; that failure remains in owning-smoke-final.json. The corrected raw mq fixture writer passed; no product change was needed. regression-before.json records the three expected original failures.

- [Focused suite](../evidence/fix-0008/focused-final.json)
- [Manifest validation](../evidence/fix-0008/manifest-final.json)
- [Public smoke](../evidence/fix-0008/owning-smoke-corrected-final.json)
- [Before-fix failures](../evidence/fix-0008/regression-before.json)
- [After-fix regressions](../evidence/fix-0008/regression-after.json)
- [Initial harness failure](../evidence/fix-0008/owning-smoke-final.json)

## Review history and status

[implementation-0002](../../events/implementation-0002.yaml) established the original implementation. [review-0005](../../events/review-0005.yaml) recorded FAILURE for 0ccc07bb34f5acbddf701f287a26f171324bd014. Its [immutable review](../reviews/review-review-0005.md) remains unchanged. [fix-start-0007](../../events/fix-start-0007.yaml) authorised this fix. [fix-0008](../../events/fix-0008.yaml) records its outcome.

Resolved finding IDs: DOMAIN-STD-001, DOMAIN-SPEC-001, DOMAIN-SPEC-002. Unresolved finding IDs: none. State: FIXED. Latest reviewer verdict for the new source: null. A fresh review is required; fixing findings does not establish review success. No review launch, merge, rebase, push or ticket completion occurred.

## Open questions and resources

Open questions: none. All spawned command processes were awaited. No services or child agents were launched. The parent owns terminal closure and completion publication.
