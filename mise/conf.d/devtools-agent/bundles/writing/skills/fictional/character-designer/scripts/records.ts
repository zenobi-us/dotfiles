// Character metadata selects interpretation; authored Markdown and YAML remain byte-preserved.
import Ajv from "ajv@8.17.1";
import { parseDocument } from "yaml@2.8.1";
import { readFileSync } from "node:fs";

export interface CharacterRecord {
  contract: string;
  metadataYaml: string;
  body: string;
}
const validators = new Map([1, 2].map(version => {
  const schema = JSON.parse(readFileSync(new URL(`../references/character-record-v${version}.schema.json`, import.meta.url), "utf8"));
  return [`character-record/v${version}`, new Ajv({ strict: false }).compile(schema)] as const;
}));

export function readRecord(content: string): CharacterRecord {
  const parsed = parseRecord(content);
  const explicit = identify(content);
  const contract = explicit ?? detectLegacy(content)[0];
  if (!contract || !validators.get(contract)?.({ metadata: parsed.metadata, body: parsed.body })) {
    throw new Error("Character record does not match a supported owner definition. Preserve local templates for their owner.");
  }
  return { contract, metadataYaml: parsed.metadataYaml, body: parsed.body };
}

export function identify(content: string): string | null {
  const { metadata } = parseRecord(content);
  if (!Object.hasOwn(metadata, "schemaVersion")) return null;
  if (typeof metadata.schemaVersion !== "string" || !metadata.schemaVersion) throw new Error("schemaVersion must be a nonempty string.");
  return metadata.schemaVersion;
}

export function detectLegacy(content: string): string[] {
  const parsed = parseRecord(content);
  if (Object.hasOwn(parsed.metadata, "schemaVersion")) return [];
  return validators.get("character-record/v1")!({ metadata: parsed.metadata, body: parsed.body }) ? ["character-record/v1"] : [];
}

export function parseRecord(content: string): { metadata: Record<string, unknown>; metadataYaml: string; body: string; prefix: string; newline: string } {
  const header = /^(?:\uFEFF)?---(\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!header) throw new Error("Character facet requires closed YAML frontmatter.");
  const document = parseDocument(header[2]!, { uniqueKeys: true });
  if (document.errors.length) throw new Error("Character frontmatter is invalid or has duplicate keys.");
  // Use decoded values only for owner validation and mutation guards, never as reader output.
  // The exact YAML slice preserves extension numbers that JavaScript and JSON cannot represent.
  const metadata = document.toJS({ maxAliasCount: 0 });
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("Character frontmatter must be a mapping.");
  // Alternate identity fields cannot override source attribution or disguise future formats as legacy.
  for (const field of ["schema", "schema_version", "contract", "contractVersion"]) {
    if (Object.hasOwn(metadata, field)) throw new Error("An unsupported reserved identity field is present; preserve the original record.");
  }
  if (Object.hasOwn(metadata, "immutable") && typeof metadata.immutable !== "boolean") throw new Error("immutable must be a boolean.");
  return { metadata, metadataYaml: header[2]!, body: content.slice(header[0].length), prefix: header[0], newline: header[1]! };
}

export function upgradeRecord(content: string): string {
  if (readRecord(content).contract !== "character-record/v1") throw new Error("Only an unversioned fallback character facet can upgrade.");
  const opening = /^(?:\uFEFF)?---\r?\n/.exec(content)![0];
  return `${opening}schemaVersion: character-record/v2${parseRecord(content).newline}${content.slice(opening.length)}`;
}

export function preservedContent(contract: string, content: string): string {
  if (contract === "character-record/v1") return content;
  // Conversion inserts this one exact line. Comparing the rest as bytes avoids lossy YAML round trips.
  return content.replace(/^((?:\uFEFF)?---\r?\n)schemaVersion: character-record\/v2\r?\n/, "$1");
}
