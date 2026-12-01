// Domain Markdown stays byte-preserved. mq owns Markdown parsing; YAML edits use source ranges.
import { parseDocument, visit, isScalar, isMap, isAlias } from "yaml@2.8.1";
import type { UpgradeOwner } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

export const families = ["domain-glossary", "domain-navigation", "architecture-decision"] as const;
type Family = typeof families[number];
type Node = { type: string; depth?: number; value?: string; values?: Node[]; position?: { start: { line: number; column: number }; end: { line: number; column: number } } };

export async function inspect(content: string): Promise<{ family: Family; contract: string; historical: boolean }> {
  const explicit = identify(content);
  // identify rejects unknown identities; prose classification applies only to legacy input.
  const family = explicit === null ? await classify(content) : families.find(f => explicit === `${f}/v2`)!;
  const contract = explicit ?? `${family}/v1`;
  await check(family, content);
  return { family, contract, historical: explicit === null };
}

export function stamp(content: string, family: Family): string {
  const { prefix } = metadata(content);
  const line = `schemaVersion: ${family}/v2\n`;
  return prefix ? content.slice(0, 4) + line + content.slice(4) : `---\n${line}---\n\n${content}`;
}

function metadata(content: string) {
  if (content.includes("\r") || content.includes("\0")) throw new Error("Use LF UTF-8 Markdown without NUL bytes.");
  if (!content.startsWith("---\n")) return { prefix: "", body: content, doc: parseDocument("{}") };
  const end = content.indexOf("\n---\n", 4);
  if (end < 0) throw new Error("Unclosed YAML frontmatter.");
  const yaml = content.slice(4, end + 1);
  const doc = parseDocument(yaml, { uniqueKeys: true, intAsBigInt: true, keepSourceTokens: true });
  if (doc.errors.length || !isMap(doc.contents)) throw new Error("Frontmatter must be a YAML mapping without duplicate keys.");
  visit(doc, (_key, node) => {
    if (isAlias(node) || node && typeof node === "object" && ("tag" in node && node.tag || "anchor" in node && node.anchor)) throw new Error("YAML aliases, anchors and explicit tags are unsupported.");
    if (isScalar(node) && (node.source === "-0" || typeof node.value === "number" && (!Number.isFinite(node.value) || Object.is(node.value, -0)))) throw new Error("Unsafe YAML number.");
  });
  return { prefix: content.slice(0, end + 5), body: content.slice(end + 5), doc };
}

function identify(content: string): string | null {
  const { doc } = metadata(content);
  if (doc.has("schema")) throw new Error("The schema field is unsupported for domain records.");
  if (!doc.has("schemaVersion")) return null;
  const id = doc.get("schemaVersion");
  if (typeof id !== "string" || !families.some(f => id === `${f}/v2`)) throw new Error("Unsupported explicit domain record identifier.");
  return id;
}

