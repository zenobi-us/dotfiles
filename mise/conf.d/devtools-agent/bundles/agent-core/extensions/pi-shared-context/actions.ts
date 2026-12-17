// Pi/OMP session delivery stays separate from shared action policy.
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { actionChoices, buildSessionPrompt, isWorktreeAction, type SessionRequest } from "../../../developer/skills/git/worktree/scripts/session-actions";
import { requestRuntimeProbe } from "../../skills/muxer-subagents/scripts/runtime/extension-probe";
import { inspectPolicy } from "../../../developer/skills/git/worktree/scripts/policy";
import { validatePhaseConfirmation } from "../../../developer/skills/git/worktree/scripts/entrypoint-policy";

/** Revalidate phase policy in the coordinator; only planning actions replace the chat. */
export async function launchExplorerSession(pi: ExtensionAPI, ctx: ExtensionCommandContext, request: SessionRequest): Promise<boolean> {
  const choice = actionChoices(request.target, request.snapshot, request.workflow, pi.getCommands()).find(item => item.action === request.action);
  if (!choice) throw new Error("This action is not available for the selected target.");
  if (choice.disabledReason) throw new Error(choice.disabledReason);
  if (isWorktreeAction(request.action)) {
    if (!request.confirmation) throw new Error("Phase actions require policy-bound confirmation");
    const state = await requestRuntimeProbe(pi.events, ctx.sessionManager.getSessionId());
    const exec = (command: string, args: string[], cwd?: string) => pi.exec(command, args, { cwd });
    const policy = await inspectPolicy(request.confirmation.repository, state.agent, exec, {
      model: state.observed.model, ...(state.observed.provider ? { provider: state.observed.provider } : {}),
    });
    await validatePhaseConfirmation(request.confirmation, request.confirmation.repository, policy, request.action, state, exec);
    pi.sendUserMessage(buildSessionPrompt(request));
    return true;
  }
  const message = buildSessionPrompt(request);
  const parentSession = ctx.sessionManager.getSessionFile();
  let opened = false;
  try {
    const result = await ctx.newSession({
      parentSession,
      withSession: async next => {
        opened = true;
        await next.sendUserMessage(message);
      },
    });
    if (result.cancelled) return false;
    // Pi replaces the API through withSession; OMP keeps it live and ignores that callback.
    if (!opened) {
      opened = true;
      pi.sendUserMessage(message);
    }
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${opened ? "New session opened, but prompt delivery failed" : "Could not open a new session"}: ${message}`, { cause: error });
  }
}
