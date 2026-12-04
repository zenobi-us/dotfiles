// World operations validate shared facet metadata while retaining exact authored YAML and lore.
import Ajv from "ajv@8.17.1";
import { parseDocument } from "yaml@2.8.1";
import { readFileSync } from "node:fs";

const contract = "narrative-facet/v1";
const validate = new Ajv({ strict: false }).compile(JSON.parse(readFileSync(new URL("../../narrative-repo-setup/references/narrative-facet-v1.schema.json", import.meta.url), "utf8")));
const types: Record<string, true> = { place: true, faction: true, technology: true, history: true, term: true, event: true };

export function parseRecord(content: string) {
  if (!content.isWellFormed()) throw new Error("World text must contain well-formed Unicode.");
  const header = /^(?:\uFEFF)?---(\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!header) throw new Error("World facets require closed YAML frontmatter; ordinary lore prose is exempt.");
  const document = parseDocument(header[2]!, { uniqueKeys: true });
  if (document.errors.length) throw new Error("World frontmatter is malformed or has duplicate keys.");
  const metadata = document.toJS({ maxAliasCount: 0 });
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("World frontmatter must be a mapping.");
  for (const field of ["schema", "schema_version", "contract", "contractVersion"]) if (Object.hasOwn(metadata, field)) throw new Error("Unsupported reserved identity field; preserve the source.");
  if (Object.hasOwn(metadata, "immutable") && typeof metadata.immutable !== "boolean") throw new Error("immutable must be a boolean.");
  return { metadata: metadata as Record<string, unknown>, metadataYaml: header[2]!, body: content.slice(header[0].length), newline: header[1]! };
}

export function identify(content: string): string | null {
  const { metadata } = parseRecord(content);
  if (!Object.hasOwn(metadata, "schemaVersion")) return null;
  if (typeof metadata.schemaVersion !== "string" || !metadata.schemaVersion) throw new Error("schemaVersion must be a nonempty string.");
  return metadata.schemaVersion;
}

export function readRecord(content: string) {
  const parsed = parseRecord(content);
  const explicit = identify(content);
  if (explicit !== null && explicit !== contract) throw new Error("Unknown explicit world contract; legacy fallback is forbidden.");
  if (!validate({ metadata: parsed.metadata, body: parsed.body }) || !Object.hasOwn(types, String(parsed.metadata.type)) || !String(parsed.metadata.id).startsWith(`${parsed.metadata.type}.`)) throw new Error("World facet does not match its authoritative shared definition or world type.");
  // Identity is authoritative outside the raw extensions, including unsafe integer lexemes.
  return { contract, id: String(parsed.metadata.id), type: String(parsed.metadata.type), metadataYaml: parsed.metadataYaml, body: parsed.body };
}

export function detectLegacy(content: string): string[] {
  if (identify(content) !== null) return [];
  try { return [readRecord(content).contract]; } catch { return []; }
}
