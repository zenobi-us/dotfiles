# Domain record review — attempt 2

Review the frozen domain record implementation for the workflow owner and maintainer.
Date: 2026-12-01T02:50:15.745Z. Ticket: tracker/tickets/skill-contract-manifests-23-domain-records.md.

## Overview

Verdict: FAILURE. Standards: zero blocking findings. Spec: one blocking P2 finding, DOMAIN-SPEC-003. The three findings from review-0005 are resolved. Fix the new glossary append defect before another independent review. No fix, merge, push or finish is authorised by this result.

## Scope and authority

Backend: local-markdown. Initiative: tracker/initiatives/skill-contract-manifests/index.md. Source branch: feature/skill-contract-manifests-23-domain-records. Base branch: master.

Reviewed commit: 3c8dd6be14e0b1d0a99ec197cea0fc699a739b40.
Reviewed tree: 4308990e17ca1b72d9b5d8f0152a262a82216174.
Review base: ee2580c7fb0bec9bd89eb16c0bc23210fc779008.
Diff: git diff ee2580c7fb0bec9bd89eb16c0bc23210fc779008...3c8dd6be14e0b1d0a99ec197cea0fc699a739b40.
Parent: events/review-start-0010.yaml. Result: events/review-0011.yaml.

Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-23-domain-records. Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Shared-context independently resolved repository-backed alignment, ticket, initiative and workflow records there. Both checkouts use the same real Git common directory. Source commit, tree and clean status matched before and after checks. Historical receipts and review-review-0005.md retain their byte hashes.

The review covers all 12 changed files, not only fix-0008. Scope contains mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling, bundles/.claude-plugin/marketplace.json and matt-pocock/.claude-plugin/plugin.json. Affected contracts are domain-glossary/v1 and v2, domain-navigation/v1 and v2, architecture-decision/v1 and v2, skill-contract-manifest/v1, and plugin version metadata.

Approved owner-request-6 identifies glossaries, context maps, numbered decisions and their index. Original request 19 has the expected SHA-256 0e884e1462725776b786c6e486de0bc0d949bab2e49e3e3618ca7be5a57869ae. Pinned producer evidence at 32f03b1de98d9a5de018ab21106e22fbc6395c65 defines the glossary and navigation shape. Current owner guidance maintains these records. diagnosing-bugs reads vocabulary and decisions; codebase-design/DESIGN-IT-TWICE.md and tdd use domain vocabulary. Individual definitions, paragraphs and relationship prose do not need separate identifiers.

The review-start-0010 coordination assessment records parent ownership, explicit review authority and confirmed fixer shutdown. Other owner streams are independent. Shared plugin fields changed from 0.1.18 to 0.1.20 and overlap other streams. Reconcile versions and rerun candidate-bound checks during integration. This source review does not approve a merged candidate. Base-only advancement does not invalidate its frozen source identity.

## Standards

The independent Standards axis reviewed every diff hunk. It found no blocking documented-standard breach or separate baseline smell. It applied repository instructions, domain preservation rules, TypeScript guidance and comment guidance. It performed static research only.

DOMAIN-STD-001 is resolved. owner.ts:165-173 treats block-scalar contents separately from indicators and trailing boundaries. The required suite covers historical/current folded and literal values, indicator comments, and following/final metadata placement. Reviewer smoke also changed folded status on historical/current records. Persisted bytes retained indicator comments, metadata and decision links.

No repository architecture decision record (ADR) governs this mechanism. The ADR index contains the Pi Ink cleanup trust-boundary decision, which concerns device execution, not domain record interpretation.

## Spec

The independent Spec axis found one blocking defect. Reviewer execution confirmed it on historical and current glossaries. Other requirements have corresponding implementation and public checks. No separate ownership or prose-versioning scope defect was found.

### DOMAIN-SPEC-003 — P2 — Append can place new terms outside Language

**Location:** mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts:155. Related interpretation: owner.ts:81-90.

**ADR:** NO ADR. No repository ADR defines glossary insertion. The ticket and domain owner's producer/consumer rules govern this defect.

**Requirement:** The ticket requires, “Update record creation, reading, and authorised mutation together.” SKILL.md promises “append for approved new terms”. references/contracts.md defines canonical entries only inside Language.