async function nodes(content: string): Promise<Node[]> {
  const child = Bun.spawn(["mise", "exec", "--", "mq", "--allow-http-import", "--no-lockfile", "-I", "markdown", "-F", "json", 'import "github.com/harehare/okf.mq" | .'], { stdin: new Blob([metadata(content).body]), stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code !== 0) throw new Error(`Markdown parser failed: ${err}`);
  return JSON.parse(out);
}
function text(node: Node): string { return node.value ?? (node.values ?? []).map(text).join(""); }
async function classify(content: string): Promise<Family> {
  const ast = await nodes(content);
  const headings = ast.filter(n => n.type === "Heading");
  if (headings.some(n => n.depth === 2 && text(n) === "Language")) return "domain-glossary";
  if (headings.some(n => n.depth === 1 && /^(Context[ -]map|Architecture decisions|ADR index)$/i.test(text(n)))) return "domain-navigation";
  return "architecture-decision";
}
async function check(family: Family, content: string): Promise<void> {
  const ast = await nodes(content);
  const titles = ast.filter(n => n.type === "Heading" && n.depth === 1);
  if (titles.length !== 1 || !text(titles[0]).trim()) throw new Error("Record requires exactly one nonempty level-one title.");
  if (family === "domain-glossary") {
    const language = ast.filter(n => n.type === "Heading" && n.depth === 2 && text(n) === "Language");
    if (language.length !== 1) throw new Error("Glossary requires one Language section.");
    const terms = glossaryEntries(ast, metadata(content).body).map(text);
    if (!terms.length || terms.some(t => !t.trim()) || new Set(terms).size !== terms.length) throw new Error("Glossary requires unique, nonempty canonical terms.");
  }
  if (family === "domain-navigation" && !JSON.stringify(ast).includes('"type":"Link"')) throw new Error("Navigation requires at least one Markdown link.");
  if (family === "architecture-decision") {
    const status = metadata(content).doc.get("status");
    if (status !== undefined && (typeof status !== "string" || !/^(proposed|accepted|deprecated|superseded by ADR-[0-9]{4,})$/.test(status))) throw new Error("Unsupported ADR status.");
    if (!ast.some(n => n.type === "Text" && n.position && n.position.start.line > titles[0].position!.end.line && text(n).trim())) throw new Error("ADR requires authored decision prose after its title.");
  }
}

function glossaryEntries(ast: Node[], body: string): Node[] {
  const language = ast.findIndex(n => n.type === "Heading" && n.depth === 2 && text(n) === "Language");
  const lines = body.split("\n");
  const entries: Node[] = [];
  for (const node of ast.slice(language + 1)) {
    if (node.type === "Heading" && node.depth! <= 2) break;
    const position = node.position;
    if (node.type === "Strong" && position?.start.column === 1 && position.start.line === position.end.line
      && lines[position.start.line - 1].startsWith(`**${text(node)}**:`)) entries.push(node);
  }
  return entries;
}

function sourceOffset(body: string, position: { line: number; column: number }): number {
  const lines = body.split("\n");
  const preceding = lines.slice(0, position.line - 1).join("\n");
  // mq columns are UTF-8 byte offsets; JavaScript slices use UTF-16 offsets.
  return preceding.length + (position.line > 1 ? 1 : 0)
    + Buffer.from(lines[position.line - 1]).subarray(0, position.column - 1).toString("utf8").length;
}

async function correctDefinition(content: string, term: string, from: string, to: string): Promise<string> {
  if (![term, from, to].every(value => value.trim()) || /[\r\n]/.test(from + to)) throw new Error("Correction requires nonempty single-line term, from and to strings.");
  const { prefix, body } = metadata(content);
  const ast = await nodes(content);
  const entries = glossaryEntries(ast, body);
  const entry = entries.find(n => text(n) === term);
  if (!entry) throw new Error("Correction requires an existing canonical term.");
  const startLine = entry.position!.end.line;
  const boundary = ast.find(n => n.position!.start.line > startLine
    && (entries.includes(n) || n.type === "Heading"));
  const endLine = boundary?.position!.start.line ?? Infinity;
  const matches: number[] = [];
  for (const node of ast) {
    if (node.type !== "Text" || !node.position || node.position.end.line <= startLine || node.position.start.line >= endLine) continue;
    const start = Math.max(sourceOffset(body, node.position.start), sourceOffset(body, { line: startLine + 1, column: 1 }));
    const end = sourceOffset(body, node.position.end);
    const source = body.slice(start, end);
    for (let at = source.indexOf(from); at !== -1; at = source.indexOf(from, at + 1)) matches.push(start + at);
  }
  if (matches.length !== 1) throw new Error("Correction must match exactly one prose span in the selected definition; links, comments and labels are not editable.");
  const at = matches[0];
  return prefix + body.slice(0, at) + to + body.slice(at + from.length);
}

async function appendGlossary(content: string, addition: string): Promise<string> {
  const { prefix, body } = metadata(content);
  const ast = await nodes(content);
  const language = ast.findIndex(n => n.type === "Heading" && n.depth === 2 && text(n) === "Language");
  const boundary = ast.slice(language + 1).find(n => n.type === "Heading" && n.depth! <= 2);
  if (!boundary) return content + "\n" + addition;
  const at = sourceOffset(body, boundary.position!.start);
  return prefix + body.slice(0, at) + "\n" + addition + "\n" + body.slice(at);
}

const owner: UpgradeOwner = {
  identify,
  async detectLegacy(content) { const record = await inspect(content); return [record.contract]; },
  async validate(contract, content) { try { return (await inspect(content)).contract === contract; } catch { return false; } },
  preservation(_contract, content) {
    const { prefix, body } = metadata(content);
    // Only the inserted identity line and its newly created empty envelope are excluded.
    const rest = prefix ? prefix.replace(/^schemaVersion: [^\n]+\n/m, "") : "";
    return (rest === "---\n---\n" ? body.replace(/^\n/, "") : rest + body);
  },
  async mutable(path, content) {
    if (/\/(?:workflows|artifacts|events|snapshots|history)\//.test(path) || metadata(content).doc.get("immutable") === true) return false;
    const record = await inspect(content);
    if (record.family === "domain-glossary") return /\/CONTEXT\.md$/.test(path);
    if (record.family === "domain-navigation") return /\/(?:CONTEXT-MAP\.md|docs\/adr\/index\.md)$/.test(path);
    return /\/docs\/adr\/[0-9]{4,}-[a-z0-9-]+\.md$/.test(path);
  },
  destinations(operation) {
    if (!["upgrade", "append", "correct", "status"].includes(operation)) throw new Error("Unsupported domain operation.");
    return families.map(f => `${f}/v2`);
  },
  async convert(procedure, from, to, content) {
    const record = await inspect(content);
    if (procedure !== "file:references/upgrades.md" || from !== `${record.family}/v1` || to !== `${record.family}/v2`) throw new Error("Undeclared domain conversion.");
    return { content: stamp(content, record.family), lossless: true, requiresDecision: false };
  },
  async mutate(operation, contract, content, request) {
    if (!request || typeof request !== "object" || Array.isArray(request)) throw new Error("Mutation requires a request object.");
    const r = request as Record<string, unknown>;
    if (operation === "append" && Object.keys(r).length === 1 && typeof r.text === "string" && r.text.trim()) {
      return contract === "domain-glossary/v2" ? appendGlossary(content, r.text) : content + "\n" + r.text;
    }
    if (operation === "correct" && contract === "domain-glossary/v2" && Object.keys(r).length === 3
      && typeof r.term === "string" && typeof r.from === "string" && typeof r.to === "string") {
      return correctDefinition(content, r.term, r.from, r.to);
    }
    if (operation === "status" && contract === "architecture-decision/v2" && Object.keys(r).length === 1 && typeof r.status === "string" && /^(proposed|accepted|deprecated|superseded by ADR-[0-9]{4,})$/.test(r.status)) {
      const { doc } = metadata(content);
      const node = doc.get("status", true);
      if (!node) return content.slice(0, 4) + `status: ${r.status}\n` + content.slice(4);
      if (!isScalar(node) || !node.range) throw new Error("ADR status must be a scalar.");
      const token = node.srcToken;
      if (token?.type === "block-scalar") {
        // Keep the indicator, its comment, indentation and terminating newlines.
        const start = token.offset + token.props.reduce((length, prop) => length + prop.source.length, 0);
        const leading = token.source.length - token.source.trimStart().length;
        const end = start + token.source.trimEnd().length;
        return content.slice(0, start + leading + 4) + r.status + content.slice(end + 4);
      }
      return content.slice(0, node.range[0] + 4) + r.status + content.slice(node.range[1] + 4);
    }
    throw new Error("Unsupported operation or request fields.");
  },
};
export default owner;
