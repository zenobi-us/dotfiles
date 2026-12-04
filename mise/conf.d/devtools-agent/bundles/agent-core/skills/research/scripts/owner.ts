// Research metadata is machine-readable; authored Markdown and evidence remain intact.
// Shared contract operations own locking and validated replacement during synthesis.
import { parseDocument, isMap, isSeq, isScalar } from "yaml@2.8.1";
import { fromMarkdown } from "mdast-util-from-markdown@2.0.2";
import { basename } from "node:path";
import type { UpgradeOwner } from "../../skill-contracts/scripts/upgrades.ts";

const current = "structured-research-record/v2";
const historical = "structured-research-record/v1";
const names = ["Thinking", "Research", "Verification", "Insights", "Summary"];
const levels = ["HIGH", "MEDIUM", "LOW"];

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Expected nonempty text");
  return value;
}
function header(content: string) {
  const match = /^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/.exec(content);
  if (content.startsWith("---") && !match) throw new Error("Malformed frontmatter");
  const source = match?.[2] ?? "";
  const doc = parseDocument(source, { uniqueKeys: true, keepSourceTokens: true });
  if (doc.errors.length) throw new Error(doc.errors.map(error => error.message).join("; "));
  if (doc.contents && !isMap(doc.contents)) throw new Error("Frontmatter must be a mapping");
  // Aliases can hide reserved identities or make a scalar edit change several values.
  if (source.includes("&") || source.includes("*")) {
    const visit = (node: unknown): void => {
      if (node && typeof node === "object" && "source" in node && !isScalar(node)) throw new Error("Aliases are unsupported");
      if (isMap(node)) for (const pair of node.items) { visit(pair.key); visit(pair.value); }
      if (isSeq(node)) for (const item of node.items) visit(item);
    };
    visit(doc.contents);
  }
  const data = doc.contents ? object(doc.toJS({ maxAliasCount: 0 })) : {};
  if (Object.hasOwn(data, "schema")) throw new Error("Reserved schema field is unsupported; use schemaVersion");
  if (Object.hasOwn(data, "immutable") && typeof data.immutable !== "boolean") throw new Error("immutable must be boolean");
  return { doc, data, start: match?.[1].length ?? 0, end: match?.[0].length ?? 0 };
}

