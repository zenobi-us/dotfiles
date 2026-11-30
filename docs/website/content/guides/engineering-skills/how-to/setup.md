---
title: "Set up your repository and tracker"
description: "Plan setup, check existing configuration, and understand tracker-specific support."
kind: how-to
order: 20
updated: "2026-11-30"
---

**Use when:** tracker configuration is absent or you want a verification-only check.

1. Ask `shared-context` for the existing routes. Keep established storage unless you explicitly want it changed.
2. Invoke `/skill:setup-matt-pocock-skills`. Answer only unresolved tracker and domain choices.
3. Review the exact before/after plan. Approve that plan before apply.
4. Wait for the ticket skill’s setup verification and publication result.

OMP prompt · verification only

```
Use setup-matt-pocock-skills to check this repository’s current setup without initializing or changing it.
```

**Boundary:** tracker setup and storage migration are different operations. `shared-context` operations `init` and `migrate` require an explicit storage request.

Authority: [`setup-matt-pocock-skills`](/bundles/matt-pocock/skill/setup-matt-pocock-skills/) and [`shared-context`](/bundles/agent-core/skill/shared-context/).

### Choose a supported tracker route

Setup support and ticket-operation support are different. A generated configuration does not prove that the ticket skill can operate that tracker.

Tracker capabilities in the installed skill bundle

| Tracker                          | Setup support                    | Ticket operations                                       |
| -------------------------------- | -------------------------------- | ------------------------------------------------------- |
| [Local Markdown](#tracker-local) | Setup questionnaire and template | Supported through the Local Markdown store              |
| [GitHub Issues](#tracker-github) | Setup questionnaire and template | Supported through configured GitHub operations          |
| [Jira](#tracker-jira)            | No setup template                | Existing configured Jira trackers supported through TWG |
| [GitLab](#tracker-gitlab)        | Configuration rendering only     | No ticket-operation playbook                            |

<details>
<summary>See the tracker setup flowchart</summary>

```mermaid
flowchart TD
 A[Report existing shared-context routes] --> B{Tracker already configured?}
 B -->|Yes| C[Check existing configuration]
 B -->|No| D{Choose tracker}
 D -->|Local Markdown or GitHub| E[Plan tracker setup]
 E --> F[Review exact plan and approve]
 F --> G[Apply and verify setup]
 D -->|Jira| H[No Jira setup template: existing trackers only]
 D -->|GitLab| I[Setup rendering only: no ticket operations]
 C --> J{Requested operation supported?}
 G --> J
 J -->|Yes| K[Read a ticket through the ticket skill]
 J -->|No| L[Stop and report the missing capability]
```

Check existing configuration before changing it. New Local Markdown and GitHub setup follows plan, approval, apply, and verification. Jira requires an existing configured mapping. GitLab configuration rendering does not enable ticket operations.

</details>

<details id="tracker-local">
<summary>Local Markdown · set up file-backed records</summary>

Choose this route when Markdown records should be the source of truth. This repository uses Local Markdown; other repositories can use a different backend.

1. Ask `shared-context` to report the routes. Resolve the ticket and initiative collections independently; either can use repository or shared storage.
2. Use `/skill:setup-matt-pocock-skills` and select `local-markdown`. Preserve existing collection roots, layout, labels, and authored content.
3. Approve the exact setup plan, then let the ticket skill apply and check it. Resolve authored-content conflicts before applying; do not overwrite them.
4. Use `reading-and-writing-tickets` to list initiatives and tickets, or create approved records if the tracker is empty. An initiative’s `index.md` holds its full specification; executable tickets are separate records.

New records use the current schemas validated by the ticket skill. Read-only inspection does not migrate older records. Changing storage or converting schemas needs its own authorized operation.

OMP prompt · plan only

```
Use setup-matt-pocock-skills to plan Local Markdown tracker setup for this repository. Preserve existing stores and collection roots. Show the exact changes and wait for approval before applying.
```

**Check:** setup verification succeeds, collection resolution agrees with the configured backend, and the ticket skill can discover the intended records.

Authority: [Local Markdown store procedure](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/local-markdown.md).

</details>

<details id="tracker-github">
<summary>GitHub Issues · configure hosted issue operations</summary>

Choose this route when GitHub Issues should be the source of truth. GitHub Issues must be enabled for the repository named by the tracker configuration.

1. Use `shared-context` to report the external ticket adapter and the independent routes for file-backed workflow records. Do not create a local ticket mirror as a replacement.
2. Use `/skill:setup-matt-pocock-skills` and select `github`. Review the intended repository, tracker operations, and exact setup changes before approval.
3. Verify that the configured GitHub operations can read the intended repository. Missing access is a prerequisite to resolve, not an empty tracker result.
4. Before publishing initiatives, confirm the configured spec/map issue mapping and native parent/sub-issue operations. Keep native blocker relationships separate from parent membership.

A missing claim, membership, or other requested operation blocks that operation. Do not substitute an arbitrary label, assignee, or ordinary issue.

OMP prompt · plan only

```
Use setup-matt-pocock-skills to plan GitHub Issues setup. Preserve existing context storage. Confirm the target repository and identify missing tracker operations or access. Do not create issues or apply changes before approval.
```

**Check:** setup verifies, ticket reads return canonical issue URLs, and every required initiative relationship and claim operation is defined.

Authority: [GitHub Issues store procedure](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/github-issues.md).

</details>

<details id="tracker-jira">
<summary>Jira · verify an existing configured tracker</summary>

The ticket skill supports Jira operations, but the setup CLI has no Jira template. Do not select another backend to disguise this gap.

1. Ask the ticket skill to read existing tracker configuration and compare it with the shared-context ticket adapter.
2. Use the `twg` and `twg-jira` skills to discover the configured project, parent issue type, required fields, and available operations.
3. Verify a ticket read and its canonical Jira URL. For initiatives, verify the configured Epic or equivalent parent mapping and child relationship support.
4. Confirm the configured claim operation and workflow transitions before requesting mutations. Report missing configuration or unsupported operations instead of guessing fields or states.

OMP prompt · read-only verification

```
Use reading-and-writing-tickets to verify this repository’s existing Jira configuration through twg and twg-jira. Check the project, initiative mapping, claim operation, and dependency support. Report missing prerequisites without changing configuration or issues.
```

**Limit:** a new Jira configuration cannot be initialized by the current setup template workflow. Existing Jira support does not establish a new-setup path.

Authority: [Jira store procedure](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/jira.md) and [tracker operation routing](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/usage.md).

</details>

<details id="tracker-gitlab">
<summary>GitLab · understand the current support limit</summary>

The setup templates can render GitLab configuration, but the ticket skill has no GitLab operation playbook. Rendering is not an end-to-end supported ticket workflow.

If your repository uses GitLab, report the missing operation support before planning ticket-backed execution. Do not create local replacement tickets, switch backends, or migrate records without explicit approval.

For a new workflow that needs supported ticket operations now, choose Local Markdown or GitHub deliberately. Keep the choice of backend separate from the choice of context storage.

Authority: [supported tracker operation routes](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/usage.md) and [setup CLI capabilities](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/setup/cli.md).

</details>

**Ready to continue?** If setup checks pass and a ticket exists, follow [Tutorial · Inspect your first ticket](/guides/engineering-skills/tutorials/inspect-your-first-ticket/). If the tracker is empty, use [Plan a new piece of work](/guides/engineering-skills/how-to/plan-work/).
