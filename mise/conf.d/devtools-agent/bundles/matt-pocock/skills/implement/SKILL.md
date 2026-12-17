---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
user-invocable: true
---

## Language

All agent-authored prose MUST follow **ASD-STE100 Simplified Technical English**. Apply it to questions, explanations, recommendations, issue text, reports, handoffs, and procedures.

- Use short, complete sentences and active voice.
- Use one term for one meaning.
- Put conditions before commands.
- Use imperative sentences for procedures.
- Keep code, identifiers, commands, quoted text, product names, and exact domain terms unchanged.
- Use the `iso-24495-1` skill for the full rule set.

Implement the work described by the user in the spec or tickets.

Use /tdd where possible, at pre-agreed seams.

After the final edit, run the scoped checks for the changed behavior and its callers. Preserve each acceptance case. Do not run the whole repository suite when focused checks cover the change.

Once done, use `code-review` for implementation-local review of committed, staged, and unstaged changes. Include the worktree when implementation is not committed. Pass `--local` to its verified reviewer preparation command and use the designated context checkout. Both axes must use the resolved review model. If nested selected-model delegation is unsupported, preserve the source and report the exact blocker.

Implementation-local review does not create an independent worktree review verdict. Keep its evidence in the implementation artifacts. After implementation completes, a fresh authorized review worker must inspect the exact committed source. That phase writes one source-bound review artifact and one phase verdict. Only that independent review can authorize fix or integration.

Before implementation, use the `reading-and-writing-tickets` skill to resolve the ticket, read its requirements and blockers, claim it, and run any configured local tracker preflight.

Commit your work to the current branch. Before every commit, call the `writing-and-creating-git-commits` skill. Pass the resolved ticket reference from the ticket skill. Keep the commit title within the normal subject limit.

Use the `reading-and-writing-tickets` skill to update ticket state. Set completion only after validation, review, merge, and push succeed.

## Context resolution

Before reading or writing workflow or domain artifacts, use the `agent-core:shared-context` skill from the repository root. Use the root that the skill resolves as `ALIGNMENT_ROOT`. Use the repository root for source code and ordinary project files. Do not inspect the prompt or environment, or derive an alignment path by hand.

For a write under a shared `ALIGNMENT_ROOT`, use the `agent-core:shared-context` skill to resolve tracker, workflow, source, and ADR targets. Use that skill to update the source index only after a source directory changes and to apply the publishing procedure after the write.
Follow [ALIGNMENT-ROOT.md](../../ALIGNMENT-ROOT.md) for the complete rule.
