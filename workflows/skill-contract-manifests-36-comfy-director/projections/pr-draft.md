---
receipt_id: implementation-0002
schemaVersion: worktree-pr-draft/v1
source_commit: 6ccba64352ecf09615890becb2e67512eeca79c2
source_tree: 4cc6a61cc6b16727ae143042d682064d9cfdcf7e
title: Director recovery contract adoption
type: Reference
workflow_id: skill-contract-manifests-36-comfy-director
---

# Director recovery contract adoption

## Problem

The owner used a two-column job mapping and append-only prose logs. Recovery depended on retained job identity, authored decisions and frame findings. Native completed status could not establish whether work was stale.

## Implementation

Added the offline `record`, `resume` and `qc` operations. Submit and resubmit append mappings without replacing dead prompt IDs. Versioned event envelopes carry the fields that recovery and QC consume. QC records appear identically in both owner logs. Decisions retain canonical references and permanently mark affected prompt IDs stale.

Historical LF/CRLF mappings and prose remain unchanged. Derived views include historical notes and a review flag. Unknown event metadata stays nested, below authoritative source attribution and computed state. All native statuses remain unobserved. No Comfy job, media or service was accessed.

The manifest produces `director-job-map/v1`, `director-event/v1` and `director-view/v1`. It accepts only the first two. There are no upgrades. Native formats and ordinary prose remain exempt.

## Changed files

Owner root: `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director`.

- **Guidance:** `SKILL.md` and `references/records.md`.
- **Declarations:** `contracts.json`, `references/job-map-v1.json`, `references/event-v1.json`, and `references/view-v1.json`.
- **Operations:** `scripts/records.ts` and `scripts/records.test.ts`.
- **Required hook metadata:** `mise/conf.d/devtools-agent/bundles/creator/.claude-plugin/plugin.json` and `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`. Creator version is `0.1.14`.

## Verification

Source commit: `6ccba64352ecf09615890becb2e67512eeca79c2`.
Source tree: `4cc6a61cc6b16727ae143042d682064d9cfdcf7e`.

The isolated driver ran 58 checks: 53 actual owner command invocations, four public manifest operations, and one test command. All expected outcomes matched. There were 31 expected refusals. Read operations and refusals preserved original record bytes and event input bytes.

Current operations covered submit, failure, resubmit, failing/passing QC, canonical replacement, invalidation, resume and QC consumption. Historical LF and CRLF/no-final-newline fixtures retained original byte prefixes after authorised appends. Unsupported identities, conflicting reserved fields, malformed records, absent predecessor IDs, duplicate identities, inconsistent QC, and symlink/hardlink targets refused safely. Forged metadata could not replace source attribution, stale decisions or unobserved native status.

The public installed validator resolved every declaration from `/tmp`. Four permanent regression tests passed with 54 assertions. Full argv, cwd, exit status and source bindings are in `../evidence/implementation-0002/checks.json`. Persisted fixtures are in `../evidence/implementation-0002/fixture-records.tar.gz`.

## Review and limits

No review has run. No findings are claimed resolved. No merge, push, ticket completion or projection update was performed; the parent owns these actions.

Open questions: none. Multi-file appends are not a process-crash transaction. I/O exceptions roll back new tails; inconsistent QC history refuses interpretation. Directory flock coordinates owner commands, not unrelated editors. Historical prose requires human review before use.

The owned `omp.lsp.mux` service was stopped. The remaining run-owned broker is recorded in `shutdown.json` for natural parent wait.

## Canonical references

- **Ticket:** `tracker/tickets/skill-contract-manifests-36-comfy-director.md`.
- **Specification:** `tracker/initiatives/skill-contract-manifests/index.md`.
- **Parent:** `workflows/skill-contract-manifests-36-comfy-director/events/start-0001.yaml`.
- **Owner assessment:** `workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json`, request owner `comfy-director`.
- **Produced evidence:** `workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/implementation-0002/`.
- **Result:** `workflows/skill-contract-manifests-36-comfy-director/events/implementation-0002.yaml`.



Current review FAILURE: STD-01, unsupported structured mapping-envelope fallback. Source remains `6ccba64352ecf09615890becb2e67512eeca79c2`. Do not integrate; fresh fix and independent full re-review required.
