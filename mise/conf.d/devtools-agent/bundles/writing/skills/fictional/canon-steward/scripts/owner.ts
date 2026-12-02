// Only an explicit append-note request may change a current mutable record.
import type { UpgradeOwner } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { detectLegacy, parseRecord, readRecord } from "./records.ts";

const current = ["canon-source-record/v2", "canon-reconciliation/v2"];
const owner: UpgradeOwner = {
  identify(content) {
    const { metadata } = parseRecord(content);
    if (!Object.hasOwn(metadata, "schemaVersion")) return null;
    if (typeof metadata.schemaVersion !== "string" || !metadata.schemaVersion) throw new Error("Malformed explicit record identity.");
    return metadata.schemaVersion;
  },
  detectLegacy,
  validate(contract, content) {
    try { return readRecord(content).contract === contract; } catch { return false; }
  },
  preservation(_contract, content) { return content; },
  mutable(path, content) {
    return !/(?:^|\/)(?:events|receipts|artifacts|snapshots|evidence)(?:\/|$)/.test(path) && parseRecord(content).metadata.immutable !== true;
  },
  destinations(operation) {
    if (!["append-note", "upgrade"].includes(operation)) throw new Error("Supported operations are append-note and explicit upgrade inspection.");
    return current;
  },
  convert() { throw new Error("No lossless upgrade is declared. Keep the original and author a separate current record after review."); },
  mutate(operation, _contract, content, request) {
    if (operation !== "append-note" || !request || typeof request !== "object" || Array.isArray(request)) throw new Error("append-note requires a JSON object with one note string.");
    const fields = Object.keys(request);
    const note = (request as Record<string, unknown>).note;
    if (fields.length !== 1 || fields[0] !== "note" || typeof note !== "string" || !note.trim()) throw new Error("append-note requires only a nonblank note string.");
    // Retaining the exact prefix protects comments, unknown metadata, ordering and authored interpretation.
    return `${content}${content.endsWith("\n") ? "\n" : "\n\n"}${note}\n`;
  },
};
export default owner;