**Description:** Append writes text at end of file. A supported glossary can contain a later level-two Notes section. The new term then lands in Notes. glossaryEntries stops at that section boundary, so destination validation ignores the added term while the command reports completed. The producer reports a new glossary term that its own correction consumer cannot find. Duplicate canonical labels appended there also escape uniqueness validation.

Reviewer fixtures used distinct Invoice and Credit entries. On both v1 and v2 input, appending Credit returned exit 0 and changed:true. Appending another Invoice also returned exit 0. Correcting the new Credit returned exit 1: “Correction requires an existing canonical term.” The rejected correction preserved the resulting bytes. The append itself already persisted the misplaced term.

**Required change:** Insert approved glossary entries inside Language, before its next same-or-higher heading. Preserve unrelated authored bytes. Update the append guidance to describe insertion. Cover historical/current glossaries with trailing sections. Verify the new term is addressable and duplicate labels reject without rewriting input.

**Validation command:** Invoke scripts/records.ts append --root "$FIXTURE" --artifact CONTEXT.md --request "$FIXTURE/append.json", then scripts/records.ts correct --root "$FIXTURE" --artifact CONTEXT.md --request "$FIXTURE/correct.json". Use this initial glossary:

```md
# Sales

## Language

**Invoice**:
A request for payment.

## Notes

Keep this note.
```

Use append request {"text":"**Credit**:\nA reduction.\n"} and correction request {"term":"Credit","from":"reduction","to":"adjustment"}. Both operations must succeed, and Credit must remain inside Language. Repeat with schemaVersion: domain-glossary/v2 frontmatter. Append another Invoice and require rejection with byte equality. Also run mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts.

Prior DOMAIN-SPEC-001 is resolved: correct safely upgrades historical input, replaces one selected prose span and preserves unrelated terms, comments and links. Prior DOMAIN-SPEC-002 is resolved: repeated inline emphasis no longer creates duplicate canonical terms. Reviewer smoke read those historical/current glossaries and corrected Invoice successfully.

## Validation and acceptance

The focused command mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts passed: 8 tests, 201 assertions, zero failures. The public /home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling passed and resolved all six definitions and three upgrade procedures. Full output is checksum-bound in artifacts/evidence/review-0011-regression.log and review-0011-manifest.log.

Reviewer smoke exercised all four canonical record shapes. Historical reads returned exact bytes. Current creation and reads agreed. Historical/current correction and folded status changes preserved unrelated bytes. Unsafe status changes rejected with byte equality. The append/correction sequence exposed DOMAIN-SPEC-003. Full argv, outputs, process observations and 32 positive assertions are in artifacts/evidence/review-0011-validation.json.

| Acceptance criterion | Result |
| --- | --- |
| Inventory context/ADR structure and consumers; exempt prose | Pass; owner inventory and actual producer/consumer guidance checked |
| Owner definitions, validators, compatibility and manifest | Pass; six declarations and three upgrades resolve |
| Creation, reading and authorised mutation preserve content | Partial; prior fixes pass, but append violates the glossary boundary |
| Exercise current/history and reject unsafe changes unchanged | Checks performed; required suite and isolated public smoke pass except the append scenario |
| Independent produces/accepts; public validation | Pass; produces v2 only, accepts supported v1/v2 separately |
| Guidance/examples match delivered behaviour | Partial; examples and prior fixes updated, but promised new-term append is not reliable |

Both axis sessions ran concurrently in fresh non-focusing tabs in the existing source workspace at depth 2. Both returned native done signals, created no services, and were closed with hc kill/rm. The app no longer lists either terminal; /proc contains no process tagged with either owned run ID. Manual prose sessions have no router run manifests, so router resources reports ENOENT rather than confirmed shutdown. Direct terminal and process evidence supplies the shutdown observation. No invented axis schema or result slot was used.

An initial JavaScript wrapper timed out at 120 seconds before retaining suite output. Its process later disappeared. The replacement recorded run completed normally in 259.68 seconds. Only that completed run establishes the passing suite result. Source, tests, configuration, tracker and generated views were not edited.

Standards: 0 blocking findings. Spec: 1 blocking P2 finding, DOMAIN-SPEC-003.
