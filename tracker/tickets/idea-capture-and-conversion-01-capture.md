---
schemaVersion: tracker-ticket/v2
blocked_by: []
id: idea-capture-and-conversion-01-capture
parent: idea-capture-and-conversion
sequence: 1
title: Capture and reopen an idea
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Add the dedicated capturing-ideas interaction and its complete public record operations. An explicit request turns one sentence and the current conversation into a persisted idea. The user can reopen that idea in a later session.

Extend the canonical tracker validator and shared-context resolver together. Use tracker-idea/v1 and the session's resolved repository identity. Default idea storage to the resolved initiative store. Keep idea storage independent from the configured executable-ticket adapter.

Preserve the exact sentence. Save a one- or two-paragraph expansion, a concept checklist, and separate exploration suggestions. Concepts have stable identifiers. The checklist defines conversion scope. Suggestions do not become scope without user approval.

## Acceptance criteria

- **Explicit capture:** Ordinary discussion does not create an idea. A capture request saves immediately and returns its canonical reference and concept checklist.
- **Bounded input:** Expansion uses only the supplied sentence and conversation. Capture does not inspect project records or source code, perform research, or start grilling.
- **Original intent:** The exact sentence survives save and reopen. The expansion adds no requirements beyond stated intent. Agent suggestions remain separate.
- **Stable concepts:** Each checklist item has a stable identity. Approved wording changes and display-order changes do not change that identity.
- **Single repository:** The idea belongs to the already resolved repository context. Capture asks no repository or storage-selection question.
- **Typed resolution:** Public idea and collection resolution return validated paths, stable references, and publication rules. Existing valid route configurations remain usable.
- **Record validation:** Invalid schemas, duplicate concept identities, unsafe paths, and ticket execution fields fail validation. New ideas start open and do not create claims or workflow receipts.
- **Relationship distinction:** Multiple related initiatives or tickets are supported. Unknown relationships survive by name without invented canonical references. Associations do not count as conversion coverage.
- **Cross-session reads:** Public read and list operations discover the saved idea after the capture session ends. Preserve unknown authored metadata during approved updates.
- **No extra workflow:** Saving needs no checklist-approval interview and authorizes no research, grilling, conversion, or implementation.

## Verification

Exercise the real capture skill with a sentence and conversation context. Reopen its saved record through public tracker operations in a separate session. Confirm original text, stable concepts, separate suggestions, and unresolved relationships.

Add deterministic behavioral cases through the tracker and resolver interfaces. Cover repository, shared, and mixed routes, an external ticket adapter, existing route configurations, and path-escape rejection. Do not assert copied skill wording or internal forwarding.

## Scope boundaries

This ticket delivers complete capture and record discovery, not Herdr browsing or exploration. Keep worktree unchanged. Do not initialize or migrate context implicitly.

## Comments

The user approved this as the first vertical slice. It has no blocking tickets.


- Review FAILURE at 2026-12-10T23:36:23.756Z. Commit `12489cabd906cd85dfcd00c1e818e7988a5df99c`; tree `23617dd34aa1483d7e1b036057a6a1aa3a773541`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0008.md).

- Review FAILURE at 2026-12-11T00:14:56.753Z. Commit `a0c482beedddd704c51d5c508b9a0fc9e38dc111`; tree `16431496d96f3d4f1ec0d46ae358403df2564d85`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0014.md).

- Review FAILURE at 2026-12-11T01:48:56.134Z. Commit `5615efd4f4319ff9799de32d872eea153171ef98`; tree `cb9bcced9af997b619d006204406e8b4c4a00b4f`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0020.md).

- Review FAILURE at 2026-12-11T03:02:20.630Z. Commit `81c2ea4ae5a8c62978552e457ea7faffe4c9e91f`; tree `773fc24e2edb7bbe4039fa4e17ec7036d583e6fe`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0026.md).

- Review FAILURE at null. Commit `1493e948121e18729d1fcff3574fde25b3067b9b`; tree `ed2cfb3ce73e5be8f1a7c1523a241bf89f3cd676`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0032.md).

- Review SUCCESS at null. Commit `976e7a208089f9672b74a16bbc0603df6b09d74a`; tree `2136087ea406a6d4065ab3e58799bde7b1db3223`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0038.md).


- Review SUCCESS at 2026-12-13T06:34:01.661Z. Commit `fe73fddd84943add65f2debf6f241206db730620`; tree `90c1e7fb910996e2f58da90e7224f9226940d4af`. [Review artifact](../../workflows/idea-capture-and-conversion-01-capture/artifacts/reviews/review-review-0045.md).
