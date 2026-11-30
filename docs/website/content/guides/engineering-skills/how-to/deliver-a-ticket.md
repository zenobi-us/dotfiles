---
title: "Deliver a ready ticket"
description: "Move through implementation, independent review, fixes, and authorized integration."
kind: how-to
order: 40
updated: "2026-11-30"
---

**Use when:** an executable ticket already defines requirements and acceptance criteria.

```mermaid
flowchart TD
 A[Read ticket and inspect current workflow] --> B[Check blockers, ownership and approval]
 B --> C[start: implementation session]
 C --> D[review: fresh reviewer]
 D --> E{Exact-source verdict}
 E -->|FAILURE| F[fix: fresh fixer]
 F --> D
 E -->|SUCCESS| G[Authorized finish]
 G --> H[Validate integration and publish]
 H --> I[Complete ticket and permitted cleanup]
 E -->|Source changed| D
```

Inspection gates every phase. Start produces implementation, followed by fresh review. Failure leads to a fresh fixer and another fresh review. A current success can proceed to authorized finish; changed source always requires new review.

1. Read the canonical ticket and blockers through the ticket skill. Inspect current workflow state and ownership before every phase.
2. If the inspector recommends a new start, request `/skill:worktree start TICKET_REF`. The playbook checks gates, claims through the ticket skill, and opens an implementation session.
3. After valid implementation, request `/skill:worktree review TICKET_REF`. Review runs in a fresh session against an exact source commit.
4. If that source has a matching failure, request `/skill:worktree fix TICKET_REF`. A fresh fixer works from findings; then a fresh review checks the result.
5. After a current success, authorize `/skill:worktree finish TICKET_REF` with the applicable integration and publication scope. Finish validates integration, publishes, completes the ticket, and performs permitted cleanup.

**Do not run the sequence blindly.** The inspector may recommend recovery instead. A successful review stops applying when the source changes. A PR or local passing check alone does not complete the ticket.

<details>
<summary>When should I use submit instead of finish?</summary>

Use `/skill:worktree submit TICKET_REF` where repository policy requires the pull-request publication route. Submission does not prove merge, publication of integration, ticket completion, or cleanup. Follow the inspector and repository policy.

</details>

Authority: [`worktree`](/bundles/developer/skill/worktree/) and [`reading-and-writing-tickets`](/bundles/matt-pocock/skill/reading-and-writing-tickets/).
