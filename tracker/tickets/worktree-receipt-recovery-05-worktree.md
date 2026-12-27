---
schemaVersion: tracker-ticket/v2
id: "worktree-receipt-recovery-05-worktree"
title: "Recover a moved or removed source worktree"
type: "enhancement"
triage: "ready-for-agent"
work_status: "claimed"
parent: "worktree-receipt-recovery"
sequence: 5
blocked_by: ["worktree-receipt-recovery-04-repair"]
---

## What to build

Recovery must locate a moved source checkout or recreate retained committed source through Worktrunk. Record verified recovery evidence without hiding lost work.

## Acceptance criteria

- [ ] For a moved checkout, locate candidates through Worktrunk and verify repository, branch, commit, and tree before selecting the source.
- [ ] If more than one candidate remains, report ambiguity. Do not silently use the current directory.
- [ ] For a removed checkout, recreate retained committed source through Worktrunk only when source evidence supports recovery and ownership permits it.
- [ ] Preserve existing changes. Do not overwrite a checkout or terminate an owner as an implied recovery action.
- [ ] Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase.
- [ ] If uncommitted source has no retained copy, report it as unrecoverable. Do not claim complete recovery from a commit alone.
- [ ] Exercise moved-checkout recovery, removed-checkout recreation, ambiguous candidates, and absent retained source.

## Comments


- Independent review: FAILURE. Reviewed commit f69df15a2798f83ed2f1bc573cc086482803cd8d; tree d0f9a5c73aabeeb16ce54c727f0125af71a5e327. Timestamp: 2026-12-25T19:00:10.840Z. Review: [review-review-0006](../../workflows/worktree-receipt-recovery-05-worktree/artifacts/reviews/review-review-0006.md).

- Independent review: FAILURE. Reviewed commit 98f0da951bbca467e00b53a74d6bb10b0bb07413; tree 88fa21eaa2af1d67b7dc0dea7e418cd2801e7c0d. Timestamp: 2026-12-26T00:57:00.446Z. Review: [review-review-0012](../../workflows/worktree-receipt-recovery-05-worktree/artifacts/reviews/review-review-0012.md).

- Independent review: FAILURE. Reviewed commit b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b; tree a9c6e06d28ff30e2b2d3e6da7fb8917bfb7e0a45. Timestamp: 2026-12-26T09:57:08.471Z. Review: [review-review-0018](../../workflows/worktree-receipt-recovery-05-worktree/artifacts/reviews/review-review-0018.md).

- Independent review: FAILURE. Reviewed commit bef8d0deaf3a8d6a1d7fee27209e964001a708b4; tree b914d239d05bbded9bae44384b59dabc6363f47c. Timestamp: 2026-12-26T22:30:06.869Z. Review: [review-review-0024](../../workflows/worktree-receipt-recovery-05-worktree/artifacts/reviews/review-review-0024.md).

- Independent review: SUCCESS. Reviewed commit 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf; tree aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28. Timestamp: 2026-12-27T01:27:43.862Z. Review: [review-review-0030](../../workflows/worktree-receipt-recovery-05-worktree/artifacts/reviews/review-review-0030.md).

- Independent review: FAILURE. Reviewed commit 724f26fd90f3527337ea3085be5c934ea8850403; tree 653a37eceb5f1c11328f8952ed39f33513dc8f6c. Timestamp: 2026-12-27T10:05:21.765Z. Review: [review-review-0037](../../workflows/worktree-receipt-recovery-05-worktree/artifacts/reviews/review-review-0037.md).
