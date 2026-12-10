---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: implementation-0002
source_commit: 12489cabd906cd85dfcd00c1e818e7988a5df99c
source_tree: 23617dd34aa1483d7e1b036057a6a1aa3a773541
---
# Capture and reopen an idea

## Problem

A short idea needs persistent, non-executable storage. Capture must preserve stated intent without research or a checklist interview.

## Implementation

Added the capturing-ideas interaction and public create, read, list, check, and approved-update operations. The canonical tracker validator accepts tracker-idea/v1. Typed idea and collection resolution use the initiative store independently of the ticket adapter. Existing route files remain unchanged.

Original text stays exact. Concepts retain stable IDs. Suggestions and named unresolved relationships remain separate. Updates retain unknown authored metadata and reject stale approval hashes. New records start open and create no claims or receipts. Unsafe paths, invalid schemas, duplicate concepts, and ticket execution fields fail.

## Changed files

- `bun.lock`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/package.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/idea-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/idea-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`

## Validation

- Scoped behavior and owner-caller tests: 65 passed across six files.
- Existing record-command caller cases: 2 passed; 37 unrelated cases filtered out.
- Scoped TypeScript check: passed. The retained configuration includes changed files and the existing ambient dependency declarations.
- Contract validation: three manifests and three capture contract definitions passed.
- Baseline independent session: capture blocked because existing ticket guidance required a tracker definition. No record was saved.
- Real capture skill: saved immediately without a tracker definition, project inspection, research, or an interview.
- Separate reopen session: public list and read returned the same record and SHA-256 after the capture pane closed. Exact text, concept IDs, suggestions, and Moon Garden's unresolved name survived.
- Baseline, capture, and reopen child panes closed. Resource observations confirm shutdown. No service remains owned by this phase.

Full evidence: [session evidence](capture-session-evidence-implementation-0002.json), [validation log](validation-implementation-0002.log), [scoped typecheck configuration](typecheck-config-implementation-0002.json), and [contract output](contracts-implementation-0002.jsonlog).

## Validation limits

Bundle-wide static checks encountered existing missing versioned imports in domain-modeling and research. Those failures remain unchanged and appear in the validation log. Scoped checks pass. This implementation does not claim bundle-wide static success.

## Review history

Review has not started. No reviewer verdict or findings exist.

## Resolved findings

No review findings were recorded.

## Remaining findings

None recorded. The parent must run the separate review phase.

## Open questions and integration risks

No capture behavior remains unresolved. Concurrent contract-inventory work may overlap owner metadata during integration. Existing owner definitions remain authoritative. Verification covers only the stated tracker and resolver routes, not unknown integrations.

## Merge status

Source committed on the implementation branch. Not merged or pushed. Ticket remains claimed.

## Canonical references

- Ticket: tracker/tickets/idea-capture-and-conversion-01-capture.md
- Initiative: tracker/initiatives/idea-capture-and-conversion/index.md
- Authority: workflows/idea-capture-and-conversion-01-capture/events/start-0001.yaml
- Result: workflows/idea-capture-and-conversion-01-capture/events/implementation-0002.yaml
- Snapshot: workflows/idea-capture-and-conversion-01-capture/artifacts/snapshots/pr-draft-implementation-0002.md
