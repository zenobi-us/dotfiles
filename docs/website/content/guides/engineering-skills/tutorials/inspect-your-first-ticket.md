---
title: "Inspect your first ticket"
description: "Locate context, read an existing ticket, and identify a safe next action without changing state."
kind: tutorial
order: 10
updated: "2026-11-30"
---

We will locate this repository’s context, read one existing ticket, and identify its safe next action. Nothing is claimed, implemented, merged, or pushed.

**Before you begin:** open OMP in a configured repository with these skills installed and at least one existing executable ticket. No ticket yet? Use [Plan a new piece of work](/guides/engineering-skills/how-to/plan-work/) after setup.

<details>
<summary>What if the repository is not configured?</summary>

Stop this lesson and follow [Set up your repository and tracker](/guides/engineering-skills/how-to/setup/). Return after setup reports successful verification. Do not initialize storage merely to make a missing path exist.

</details>

1. **Locate the context.** Send this read-only prompt in OMP:

   ```
   Use shared-context to report this repository’s alignment root and route table. Do not initialize or migrate storage.
   ```

   **Look for:** the alignment root and separate routes for tickets, initiatives, workflows, and evidence. “Mixed” is valid; it does not mean an error.

2. **Find and read one ticket.** Send this read-only prompt:

   ```
   Use reading-and-writing-tickets to list this repository’s executable tickets. Read the first listed ticket, including its discussion and direct blockers. Return its canonical reference. Do not change any record.
   ```

   **Look for:** a stable ticket reference, its intended behaviour, acceptance criteria, and blockers. Keep the returned reference for step 3.

3. **Inspect its workflow.** Replace `TICKET_REF` with the reference returned above:

   ```
   Use worktree to inspect TICKET_REF and explain the recommended action, mode, reason, and approval requirement. Do not run a phase or change any state.
   ```

   **Look for:** a decision grounded in current records. An existing ticket might need review, reconciliation, observation, or a blocked-state explanation—not a new start.

4. **Check what you learned.** Ask the agent to name the skill responsible for each of these:

   - **Record location:** `shared-context`.
   - **Requirements and blockers:** `reading-and-writing-tickets`.
   - **Safe execution action:** the `worktree` inspector and playbook.

You have completed the lesson when you can name the ticket, find its requirements, and explain why its next action is safe or blocked.

[Next: deliver a ready ticket →](/guides/engineering-skills/how-to/deliver-a-ticket/)
