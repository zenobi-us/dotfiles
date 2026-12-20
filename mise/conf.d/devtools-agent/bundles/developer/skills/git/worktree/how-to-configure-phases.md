---
title: Configure and inspect worktree phases
---

Use this guide to select models and add instructions without changing phase approval gates.
The result is one resolved policy for start, review, fix, submit, and finish.

## Prerequisites

Use a repository with a canonical origin and resolved shared-context routes.
Use the designated surviving context checkout, not a stale source-worktree copy.
Install the worktree and shared-context skills and the selected agent's owned runtime extension.
Read the [verified capability table](../../../../agent-core/skills/muxer-subagents/references/model-runtime.md#verified-capabilities) before selecting an agent/version.

## Procedure

1. Set `CONTEXT_CHECKOUT` to the absolute context-checkout path.
   Set `SHARED_CONTEXT_SKILL_ROOT` and `WORKTREE_SKILL_ROOT` to their absolute installed skill directories.
2. Resolve the policy location from that checkout:

   ```sh
   cd "$CONTEXT_CHECKOUT"
   "$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve worktree-config --json
   ```

   The alignment route selects the policy store. Mixed stores do not imply repository policy.
   Resolution creates nothing. Storage initialization or migration requires a separate explicit request.
3. At the returned path, use the [complete policy example](references/configuration.md#configuration-example).
   Replace native targets with available account models. Keep authored instructions and unrelated policy entries intact.
   An absent file inherits the active caller. An existing empty or invalid file blocks launch.
4. Inspect the policy without starting a session:

   ```sh
   "$WORKTREE_SKILL_ROOT/scripts/inspect-policy.ts" --repository "$CONTEXT_CHECKOUT" --agent omp
   ```

5. Inspect all five rows. Make sure that requested selectors, provenance, instructions, and resolved storage match your intent.
   A null inherited selection requires a later live caller probe. Inspection alone is not model verification.

## Use and approval

Use the existing worktree phase or explorer action after normal ticket and ownership checks.
The dispatcher starts one fresh worker for each authorized phase. The current chat remains the coordinator.
The explorer confirmation binds canonical policy and the active caller selection. A change requires a fresh confirmation.
The goal entrypoint preserves that same caller rather than opening a startup-default coordinator.
Read [sessions and entrypoints](references/configuration.md#sessions-and-entrypoints) for nested review and approval boundaries.

A current independent SUCCESS can proceed directly to finish under direct integration policy. Submit is not mandatory.
Custom instructions cannot approve merge, push, ticket completion, or source removal.

## Verify and recover

A successful inspection reports the policy path and digest, plus all five phase rows.
A successful launch also retains requested selection and independently observed worker evidence.
Read [model verification](references/configuration.md#model-verification) before treating an adapter observation as enforcement.

If policy inspection fails, correct the reported policy error at its resolved path.
If storage must move, use the [shared-context storage procedure](../../../../agent-core/skills/shared-context/references/storage.md#worktree-policy-storage).
If launch fails or submit/finish stops, preserve actual effects and use the [dispatch recovery boundary](references/dispatch.md).
Do not repeat a publication or cleanup operation merely because its result delivery failed.

Return to the [worktree skill](SKILL.md) or the [phase policy reference](references/configuration.md).
