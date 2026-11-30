---
title: "Start using engineering skills"
description: "Find the right entry point for shared-context, tickets, worktree delivery, and the Matt Pocock planning skills."
kind: overview
order: 0
updated: "2026-11-30"
---

I put this guide together with a clanker in order to help others understand the collection of skills and cli tools that come together to
form the workflow I commonly follow when working on ai driven and assisted tasks.

The workflow is underpinned by two major concepts:

- **shared context**: This is a storage strategy. Think of it as an overlay file system (it's not really) that allows me to store my own llm context files outside (or inside) the repo I'm working on. This can be AGENTS.md, plans and tasks, research notes, reports, work evidence receipts, and more.
- **tickets**: Some tasks can just be clanked out in one session. It's surprising what the limit on that is. But it's also surprising how easily you'd end up being blindsided by edge cases that require side quests. "Tickets" refers to a system of documents that can be related to each other in order to describe work that must happen in a certain order, with required outcomes. There's `idea`, `initiative`, `task`, `research`, `review`, etc.

There's a bunch of other supporting skills under and alongside these two concepts, but I normally think in the above concepts first.

Every repo can either have `shared` or `repository` context. Which describes where the files are stored. [Resd more](/guides/engineering-skills/explanation/skill-boundaries/#storage). Inside the resolved shared-context, tickets describe where their various artifacts live, initiatives and tasks can be local markdown in the resolved context or they can live on a remote tracker like Github or Jira.

A large portion of how this works is evolved from Matt Pococks skills, and largely modified to support the idea that my alignment and evidence may not live in the same repo that I'm working on.

You do not need the whole workflow for every task. Start at the point that matches what you already have.

**Names matter.** `reading-writing-tickets` means `reading-and-writing-tickets`. `mattpocock-*` means the `matt-pocock` bundle, not a command prefix. Examples below use skill names.

## Choose your next task

- [Inspect your first ticket](/guides/engineering-skills/tutorials/inspect-your-first-ticket/): Locate context, read an existing ticket, and identify a safe next action without changing state.
- [Set up your repository and tracker](/guides/engineering-skills/how-to/setup/): Plan setup, check existing configuration, and understand tracker-specific support.
- [Plan a new piece of work](/guides/engineering-skills/how-to/plan-work/): Clarify an idea, publish an initiative, and approve executable ticket slices.
- [Deliver a ready ticket](/guides/engineering-skills/how-to/deliver-a-ticket/): Move through implementation, independent review, fixes, and authorized integration.
- [Coordinate an initiative or ticket collection](/guides/engineering-skills/how-to/coordinate-an-initiative/): Prepare and activate a scoped `worktree` goal with explicit execution boundaries.
- [Resume interrupted work safely](/guides/engineering-skills/how-to/recover-interrupted-work/): Inspect durable evidence before reconciliation, retry, takeover, or observation.
- [Understand the skill boundaries](/guides/engineering-skills/explanation/skill-boundaries/): Understand storage, tracker, planning, execution history, and review ownership.
- [Find skills and commands](/guides/engineering-skills/reference/skills-and-commands/): Look up skill requests, the Matt Pocock skill family, terms, CLI entry points, and authoritative sources.

<details>
<summary>See the entry-point flowchart</summary>

```mermaid
flowchart TD
 A[Open OMP in the target repository] --> B[shared-context: report routes]
 B --> C{Tracker configured?}
 C -->|No| D[setup-matt-pocock-skills]
 C -->|Yes| E{What do you have?}
 E -->|An uncertain idea| F[grilling / research / prototype]
 E -->|An agreed plan| G[to-spec then to-tickets]
 E -->|An existing ticket| H[Read ticket then worktree inspect]
 D --> E
```

Resolve context first. If configuration is missing, use setup. With configuration present, explore unclear intent, plan clear intent, or inspect existing tickets before delivery.

</details>

<details id="setup-guide">
<summary>Set up a repository</summary>

Report the existing routes with `shared-context`, then use `/skill:setup-matt-pocock-skills` to plan setup or check existing configuration. Approve the exact plan before apply; keep storage migration separate.[Read the setup steps and tracker-specific guidance →](/guides/engineering-skills/how-to/setup/)

</details>