function identity(content: string): string | null {
  const { data } = header(content);
  return Object.hasOwn(data, "schemaVersion") ? text(data.schemaVersion) : null;
}
function sections(content: string) {
  const { end } = header(content);
  const body = content.slice(end);
  const headings: { name: string; start: number; body: number; end: number }[] = [];
  for (const node of fromMarkdown(body).children) {
    if (node.type === "heading" && node.depth === 2) {
      const start = end + node.position!.start.offset!;
      if (headings.length) headings[headings.length - 1].end = start;
      const name = node.children.map(child => child.type === "text" ? child.value : "").join("");
      headings.push({ name, start, body: end + node.position!.end.offset!, end: content.length });
    }
  }
  for (const name of names) {
    const matches = headings.filter(heading => heading.name === name);
    if (matches.length !== 1 || !content.slice(matches[0].body, matches[0].end).trim()) throw new Error(`Require one nonempty ${name} section`);
  }
  return headings;
}
function evidence(content: string) {
  const { data } = header(content);
  const research = object(data.research);
  if (!Array.isArray(research.sources) || !research.sources.length || !Array.isArray(research.claims) || !research.claims.length) throw new Error("Require sources and claims");
  const sources = new Set<string>();
  for (const item of research.sources) {
    const source = object(item);
    const id = text(source.id);
    if (sources.has(id)) throw new Error("Duplicate source id");
    sources.add(id);
    const url = new URL(text(source.url));
    if (!["https:", "http:"].includes(url.protocol)) throw new Error("Source URL must use HTTP(S)");
    const date = text(source.accessDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error("Invalid access date");
    text(source.sourceType); text(source.publisher);
  }
  const claims = new Set<string>();
  for (const item of research.claims) {
    const claim = object(item);
    const id = text(claim.id);
    if (claims.has(id)) throw new Error("Duplicate claim id");
    claims.add(id);
    text(claim.statement); text(claim.explanation); text(claim.contradictions);
    if (!levels.includes(text(claim.confidence))) throw new Error("Unknown confidence level");
    if (!Array.isArray(claim.sources) || !claim.sources.length || new Set(claim.sources).size !== claim.sources.length || claim.sources.some(id => !sources.has(text(id)))) throw new Error("Claim sources must reference unique known source ids");
  }
  return research;
}
function validate(contract: string, content: string): boolean {
  const explicit = identity(content);
  if (explicit !== null && explicit !== contract) throw new Error("Conflicting or unsupported identity");
  sections(content);
  if (contract === current) {
    if (explicit !== current) throw new Error("Current records require explicit identity");
    evidence(content);
  } else if (contract !== historical || Object.hasOwn(header(content).data, "research")) throw new Error("Not a supported historical record");
  return true;
}

function request(value: unknown) {
  const data = object(value);
  if (data.schemaVersion !== "research-synthesis-request/v1" || Object.hasOwn(data, "schema")) throw new Error("Unsupported synthesis request identity");
  if (Object.keys(data).some(key => !["schemaVersion", "insights", "summary", "reason", "confidence"].includes(key))) throw new Error("Unknown synthesis request field");
  text(data.insights); text(data.summary); text(data.reason);
  if (!Array.isArray(data.confidence)) throw new Error("Require confidence changes array");
  const ids = new Set<string>();
  for (const item of data.confidence) {
    const change = object(item);
    if (Object.keys(change).some(key => !["claim", "level"].includes(key))) throw new Error("Unknown confidence change field");
    const id = text(change.claim);
    if (ids.has(id) || !levels.includes(text(change.level))) throw new Error("Invalid or duplicate confidence change");
    ids.add(id);
  }
  // A section injection could replace the record boundary rather than append prose.
  for (const value of [data.insights, data.summary, data.reason]) if (fromMarkdown(text(value)).children.some(node => node.type === "heading" && node.depth <= 2)) throw new Error("Synthesis prose must stay within its section");
  return data;
}

const owner: UpgradeOwner = {
  identify: identity,
  detectLegacy(content) {
    try { validate(historical, content); return [historical]; } catch { return []; }
  },
  validate,
  preservation: (_contract, content) => content,
  mutable: (path, content) => /^research-[^-]+-.+-.+\.md$/.test(basename(path)) && header(content).data.immutable !== true && !path.split("/").some(part => ["events", "receipts", "history"].includes(part)),
  destinations(operation) {
    if (operation !== "synthesize") throw new Error("Only authorised synthesis is supported; no historical conversion");
    return [current];
  },
  convert() { throw new Error("No lossless historical upgrade is declared"); },
  mutate(operation, contract, content, value) {
    if (operation !== "synthesize" || contract !== current) throw new Error("Unsupported mutation");
    const input = request(value);
    const research = evidence(content);
    const parsed = header(content);
    const changes: { start: number; end: number; value: string }[] = [];
    const history: { claim: string; from: unknown; to: unknown }[] = [];
    for (const item of input.confidence as unknown[]) {
      const change = object(item);
      const index = (research.claims as unknown[]).findIndex(item => object(item).id === change.claim);
      if (index < 0) throw new Error("Unknown claim in synthesis request");
      const node = parsed.doc.getIn(["research", "claims", index, "confidence"], true);
      if (!isScalar(node) || !node.range) throw new Error("Confidence must be an explicit scalar");
      changes.push({ start: parsed.start + node.range[0], end: parsed.start + node.range[1], value: JSON.stringify(change.level) });
      history.push({ claim: String(change.claim), from: node.value, to: change.level });
    }
    for (const [name, addition] of [["Insights", input.insights], ["Summary", input.summary], ["Verification", `Synthesis reason: ${input.reason}\n\nDeclared confidence changes: ${JSON.stringify(history)}`]]) {
      const section = sections(content).find(section => section.name === name)!;
      changes.push({ start: section.end, end: section.end, value: `\n${addition}\n\n` });
    }
    for (const change of changes.sort((a, b) => b.start - a.start)) content = content.slice(0, change.start) + change.value + content.slice(change.end);
    validate(current, content);
    return content;
  },
};
export default owner;
