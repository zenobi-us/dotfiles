// Owns catalog interpretation and pure conversion. Shared upgrades own persistence.
import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { UpgradeOwner } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

export const historical = "design-source-metadata/v1";
export const current = "design-source-metadata/v2";
export const skillRoot = fileURLToPath(new URL("../", import.meta.url));
export const catalogPath = resolve(skillRoot, "assets/sources.json");

interface SourceEntry extends Record<string, unknown> {
  style: string;
  asset: string;
  source: { repository: string; path: string; localPath: string; [key: string]: unknown };
  sha256: string;
}
interface Catalog extends Record<string, unknown> {
  schemaVersion: number | string;
  capturedAt: string;
  sources: SourceEntry[];
}

/** Reads either explicit format and verifies bundled bytes, never provenance locations. */
export async function readCatalog(path = catalogPath): Promise<Catalog> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("Source catalog must contain valid UTF-8 text.");
  const catalog = validateCatalog(content);
  await Promise.all(catalog.sources.map((entry) => readAsset(entry)));
  return catalog;
}

/** Selects one association; equal checksums do not merge styles or source locations. */
export async function selectSource(style: string, asset: string, path = catalogPath): Promise<{ entry: SourceEntry; path: string; text: string }> {
  const catalog = await readCatalog(path);
  const entry = catalog.sources.find((source) => source.style === style && source.asset === asset);
  if (!entry) throw new Error("Select an existing style and asset association from the catalog.");
  return { entry, ...await readAsset(entry) };
}

export function validateCatalog(content: string, contract?: string): Catalog {
  const { value } = parseCatalog(content);
  const identity = identify(content);
  if (!identity || (contract !== undefined && identity !== contract)) throw new Error("Catalog identity does not match its declared contract.");
  if (!nonempty(value.capturedAt) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.capturedAt)
    || !Number.isFinite(Date.parse(value.capturedAt)) || new Date(value.capturedAt).toISOString() !== value.capturedAt) throw new Error("capturedAt must be an ISO UTC timestamp with milliseconds.");
  if (!Array.isArray(value.sources) || value.sources.length === 0) throw new Error("sources must be a nonempty ordered array.");
  const associations = new Set<string>();
  for (const entry of value.sources) {
    if (!object(entry) || !nonempty(entry.style) || !nonempty(entry.asset)
      || !/^styles\/(report-dashboard|widget-grid-dashboard|project-info)\/[A-Z-]+\.md$/.test(entry.asset)
      || entry.asset.split("/")[1] !== entry.style || !object(entry.source)
      || ![entry.source.repository, entry.source.path, entry.source.localPath].every(nonempty)
      || typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error("Each source requires a style, matching bundled asset, provenance locations, and SHA-256.");
    }
    const key = `${entry.style}/${entry.asset}`;
    if (associations.has(key)) throw new Error("Duplicate style and asset association.");
    associations.add(key);
  }
  return value as Catalog;
}

const owner: UpgradeOwner = {
  identify,
  detectLegacy() { return []; },
  validate(contract, content) { validateCatalog(content, contract); return true; },
  preservation(_contract, content) { return replaceIdentity(content, '"catalog-identity"'); },
  mutable(path, content) {
    return parseCatalog(content).value.immutable !== true
      && !path.split(/[\\/]/).some((part) => ["events", "receipts", "snapshots", "artifacts"].includes(part));
  },
  destinations(operation) {
    if (operation !== "upgrade") throw new Error("Only explicit metadata upgrade is supported.");
    return [current];
  },
  convert(procedure, from, to, content) {
    if (procedure !== "file:references/source-metadata-upgrade.md" || from !== historical || to !== current) {
      throw new Error("Unsupported metadata conversion endpoints or procedure.");
    }
    validateCatalog(content, historical);
    return { content: replaceIdentity(content, JSON.stringify(current)), lossless: true, requiresDecision: false };
  },
  mutate() { throw new Error("Metadata mutation is not supported; use explicit upgrade."); },
};
export default owner;

function identify(content: string): string | null {
  const { value } = parseCatalog(content);
  if (Object.hasOwn(value, "schema")) throw new Error("Catalog schema is unsupported; use exactly one schemaVersion field.");
  if (!Object.hasOwn(value, "schemaVersion")) return null;
  if (value.schemaVersion === 1) return historical;
  if (value.schemaVersion === current) return current;
  throw new Error("Unsupported explicit catalog schemaVersion; expected numeric 1 or design-source-metadata/v2.");
}

async function readAsset(entry: SourceEntry): Promise<{ path: string; text: string }> {
  const root = await realpath(resolve(skillRoot, "assets"));
  const path = await realpath(resolve(root, entry.asset));
  if (!path.startsWith(`${root}${sep}`)) throw new Error("Bundled asset must remain inside the installed assets directory.");
  const bytes = await readFile(path);
  if (createHash("sha256").update(bytes).digest("hex") !== entry.sha256) throw new Error("Bundled asset checksum mismatch; catalog and asset remain unchanged.");
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) throw new Error("Bundled design asset must contain UTF-8 text.");
  return { path, text };
}

// Keep all authored bytes, including unknown numeric lexemes, rather than JSON round-tripping.
function replaceIdentity(content: string, replacement: string): string {
  const { start, end } = parseCatalog(content);
  if (start === undefined || end === undefined) throw new Error("Catalog schemaVersion is required; no unversioned format is supported.");
  return content.slice(0, start) + replacement + content.slice(end);
}

function parseCatalog(content: string): { value: Record<string, unknown>; start?: number; end?: number } {
  const value: unknown = JSON.parse(content);
  if (!object(value)) throw new Error("Catalog must be a JSON object.");
  const tokens = [...content.matchAll(/"(?:\\[\s\S]|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}\[\],:]/g)];
  const stack: (Set<string> | null)[] = [];
  let start: number | undefined;
  let end: number | undefined;
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index][0];
    if (token === "{") stack.push(new Set());
    else if (token === "[") stack.push(null);
    else if (token === "}" || token === "]") stack.pop();
    else if (token.startsWith('"') && tokens[index + 1]?.[0] === ":") {
      const key = JSON.parse(token) as string;
      const keys = stack[stack.length - 1];
      if (!keys || keys.has(key)) throw new Error("Duplicate JSON object keys are not supported.");
      keys.add(key);
      if (stack.length === 1 && key === "schemaVersion") {
        const identity = tokens[index + 2];
        start = identity.index;
        end = start! + identity[0].length;
      }
    }
  }
  return { value, start, end };
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
