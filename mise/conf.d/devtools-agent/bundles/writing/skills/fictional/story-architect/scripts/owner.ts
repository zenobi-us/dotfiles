// Additive story revisions preserve every existing choice, reference and chronology byte.
import type { UpgradeOwner } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { detectLegacy, identify, parseRecord, readRecord } from "./records.ts";

const owner: UpgradeOwner = {
  identify,
  detectLegacy,
  validate(contract, content) {
    try { return readRecord(content).contract === contract; } catch { return false; }
  },
  preservation(_contract, content) { return content; },
  mutable(path, content) {
    return !/(?:^|\/)(?:events|receipts|artifacts|snapshots|evidence)(?:\/|$)/.test(path)
      && parseRecord(content).metadata.immutable !== true;
  },
  destinations(operation) {
    if (!["append-note", "upgrade"].includes(operation)) throw new Error("Supported operations are append-note and upgrade preflight.");
    return ["narrative-facet/v1"];
  },
  convert() { throw new Error("No story conversions are declared; preserve historical records."); },
  mutate(operation, _contract, content, request) {
    if (operation !== "append-note" || !request || typeof request !== "object" || Array.isArray(request)) throw new Error("append-note requires an object with only a note string.");
    const fields = Object.keys(request);
    const note = (request as Record<string, unknown>).note;
    if (fields.length !== 1 || fields[0] !== "note" || typeof note !== "string" || !note.trim() || !note.isWellFormed()) throw new Error("note must be a nonblank, well-formed Unicode string; no other fields are accepted.");
    if (identify(content) !== "narrative-facet/v1") throw new Error("Unversioned stories are read-only; no identity conversion is declared.");
    const newline = parseRecord(content).newline;
    return `${content}${content.endsWith("\n") ? newline : newline + newline}${note}${newline}`;
  },
};
export default owner;
