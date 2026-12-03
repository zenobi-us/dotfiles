// The shared writer owns persistence; these pure hooks preserve authored faction content.
import type { UpgradeOwner } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { detectLegacy, identify, parseRecord, preservedContent, readRecord, upgradeRecord } from "./records.ts";

const owner: UpgradeOwner = {
  identify,
  detectLegacy,
  validate(contract, content) {
    try { return readRecord(content).contract === contract; } catch { return false; }
  },
  preservation: preservedContent,
  mutable(path, content) {
    return !/(?:^|\/)(?:events|receipts|artifacts|snapshots|evidence)(?:\/|$)/.test(path)
      && parseRecord(content).metadata.immutable !== true;
  },
  destinations(operation) {
    if (!["append-note", "upgrade"].includes(operation)) throw new Error("Supported operations are append-note and explicit upgrade.");
    return ["faction-record/v2"];
  },
  convert(procedure, from, to, content) {
    if (procedure !== "file:references/upgrade-faction-v1-v2.txt" || from !== "faction-record/v1" || to !== "faction-record/v2") throw new Error("No declared faction conversion matches this operation.");
    return { content: upgradeRecord(content), lossless: true, requiresDecision: false };
  },
  mutate(operation, _contract, content, request) {
    if (operation !== "append-note" || !request || typeof request !== "object" || Array.isArray(request)) throw new Error("append-note requires a JSON object with only a note string.");
    const fields = Object.keys(request);
    const note = (request as Record<string, unknown>).note;
    if (fields.length !== 1 || fields[0] !== "note" || typeof note !== "string" || !note.trim()) throw new Error("append-note requires only a nonblank note string.");
    if (!note.isWellFormed()) throw new Error("append-note requires well-formed Unicode without unpaired surrogates.");
    const newline = parseRecord(content).newline;
    return `${content}${content.endsWith("\n") ? newline : newline + newline}${note}${newline}`;
  },
};
export default owner;