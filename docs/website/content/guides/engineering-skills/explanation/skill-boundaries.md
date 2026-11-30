---
title: "Understand the skill boundaries"
description: "Understand storage, tracker, planning, execution history, and review ownership."
kind: explanation
order: 70
updated: "2026-11-30"
---

These skills cooperate because they own different questions. Storage, planned work, and execution history are not interchangeable.

**Where does this record live?**
`shared-context` resolves the alignment root, store, physical path, stable reference, and publication rule. It does not prove that an implementation exists.
**What work is agreed?**
`reading-and-writing-tickets` owns initiatives, requirements, blockers, membership, claims, review references, and completion in the configured tracker.
**What actually ran, and what is safe next?**
`worktree` owns phase receipts, review artifacts, workflow history, and recovery decisions. It uses the ticket skill rather than inventing tracker state.
**How do we decide what to build?**
The `matt-pocock` bundle supplies interviews, research, prototypes, specifications, decomposition, and supporting engineering workflows. It is a toolbox, not a mandatory pipeline.

<details>
<summary>Why a resolved root is not enough</summary>

```mermaid
flowchart TD
 A[Repository origin + route configuration] --> B[shared-context resolve]
 B --> C[Ticket / initiative target]
 B --> D[Workflow target]
 B --> E[Evidence target]
 C --> F[Ticket skill reads or writes]
 D --> G[Worktree events and artifacts]
 E --> H[Evidence run]
 F --> I[Use returned reference and publication rule]
 G --> I
 H --> I
```

The repository origin and routing configuration feed shared-context resolution. Each record gets its own store, physical path, stable reference and publication rule. Tickets, workflows and evidence can live in different stores.

The alignment root contains engineering configuration. Source code stays in the target repository or its source worktree. Ticket, initiative, workflow, and evidence routes can differ. Use each typed resolution; never append guessed directories to the alignment root.

In this checkout, the observed route report used repository storage for all listed record kinds. That is an example, not a portable default. Other repositories can use mixed or shared storage.

</details>

<details>
<summary>Why a specification is an initiative, not a ticket</summary>

An initiative holds the complete specification and groups executable tickets. A ticket defines one executable piece of work. Publishing a spec does not claim implementation, and having ticket coverage does not prove delivery.

In this repository’s Local Markdown tracker, an initiative’s `index.md` is its specification. The ticket skill resolves its actual location and validates child membership. Hosted backends use their configured initiative mapping.

</details>

<details>
<summary>Why fresh review and append-only receipts matter</summary>

Fresh implementation, review, and fix sessions keep phase roles independent. A review verdict binds to an exact source commit and tree; it cannot authorize later changes.

Events are the authoritative append-only execution history. Artifacts retain outputs; generated projections and manifests summarize them. Chat, pane text, and evidence files do not replace a valid receipt chain.

Worktrunk manages Git worktrees. `muxer-subagents` manages fresh agent sessions. These are supporting mechanisms; the contributor enters through the `worktree` skill.

</details>
