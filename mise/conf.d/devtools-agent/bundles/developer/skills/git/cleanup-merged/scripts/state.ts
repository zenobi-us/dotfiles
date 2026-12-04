// Validates observation state before the hook uses it. Shared contract operations own existing-file writes.
import { isAbsolute, basename } from "node:path";
import type { UpgradeOwner } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

export const STATE = "cleanup-inspection-state/v2";
const LEGACY = "cleanup-inspection-state/v1";
const reserved = ["schema", "version", "schema_version", "contract", "contractVersion", "$schema"];

export interface InspectionState extends Record<string, unknown> {
  checkedAt: number;
  repo: string;
}

function decimal(source: string): string {
  const [mantissa, exponent = "0"] = source.toLowerCase().split("e");
  const digits = mantissa.replace(".", "");
  if (/^-?0+$/.test(digits)) return "0";
  const significant = digits.replace(/0+$/, "");
  return `${BigInt(significant)}e${BigInt(exponent) - BigInt(mantissa.split(".")[1]?.length ?? 0) + BigInt(digits.length - significant.length)}`;
}

// Reject duplicate keys before JSON.parse can hide a conflicting explicit identity.
function uniqueKeys(content: string): void {
  const stack: Array<Set<string> | null> = [];
  const tokens = content.match(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g) ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === "{") stack.push(new Set());
    else if (token === "[") stack.push(null);
    else if (token === "}" || token === "]") stack.pop();
    else if (token.startsWith('"') && tokens[i + 1] === ":") {
      const keys = stack.at(-1);
      const key = JSON.parse(token);
      if (keys?.has(key)) throw new Error("Duplicate state property.");
      keys?.add(key);
    }
  }
}

export function readState(content: string, repo?: string): InspectionState {
  uniqueKeys(content);
  const value = JSON.parse(content, (_key, value, context?: { source?: string }) => {
    if (typeof value === "number" && (!context?.source || !Number.isFinite(value) || Object.is(value, -0) || decimal(context.source) !== decimal(JSON.stringify(value)))) {
      throw new Error("State contains a lossy numeric value.");
    }
    return value;
  });
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("State must be an object.");
  if (reserved.some(key => Object.hasOwn(value, key))) throw new Error("Unsupported reserved state identity.");
  if (Object.hasOwn(value, "schemaVersion") && value.schemaVersion !== STATE) throw new Error("Unsupported explicit state identity.");
  if (!Number.isSafeInteger(value.checkedAt) || value.checkedAt < 0 || typeof value.repo !== "string" || !isAbsolute(value.repo)) throw new Error("Invalid inspection state.");
  if (repo !== undefined && value.repo !== repo) throw new Error("Inspection state belongs to another common Git directory.");
  return value;
}

const owner: UpgradeOwner = {
  identify(content) { const value = readState(content); return Object.hasOwn(value, "schemaVersion") ? STATE : null; },
  detectLegacy(content) { const value = readState(content); return Object.hasOwn(value, "schemaVersion") ? [] : [LEGACY]; },
  validate(contract, content) {
    const value = readState(content);
    return contract === (Object.hasOwn(value, "schemaVersion") ? STATE : LEGACY);
  },
  preservation(_contract, content) { const { schemaVersion, ...authored } = readState(content); return authored; },
  mutable(path, content) {
    const value = readState(content);
    return /^[a-f0-9]{16}\.json$/.test(basename(path)) && !path.split("/").some(part => ["events", "artifacts"].includes(part)) && value.immutable !== true;
  },
  destinations(operation) {
    if (operation !== "record-inspection") throw new Error("Unsupported state operation.");
    return [STATE];
  },
  convert(procedure, from, to, content) {
    if (procedure !== "file:references/contracts/state-upgrade.txt" || from !== LEGACY || to !== STATE) throw new Error("Unsupported state upgrade.");
    return { content: JSON.stringify({ ...readState(content), schemaVersion: STATE }), lossless: true, requiresDecision: false };
  },
  mutate(operation, contract, content, request) {
    if (operation !== "record-inspection" || contract !== STATE || !request || typeof request !== "object" || !("repo" in request) || !("checkedAt" in request) || typeof request.repo !== "string" || !Number.isSafeInteger(request.checkedAt) || Number(request.checkedAt) < 0 || Object.keys(request).sort().join() !== "checkedAt,repo") throw new Error("Invalid inspection update.");
    return JSON.stringify({ ...readState(content, request.repo), checkedAt: request.checkedAt });
  },
};
export default owner;
