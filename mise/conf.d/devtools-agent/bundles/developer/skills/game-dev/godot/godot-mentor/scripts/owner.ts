// The shared upgrade writer owns persistence; this adapter owns preference meaning.
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { realpath } from "node:fs/promises";
import type { UpgradeOwner } from "../../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { current, legacy, parse, identity, validate, checked, patch, storageKey, canonicalProject } from "./state.ts";

export default {
  identify(content) { const value = parse(content); return Object.hasOwn(value, "schemaVersion") ? identity(value) : null; },
  detectLegacy(content) { return validate(legacy, content) ? [legacy] : []; },
  validate,
  preservation(_contract, content) { const { schemaVersion, ...authored } = parse(content); return authored; },
  async mutable(file, content) {
    const value = parse(content);
    if (typeof value.project !== "string" || canonicalProject(value.project) !== value.project) return false;
    const directory = await realpath(join(homedir(), ".godot-prompter/state"));
    return resolve(file) === join(directory, `${storageKey(value.project)}.json`) && value.immutable !== true;
  },
  destinations(operation) {
    if (!["merge", "upgrade"].includes(operation)) throw new Error("Unsupported preference operation.");
    return [current];
  },
  convert(procedure, from, to, content) {
    if (procedure !== "file:references/upgrade-preferences.md" || from !== legacy || to !== current) throw new Error("Unsupported preference upgrade.");
    return { content: JSON.stringify({ ...parse(content), schemaVersion: current }, null, 2) + "\n", lossless: true, requiresDecision: false };
  },
  mutate(operation, contract, content, request) {
    if (operation !== "merge" || contract !== current || !request || typeof request !== "object" || !("project" in request) || typeof request.project !== "string" || !("patch" in request)) throw new Error("Merge requires project and patch.");
    const value = checked(content, canonicalProject(request.project));
    return JSON.stringify({ ...value, ...patch(request.patch) }, null, 2) + "\n";
  },
} satisfies UpgradeOwner;
