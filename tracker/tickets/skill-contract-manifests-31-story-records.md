---
blocked_by: []
id: skill-contract-manifests-31-story-records
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 31
title: Adopt contracts in story records
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

story-architect owns the independently consumed story record and story-storage boundaries.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

## Acceptance criteria

- [x] Identify the consumed story structure, storage conventions, causal relationships, and readers. Keep ordinary scene prose exempt.
- [x] Define applicable authoritative owner contracts, validators, compatibility, and manifest declarations. Reuse shared narrative workspace definitions where proven.
- [x] Update real story creation, reading, and authorised revisions together while preserving causal decisions, chronology, references, and authored narrative.
- [x] Exercise actual story operations for current and supported historical fixtures. Unsupported or lossy conversions preserve the source.
- [x] Declare actual produced and accepted contracts independently. Resolve every declaration through the public manifest validator. Do not invent a competing shared or external definition.
- [x] Update the owning guidance and examples with the delivered behaviour. Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure.

## Scope boundaries

Keep this slice within the named owner. Establish actual consumer requirements before adding identifiers. Historical acceptance does not imply an upgrade path. Use only declared lossless upgrades before an otherwise authorised mutation. Preserve immutable records and external formats.

## Verification

Use actual owning commands, not helper tests alone. Exercise current records, each explicitly supported historical input, authorised mutation where applicable, and rejected unsupported or unsafe operations. Check persisted content and byte preservation. Use isolated fixtures; do not mutate personal data, production services, or historical evidence for validation.

## Evidence

Derived from approved group `owner-request-14` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments


## Worktree review review-0005

- Verdict: SUCCESS
- Reviewed commit: `6d1519c35289c312850949327ee65a82e5c223dc`
- Reviewed tree: `b413fadef316ef044b5695730e2acbdf8ae18ddf`
- Timestamp: 2026-12-03T23:08:17.243Z
- Artifact: [Independent review](../../workflows/skill-contract-manifests-31-story-records/artifacts/reviews/review-review-0005.md)

## Worktree finish finish-finished-0013

- Status: FINISHED
- Integration: `a56faa20640b655002c8ab40a1eaa3c0bd372a25` (squash, direct; published origin/master)
- Tracker publication: `6247a5119bcabc310f07c2e0ae69332cd2f5f901`
- Timestamp: 2026-12-03T23:15:37.825Z
- Terminal receipt: [Verified completion](../../workflows/skill-contract-manifests-31-story-records/events/finish-complete-0014.yaml)
- Cleanup: source/candidate branches and workspaces removed; four allocated runs stopped. Unrelated user files preserved.
