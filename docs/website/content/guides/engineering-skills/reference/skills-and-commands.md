---
title: "Find skills and commands"
description: "Look up skill requests, the Matt Pocock skill family, terms, CLI entry points, and authoritative sources."
kind: reference
order: 80
updated: "2026-11-30"
---

These are OMP skill request forms, not shell commands. Replace uppercase example IDs with canonical references from your tracker.

Core entry points

| Need                    | Request form                                                       | Boundary                                                                   |
| ----------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Locate records          | `/skill:shared-context`                                            | Report routes; no storage initialization implied.                          |
| Configure tracker       | `/skill:setup-matt-pocock-skills`                                  | Plan → approval → apply → check.                                           |
| Read a ticket           | `/skill:reading-and-writing-tickets read ticket TICKET_ID`         | Use the configured backend.                                                |
| Read an initiative      | `/skill:reading-and-writing-tickets read initiative INITIATIVE_ID` | Read its full specification and discussion.                                |
| See dependencies        | `/skill:worktree tasks INITIATIVE_ID`                              | Read-only view, not execution permission.                                  |
| Inspect existing work   | Ask `worktree` to inspect `TICKET_REF`                             | Read-only decision, no automatic phase.                                    |
| Run one phase           | `/skill:worktree start TICKET_REF`                                 | Replace `start` with `review`, `fix`, `submit`, or `finish` as instructed. |
| Coordinate a collection | `/skill:worktree goal TICKET_A TICKET_B`                           | Read-only preparation until activation and approval.                       |

<details>
<summary>Browse the Matt Pocock skill family</summary>

Invoke the installed name, for example `/skill:grilling`. Availability and exact names depend on the installed bundle.

Skill directory by user need

| Need                    | Skills in this bundle                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Use                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Clarify and investigate | [`grilling`](/bundles/matt-pocock/skill/grilling/), [`grill-me`](/bundles/matt-pocock/skill/grill-me/), [`grill-with-docs`](/bundles/matt-pocock/skill/grill-with-docs/), [`research`](/bundles/matt-pocock/skill/research/), [`ask-matt`](/bundles/matt-pocock/skill/ask-matt/), [`wait-what`](/bundles/matt-pocock/skill/wait-what/)                                                                                                                                           | Resolve uncertainty before committing to work.                                   |
| Plan and record         | [`to-spec`](/bundles/matt-pocock/skill/to-spec/), [`to-tickets`](/bundles/matt-pocock/skill/to-tickets/), [`wayfinder`](/bundles/matt-pocock/skill/wayfinder/), [`to-questionnaire`](/bundles/matt-pocock/skill/to-questionnaire/), [`feature-request`](/bundles/matt-pocock/skill/feature-request/), [`triage`](/bundles/matt-pocock/skill/triage/)                                                                                                                             | Specifications, decomposition, decisions, and qualification.                     |
| Model and explore       | [`prototype`](/bundles/matt-pocock/skill/prototype/), [`domain-modeling`](/bundles/matt-pocock/skill/domain-modeling/), [`codebase-design`](/bundles/matt-pocock/skill/codebase-design/), [`improve-codebase-architecture`](/bundles/matt-pocock/skill/improve-codebase-architecture/)                                                                                                                                                                                           | Explore behaviour, terms, boundaries, and architecture.                          |
| Implement and verify    | [`implement`](/bundles/matt-pocock/skill/implement/), [`tdd`](/bundles/matt-pocock/skill/tdd/), [`code-review`](/bundles/matt-pocock/skill/code-review/), [`diagnosing-bugs`](/bundles/matt-pocock/skill/diagnosing-bugs/), [`resolving-merge-conflicts`](/bundles/matt-pocock/skill/resolving-merge-conflicts/)                                                                                                                                                                 | Supporting engineering workflows; not substitutes for `worktree` phase evidence. |
| Configure and support   | [`setup-matt-pocock-skills`](/bundles/matt-pocock/skill/setup-matt-pocock-skills/), [`reading-and-writing-tickets`](/bundles/matt-pocock/skill/reading-and-writing-tickets/), [`wizard`](/bundles/matt-pocock/skill/wizard/), [`handoff`](/bundles/matt-pocock/skill/handoff/), [`teach`](/bundles/matt-pocock/skill/teach/), [`writing-for-agents`](/bundles/matt-pocock/skill/writing-for-agents/), [`writing-great-skills`](/bundles/matt-pocock/skill/writing-great-skills/) | Setup, records, human-only steps, handoffs, learning, and agent instructions.    |

This directory covers the bundle present when this report was authored. Follow each linked skill’s own contract. The first-run path only needs the core entry points.

