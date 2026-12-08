---
schemaVersion: tracker-ticket/v2
id: "worktree-receipt-recovery-04-repair"
title: "Repair verified receipt path errors without changing history"
type: "enhancement"
triage: "ready-for-agent"
work_status: "completed"
parent: "worktree-receipt-recovery"
sequence: 4
blocked_by: ["worktree-receipt-recovery-03-blockers"]
---

## What to build

An operator must be able to preview and approve a targeted path repair. Extend the existing append-only supplement mechanism instead of rewriting receipts.

## Acceptance criteria

- [ ] Produce a read-only repair plan that identifies damaged receipts, original checksums, proposed corrections, supporting evidence, and remaining blockers.
- [ ] Accept path normalization only when evidence proves the paths identify the same source worktree.
- [ ] If one path identifies the parent checkout, require retained launch records and source evidence to identify the actual source. A common Git repository alone is insufficient.
- [ ] Require approval for the exact repair plan. Before apply, recheck checksums, source evidence, and other plan preconditions. Reject stale plans without a partial repair.
- [ ] Append an immutable repair record with correction, evidence, and authorization. Preserve every original receipt and parent link.
- [ ] Let inspection consume supported repairs. Keep ambiguous source identity blocked. Do not alter recorded outcomes or invent source execution evidence.
- [ ] Exercise approved repair through inspection. Include rejection cases for ambiguous paths and changed receipt checksums.

## Comments



- **Review:** FAILURE. Reviewed commit `edf4e5585799abb093d1b8df3211fe72c72da93c`; tree `defadfc579887d577800e27302621fbbb756757d`. Timestamp: `2026-11-21T01:44:04.060Z`. [Independent review](../../workflows/worktree-receipt-recovery-04-repair/artifacts/reviews/review-review-0007.md); [review receipt](../../workflows/worktree-receipt-recovery-04-repair/events/review-0007.yaml).

- **Review:** SUCCESS. Reviewed commit `07c1cc32fcc9d2012dd3a370236100034ad6f51f`; tree `183718852c78b9f84cce3deb3b514244ff67e998`. Timestamp: `2026-11-21T13:21:03.893Z`. [Independent review](../../workflows/worktree-receipt-recovery-04-repair/artifacts/reviews/review-review-0014.md).

- **Review:** FAILURE. Reviewed commit `1f8fd736d642941efeb2334cb2c17d22bc313992`; tree `d01de9946506c31157e57443363c561f97ea0f67`. Timestamp: `2026-12-08T02:04:55.642Z`. [Independent candidate review](../../workflows/worktree-receipt-recovery-04-repair/artifacts/reviews/review-review-0021.md).

- **Review:** SUCCESS. Reviewed commit `80c2ed0da4ad567faf9ca614b076e6f6a7af24be`; tree `653592420c3fe7b4f33670484c392ee13bd81997`. Timestamp: `2026-12-08T02:21:00.348Z`. [Independent post-fix review](../../workflows/worktree-receipt-recovery-04-repair/artifacts/reviews/review-review-0027.md).

- **Review:** FAILURE. Reviewed commit `7603eac6685cb5abe2516759c4a7f8a6f50e3050`; tree `b57c7b947a97f992a61f9e5aeed25fc2d1ccde36`. Timestamp: `2026-12-08T10:02:02.469Z`. [Independent resolution review](../../workflows/worktree-receipt-recovery-04-repair/artifacts/reviews/review-review-0034.md). Shared repair-holder parent validation requires correction before publication.

- **Review:** SUCCESS. Reviewed commit `a2fd2ebf31f09bd390b67069442761bf3f9b4a7e`; tree `14341e4abb8ddad893c1bc2ced574eaa522f3d67`. Timestamp: `2026-12-08T10:18:42.945Z`. [Independent publisher-validation review](../../workflows/worktree-receipt-recovery-04-repair/artifacts/reviews/review-review-0040.md). All current findings resolved.

- **Completion:** Squash integration `81247021a3e7f352e3067f2d9a0ce67e2a2e7995` is published on `origin/master`. Source `a2fd2ebf31f09bd390b67069442761bf3f9b4a7e` passed independent review-0040. All declared integration-candidate checks passed. [Publication evidence](../../workflows/worktree-receipt-recovery-04-repair/events/finish-pushed-0045.yaml).
