---
title: "Plan a new piece of work"
description: "Clarify an idea, publish an initiative, and approve executable ticket slices."
kind: how-to
order: 30
updated: "2026-11-30"
---

**Use when:** you have intent, but not yet executable tickets. Skip clarification steps already resolved.

```mermaid
flowchart TD
 A[Idea] --> B[grilling]
 B --> C{Unknowns remain?}
 C -->|Facts| D[research]
 C -->|Design behaviour| E[prototype]
 D --> B
 E --> B
 C -->|No| F[to-spec: initiative]
 F --> G[to-tickets: propose slices]
 G --> H[User approves breakdown]
 H --> I[Ticket skill publishes records]
```

Grilling resolves decisions; research and prototypes answer uncertainties. Publish an agreed specification as an initiative, then approve and publish independently verifiable tickets with direct blockers.

1. Use `grilling` to resolve decisions one question at a time. Use `research` for facts or `prototype` for uncertain design behaviour.
2. For work spanning sessions, invoke `/skill:to-spec` after agreement. It publishes the complete specification as an initiative through the ticket skill.
3. Invoke `/skill:to-tickets` with that initiative. Review end-to-end slices, acceptance criteria, and direct blockers.
4. Approve the breakdown before publication. Keep the initiative’s child list and each ticket’s parent consistent.
5. Inspect a ready ticket before implementation. Planning approval is not merge or push approval.

OMP prompt · clarification first

```
Use grilling to clarify this idea: contributors need a clearer first-run setup guide. Ask one question at a time. Do not publish records or implement until we agree on the scope.
```

Example intent only; this report does not create that initiative. Small, already-understood work does not need a new initiative. Where user-facing behaviour changes, `to-tickets` assesses a final documentation closeout ticket without deferring essential per-slice instructions.

Authority: [`grilling`](/bundles/matt-pocock/skill/grilling/), [`research`](/bundles/matt-pocock/skill/research/), [`prototype`](/bundles/matt-pocock/skill/prototype/), [`to-spec`](/bundles/matt-pocock/skill/to-spec/), [`to-tickets`](/bundles/matt-pocock/skill/to-tickets/).
