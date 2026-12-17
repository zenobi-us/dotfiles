// The inspected OMP versions have no model-select hook. Their public journal retains
// explicit selections, including roundtrips between tool boundaries.
import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import type { LiveContext } from "./live.ts";
import { nonempty, type ModelIdentity } from "./model-state.ts";

export function ompContext(ctx: ExtensionContext): LiveContext {
  let consumed = ctx.sessionManager.getEntries().length;
  const resolve = (spec: string): ModelIdentity => {
    const model = ctx.models.resolve(spec);
    if (!model) throw new Error(`Unresolved OMP native selector: ${spec}`);
    return { provider: model.provider, model: model.id };
  };
  return {
    session: () => ctx.sessionManager.getSessionId(),
    model: () => {
      const model = ctx.models.current();
      return { provider: nonempty(model?.provider, "provider"), model: nonempty(model?.id, "model") };
    },
    resolve: selection => resolve(selection.provider ? `${selection.provider}/${selection.model}` : selection.model),
    *changes() {
      // getEntries is the supported snapshot API; no private host state is read.
      const entries = ctx.sessionManager.getEntries();
      if (entries.length < consumed) throw new Error("OMP session selection history was replaced");
      while (consumed < entries.length) {
        const entry = entries[consumed++]!;
        if (entry.type === "model_change" && entry.role !== "fallback" && entry.role !== "prewalk" && !entry.resolvedModelIsFallback) {
          yield resolve(entry.model);
        }
      }
    },
  };
}
