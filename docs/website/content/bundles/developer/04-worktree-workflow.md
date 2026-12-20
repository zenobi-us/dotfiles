---
kind: explanation
title: Worktree workflow
---

The `worktree` skill coordinates ticket work across Worktrunk worktrees, fresh agent sessions, independent review, and durable records.
Read [the workflow maps](/bundles/developer/skill/worktree/) for ownership, handoffs, review gates, and record boundaries.

## Configure the five phases

Use [Configure and inspect worktree phases](/bundles/developer/skill/worktree/how-to/) for the policy procedure and canonical example.
The guide stays beside the skill source. The website renders that source instead of maintaining another policy definition.
Reach it through [Shared agent tooling](/modules/devtools-agent/), this bundle, or the worktree skill page.

Policy follows the shared-context alignment route. Repository, shared, and mixed stores can select different policy authority from the ticket store.
An absent policy inherits the active caller model. Invalid policy blocks launch rather than selecting a fallback.

## Keep coordination separate from phase work

The initiating chat remains the dispatcher. Each start, review, fix, submit, and finish operation uses a fresh authorized worker.
The explorer confirms canonical policy and active selection before launch. Goal preparation remains read-only until scope and operations receive approval.
Independent review uses separate Standards and Spec reviewers through verified selection. Local review does not replace that phase.

A current SUCCESS covers the exact source commit and tree. A new source change requires a new review.
Direct integration can proceed to finish without submit. Custom instructions do not approve publication or cleanup.

## Read evidence within its limits

The launch retains requested selection separately from observed worker identity.
Adapter and version support vary. Read [Session model runtime](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md) for the capability table and lifecycle limits.
No adapter proves invisible provider-internal routing.

Interrupted submit or finish requires inspection of actual effects before retry.
Removed-source delivery retains the reviewed source identity and requires source-removal authorization.
Accepted integration and cleanup remain separate facts. Cleanup pending does not authorize a second integration.