</details>

<details>
<summary>Look up record and workflow terms</summary>

**Alignment root**
The resolved home of engineering configuration. Not necessarily the source checkout or every record’s store.
**Canonical reference**
The stable identity returned by the owning tool. Prefer it over guessed physical paths.
**Initiative**
A complete specification that can group executable tickets.
**Direct blocker**
A prerequisite ticket that must complete first. Reverse dependencies are derived, not a second authoritative list.
**Frontier**
The tickets whose prerequisites are complete. Execution still requires readiness, ownership, and workflow checks.
**Receipt**
An append-only durable record of a worktree phase, linked to source identity and prior events.
**Projection**
A generated view of history, not authoritative execution state.
**Review verdict**
Success or failure for the exact source reviewed. A source change requires a new review.

</details>

<details>
<summary>Use the direct read-only CLI entry points</summary>

Prefer agent prompts when starting out. For direct shell use, first resolve each installed skill directory to an absolute path. The variables below must already contain those directories.

```
"$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts"
"$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve ticket --id TICKET_ID --json
"$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve workflow --id TICKET_ID --json
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" TICKET_REF --json
```

Run from the target repository or surviving base checkout. Invoke entry points directly: their shebangs select the runtime. Do not prefix them with `bun`. A resolved workflow path does not prove the workflow exists.

</details>

## Sources and scope

This is an onboarding report, not a replacement for installed playbooks. It reflects repository and installed skill guidance inspected on 30 November 2026. It does not change tracker configuration or workflow records.

<details>
<summary>Inspect authoritative sources and known inconsistencies</summary>

- **Location ownership:** [`shared-context`](/bundles/agent-core/skill/shared-context/) and its [storage reference](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/storage.md).
- **Tracker ownership:** [`reading-and-writing-tickets`](/bundles/matt-pocock/skill/reading-and-writing-tickets/) and its [usage and routing procedure](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/usage.md).
- **Delivery ownership:** [`worktree`](/bundles/developer/skill/worktree/), [receipts and recovery](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md), and [goal playbook](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/goal.md).
- **Planning sequence:** [`setup-matt-pocock-skills`](/bundles/matt-pocock/skill/setup-matt-pocock-skills/), [`grilling`](/bundles/matt-pocock/skill/grilling/), [`research`](/bundles/matt-pocock/skill/research/), [`prototype`](/bundles/matt-pocock/skill/prototype/), [`to-spec`](/bundles/matt-pocock/skill/to-spec/), and [`to-tickets`](/bundles/matt-pocock/skill/to-tickets/).
- **Repository vocabulary:**[engineering context](https://github.com/zenobi-us/dotfiles/blob/master/CONTEXT.md), [context map](https://github.com/zenobi-us/dotfiles/blob/master/CONTEXT-MAP.md), and [tracker configuration](https://github.com/zenobi-us/dotfiles/blob/master/docs/agents/issue-tracker.md).
- **Documentation method:**[Diátaxis framework](https://diataxis.fr/) and [tutorial guidance](https://diataxis.fr/tutorials/).

**Schema caution:** the current ticket skill requires v2 schemas for new Local Markdown records, while `to-tickets` and repository tracker guidance still mention v1. This report does not prescribe schema payloads. Let the owning ticket command validate compatibility; stop if it reports a conflict. Do not hand-edit records to bypass it.

Commands in this report are request examples unless labelled as observed. The route report was run read-only for this checkout. No tutorial-driven mutation, goal, review, merge, push, or storage migration was executed to author the report.

</details>

## Maintain this guide

The canonical content lives in `docs/website/content/guides/engineering-skills/`. Edit these Markdown pages, not the generated HTML. Mermaid diagrams stay beside the prose they explain. Existing skill pages and playbooks remain authoritative.

Use single backticks for inline command mentions, skill names, paths, and identifiers. Keep the full invocation and its arguments in one code span. Use fenced code blocks for long commands and multiline prompts. Link skill names with code inside the link label. The shared guide stylesheet distinguishes inline code from fenced blocks on the website and in the offline export.

Fenced blocks render with a top-right Copy button. Hover or keyboard focus reveals it; touch screens keep it visible. Inline OMP commands are keyboard-accessible copy controls; paths and existing links stay unchanged. Copying never executes commands. See the [`CopyButton` and `CodeBlock` examples](/design-system/components/) for React composition. If clipboard access fails, select and copy the text manually.

From the repository root, regenerate the website and offline guide with:

```sh
mise run website:build
```

To regenerate only compiled content and the standalone export, run `bun run guides:export` from `docs/website/`. The export writes `artifacts/skills-getting-started.html` and the website download.
