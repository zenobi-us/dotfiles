// Canon readers preserve authored Markdown; only declared frontmatter drives conflict checks.
import Ajv from "ajv@8.17.1";
import { parseDocument } from "yaml@2.8.1";
import { readFileSync } from "node:fs";

export interface Claim {
  id: string;
  text: string;
  canon: string;
  kind: string;
  locator: string | null;
  uncertainty: string | null;
  era: string | null;
  used_by: string[];
}
export interface ClaimReference { source: string; claim: string }
export interface RecordContent {
  contract: string;
  metadata: Record<string, unknown>;
  body: string;
}
const ajv = new Ajv({ allErrors: true, strict: false });
const validators = new Map(["source-record", "reconciliation"].flatMap(family => [1, 2].map(version => {
  const contract = `canon-${family}/v${version}`;
  const schema = JSON.parse(readFileSync(new URL(`../references/canon-${family}-v${version}.schema.json`, import.meta.url), "utf8"));
  return [contract, ajv.compile(schema)] as const;
})));

/** Reads only the two owning historical templates or an explicit supported identity. Never converts. */
export function readRecord(content: string): RecordContent {
  const { metadata, body } = parseRecord(content);
  let contract: string;
  if (Object.hasOwn(metadata, "schemaVersion")) {
    if (typeof metadata.schemaVersion !== "string" || !metadata.schemaVersion) throw new Error("schemaVersion must be a nonempty string.");
    contract = metadata.schemaVersion;
    if (!contract.endsWith("/v2")) throw new Error("Explicit identity is unsupported; historical templates must be unversioned.");
  } else {
    const matches = detectLegacy(content);
    if (matches.length !== 1) throw new Error("Historical input must match exactly one owning template.");
    contract = matches[0]!;
  }
  const validate = validators.get(contract);
  if (!validate || !validate({ metadata, body })) throw new Error("Record does not match a supported owner definition.");
  if (contract === "canon-source-record/v2") validateClaims(metadata);
  if (contract === "canon-reconciliation/v2") validateConflict(metadata);
  return { contract, metadata, body };
}

export function parseRecord(content: string): { metadata: Record<string, unknown>; body: string } {
  const header = /^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!header) {
    if (/^(?:\uFEFF)?---(?:\r?\n|$)/.test(content)) throw new Error("Frontmatter is not closed.");
    return { metadata: {}, body: content };
  }
  const doc = parseDocument(header[1]!, { uniqueKeys: true });
  if (doc.errors.length) throw new Error("Frontmatter YAML is invalid or has duplicate keys.");
  const metadata = doc.toJS({ maxAliasCount: 0 });
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("Frontmatter must be a mapping.");
  // No supported canon format uses schema; it is not ordinary extension metadata.
  if (Object.hasOwn(metadata, "schema")) throw new Error("The schema identity field is unsupported; preserve the original record.");
  return { metadata, body: content.slice(header[0].length) };
}

export function detectLegacy(content: string): string[] {
  const { metadata, body } = parseRecord(content);
  if (Object.hasOwn(metadata, "schemaVersion")) return [];
  const matches: string[] = [];
  const has = (heading: string) => new RegExp(`^## ${heading}\\r?$`, "m").test(body);
  const source = validators.get("canon-source-record/v1")!;
  if (source({ metadata, body }) && ["Scope", "Summary", "Used claims"].every(has)) matches.push("canon-source-record/v1");
  if (/^# Canon Reconciliation\r?$/m.test(body) && ["Conflict", "Current handling", "Status", "Consequence"].every(has)) {
    const status = /^## Status\r?\n\s*- (resolved|provisional|unresolved)\s*(?:\r?\n|$)/m.exec(body);
    if (status) matches.push("canon-reconciliation/v1");
  }
  return matches;
}

function validateClaims(metadata: Record<string, unknown>): void {
  const ids = new Set<string>();
  for (const claim of metadata.claims as Claim[]) {
    if (ids.has(claim.id)) throw new Error("Claim IDs must be unique within a source.");
    ids.add(claim.id);
    if (claim.kind === "original-addition" && claim.canon !== "original") throw new Error("Original additions must retain the original canon layer.");
    if (claim.kind === "source-claim" && claim.canon !== metadata.canon) throw new Error("Source claims must retain their source canon layer.");
    if ((claim.canon === "unverified" || claim.locator === null) && claim.uncertainty === null) throw new Error("Weak evidence or an unavailable locator requires an uncertainty note.");
  }
}

function validateConflict(metadata: Record<string, unknown>): void {
  const refs = metadata.claims as ClaimReference[];
  if (new Set(refs.map(ref => JSON.stringify([ref.source, ref.claim]))).size !== refs.length) throw new Error("Conflict claim references must be distinct.");
  const selected = metadata.selected as ClaimReference | null;
  if (selected && !refs.some(ref => ref.source === selected.source && ref.claim === selected.claim)) throw new Error("Selected claim must remain in the conflict evidence.");
  if (metadata.status === "unresolved" && (selected !== null || metadata.handling !== null)) throw new Error("Unresolved conflicts cannot select a claim or project rule.");
  if (metadata.status !== "unresolved" && (!metadata.handling || !(metadata.evidence as string[]).length)) throw new Error("A project handling rule requires supporting context, ADR or stronger source evidence.");
  if (metadata.status === "resolved" && selected === null) throw new Error("Resolved conflicts require the evidence-backed selected claim.");
}

/** Resolves citations from supplied records, never by a path or URL inside an untrusted record. */
export function checkConflict(conflict: RecordContent, sources: RecordContent[]): unknown {
  if (conflict.contract !== "canon-reconciliation/v2") throw new Error("Historical reconciliation needs human review; no automatic claim extraction is supported.");
  const byId = new Map<string, RecordContent>();
  for (const source of sources) {
    if (source.contract !== "canon-source-record/v2") throw new Error("Conflict checks require current structured source claims; historical records remain unchanged.");
    const id = source.metadata.id as string;
    if (byId.has(id)) throw new Error("Source IDs must be unique across supplied records.");
    byId.set(id, source);
  }
  const claims = (conflict.metadata.claims as ClaimReference[]).map(ref => {
    const source = byId.get(ref.source);
    const claim = (source?.metadata.claims as Claim[] | undefined)?.find(claim => claim.id === ref.claim);
    if (!source || !claim) throw new Error("Conflict citation does not resolve to a supplied source and claim.");
    // Extensions remain stored, but cannot supply citation identity or attribution.
    return {
      source: ref.source, claim: ref.claim,
      title: source.metadata.title, publisher: source.metadata.publisher, url: source.metadata.url,
      file: source.metadata.file, accessed: source.metadata.accessed,
      id: claim.id, text: claim.text, canon: claim.canon, kind: claim.kind,
      locator: claim.locator, uncertainty: claim.uncertainty, era: claim.era, used_by: claim.used_by,
    };
  });
  return { status: conflict.metadata.status, selected: conflict.metadata.selected, handling: conflict.metadata.handling, consequence: conflict.metadata.consequence, evidence: conflict.metadata.evidence, claims };
}
