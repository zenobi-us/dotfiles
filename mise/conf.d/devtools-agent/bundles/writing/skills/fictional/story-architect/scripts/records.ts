// Story readers validate owner metadata without serializing authored YAML or arc prose.
import Ajv, { type ValidateFunction } from "ajv@8.17.1";
import { parseDocument } from "yaml@2.8.1";
import { readFileSync } from "node:fs";

const definitions = [
  ["narrative-facet/v1", "../../narrative-repo-setup/references/narrative-facet-v1.schema.json"],
  ["story-record/v1", "../references/story-record-v1.schema.json"],
] as const;
const validators = new Map<string, ValidateFunction>(definitions.map(([id, path]) => [id, new Ajv({ strict: false }).compile(JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")))]));

export function readRecord(content: string): { contract: string; metadataYaml: string; body: string } {
  const parsed = parseRecord(content);
  const explicit = identify(content);
  const matches = explicit === null ? detectLegacy(content) : [explicit];
  if (matches.length !== 1) throw new Error("Unversioned story must match exactly one supported definition.");
  const contract = matches[0]!;
  if (!validators.get(contract)?.({ metadata: parsed.metadata, body: parsed.body })) throw new Error("Story metadata does not match an accepted definition; preserve the local format for its owner.");
  if (contract === "narrative-facet/v1" && (parsed.metadata.type !== "story" || !String(parsed.metadata.id).startsWith("story."))) throw new Error("Story operations require a story facet with a story-prefixed ID.");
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
  return [...validators].filter(([, validate]) => validate({ metadata: parsed.metadata, body: parsed.body })).map(([id]) => id);
}

export function parseRecord(content: string): { metadata: Record<string, unknown>; metadataYaml: string; body: string; newline: string } {
  const header = /^(?:\uFEFF)?---(\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!header) throw new Error("Story records require closed YAML frontmatter; ordinary prose is exempt.");
  const document = parseDocument(header[2]!, { uniqueKeys: true });
  if (document.errors.length) throw new Error("Story frontmatter is malformed or has duplicate keys.");
  const metadata = document.toJS({ maxAliasCount: 0 });
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("Story frontmatter must be a mapping.");
  for (const field of ["schema", "schema_version", "contract", "contractVersion"]) if (Object.hasOwn(metadata, field)) throw new Error("Unsupported reserved identity field; preserve the source.");
  if (Object.hasOwn(metadata, "immutable") && typeof metadata.immutable !== "boolean") throw new Error("immutable must be a boolean.");
  // Return exact source YAML, not decoded extensions: unsafe integers and signed zero must survive JSON output.
  return { metadata, metadataYaml: header[2]!, body: content.slice(header[0].length), newline: header[1]! };
}
