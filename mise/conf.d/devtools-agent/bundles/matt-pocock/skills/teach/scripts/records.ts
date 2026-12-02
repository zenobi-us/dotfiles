// Teach interprets record content; skill-contracts owns upgrade planning and persistence.
import { basename } from "node:path";
import type { UpgradeOwner } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

export const kinds = ["mission", "resources", "glossary", "learning-record"] as const;
export type Kind = typeof kinds[number];
export const identifier = (kind: Kind, version: 1 | 2): string => `teach-${kind}/v${version}`;
const extension = 'import "github.com/harehare/okf.mq" | ';

export const owner: UpgradeOwner = {
  async identify(content) {
    const { frontmatter } = await parse(content);
    if (Object.hasOwn(frontmatter, "schema")) throw new Error("Teach does not support the schema field. Preserve this record for its owner.");
    if (!Object.hasOwn(frontmatter, "schemaVersion")) return null;
    if (typeof frontmatter.schemaVersion !== "string") throw new Error("schemaVersion must be a string.");
    return frontmatter.schemaVersion;
  },
  async detectLegacy(content) {
    if (await owner.identify(content) !== null) return [];
    return (await matchingKinds(content)).map(kind => identifier(kind, 1));
  },
  async validate(contract, content) {
    const explicit = await owner.identify(content);
    const kind = kinds.find(kind => contract === identifier(kind, 1) || contract === identifier(kind, 2));
    if (!kind || (contract.endsWith("/v1") ? explicit !== null : explicit !== contract)) return false;
    return (await matchingKinds(content)).includes(kind);
  },
  async preservation(contract, content) {
    const { schemaVersion: _identity, ...authored } = (await parse(content)).frontmatter;
    // Preserve both bytes and metadata meaning; moving YAML into prose is not lossless.
    return { authored, content: contract.endsWith("/v1") ? content : removeIdentity(content, contract) };
  },
  async mutable(path, content) {
    const { frontmatter } = await parse(content);
    if (frontmatter.immutable === true || /(?:^|\/)(?:events|artifacts|snapshots|evidence)(?:\/|$)/.test(path)) return false;
    const contract = await readContract(content);
    const kind = kinds.find(kind => contract.startsWith(`teach-${kind}/`));
    return kind !== undefined && pathMatches(kind, path);
  },
  destinations(operation) {
    if (!["upgrade", "append", "revise"].includes(operation)) throw new Error("Use upgrade, append, or revise for teach records.");
    return kinds.map(kind => identifier(kind, 2));
  },
  convert(procedure, from, to, content) {
    const kind = kinds.find(kind => from === identifier(kind, 1) && to === identifier(kind, 2));
    if (procedure !== "file:contracts/upgrade.txt" || !kind) throw new Error("Unsupported teach upgrade procedure or endpoints.");
    return { content: addIdentity(content, to), lossless: true, requiresDecision: false };
  },
  mutate(operation, contract, content, request) {
    if (!["append", "revise"].includes(operation) || !request || typeof request !== "object" || Array.isArray(request)) throw new Error("Mutation requires a request object.");
    const fields = request as Record<string, unknown>;
    const allowed = operation === "append" ? ["text", "confirmed"] : ["before", "after", "confirmed"];
    if (Object.keys(fields).some(key => !allowed.includes(key))) throw new Error("Unknown mutation request field.");
    if (fields.confirmed !== undefined && fields.confirmed !== true) throw new Error("confirmed must be true when supplied.");
    if (contract === identifier("mission", 2) && fields.confirmed !== true) throw new Error("Confirm the mission change with the learner before mutation; pass confirmed: true.");
    if (operation === "append") {
      if (typeof fields.text !== "string" || !fields.text.trim()) throw new Error("Append requires nonempty text.");
      return `${content}${content.endsWith("\n") ? "\n" : "\n\n"}${fields.text}`;
    }
    if (contract === identifier("learning-record", 2)) throw new Error("Preserve learning history. Append a supersession note instead.");
    if (typeof fields.before !== "string" || !fields.before || typeof fields.after !== "string") throw new Error("Revise requires nonempty before and string after.");
    const start = content.indexOf(fields.before);
    if (start < 0 || content.indexOf(fields.before, start + 1) >= 0) throw new Error("The before text must match exactly once.");
    // A targeted body revision must not rewrite identity or unknown metadata.
    const newline = content.startsWith("---\r\n") ? "\r\n" : "\n";
    const closing = content.indexOf(`${newline}---${newline}`, 3 + newline.length);
    if (!content.startsWith(`---${newline}`) || closing < 0) throw new Error("Revise requires a standard frontmatter envelope.");
    if (start < closing + newline.length * 2 + 3) throw new Error("Revise cannot change frontmatter.");
    return content.slice(0, start) + fields.after + content.slice(start + fields.before.length);
  },
};
export default owner;

export async function readContract(content: string): Promise<string> {
  const explicit = await owner.identify(content);
  const matches = explicit === null ? await owner.detectLegacy(content) : [explicit];
  if (matches.length !== 1 || !await owner.validate(matches[0], content)) throw new Error("Unsupported, malformed, or ambiguous teach record. No bytes changed.");
  return matches[0];
}

export function pathMatches(kind: Kind, path: string): boolean {
  if (kind === "learning-record") return /(?:^|\/)learning-records\/[0-9]{4,}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(path);
  return basename(path) === `${kind.toUpperCase()}.md`;
}

export function addIdentity(content: string, contract: string): string {
  const newline = content.startsWith("---\r\n") ? "\r\n" : content.startsWith("---\n") ? "\n" : content.includes("\r\n") ? "\r\n" : "\n";
  if (content.startsWith(`---${newline}`)) return content.slice(0, 3 + newline.length) + `schemaVersion: ${contract}${newline}` + content.slice(3 + newline.length);
  return `---${newline}schemaVersion: ${contract}${newline}---${newline}` + content;
}

function removeIdentity(content: string, contract: string): string {
  const newline = content.startsWith("---\r\n") ? "\r\n" : "\n";
  const line = `schemaVersion: ${contract}${newline}`;
  const prefix = `---${newline}${line}`;
  if (!content.startsWith(prefix)) throw new Error("Conversion requires the canonical identity envelope.");
  const rest = content.slice(prefix.length);
  return rest.startsWith(`---${newline}`) ? rest.slice(3 + newline.length) : `---${newline}${rest}`;
}

async function parse(content: string): Promise<{ frontmatter: Record<string, unknown>; nodes: Node[] }> {
  await mq("raw", "json", "okf::okf_parse(.)", content);
  const nodes = JSON.parse(await mq("markdown", "json", ".", content)) as Node[];
  const yaml = nodes.find(node => node.type === "Yaml");
  const frontmatter = yaml?.value?.trim() ? JSON.parse(await mq("yaml", "json", ".", yaml.value)) : {};
  if (!frontmatter || typeof frontmatter !== "object" || Array.isArray(frontmatter)) throw new Error("Record frontmatter must be a mapping.");
  return { frontmatter, nodes };
}

async function matchingKinds(content: string): Promise<Kind[]> {
  const { nodes } = await parse(content);
  const headings = nodes.filter(node => node.type === "Heading");
  const titles = headings.filter(node => node.depth === 1).map(nodeText);
  if (titles.length !== 1 || !titles[0].trim()) return [];
  const title = titles[0];
  const sections = headings.filter(node => node.depth === 2).map(nodeText);
  const matches: Kind[] = [];
  if (title.startsWith("Mission: ") && ["Why", "Success looks like", "Constraints", "Out of scope"].every(section => sections.filter(value => value === section).length === 1)) matches.push("mission");
  if (title.endsWith(" Resources") && ["Knowledge", "Wisdom (Communities)"].every(section => sections.filter(value => value === section).length === 1)) matches.push("resources");
  if (title.endsWith(" Glossary") && sections.length > 0) matches.push("glossary");
  // Learning titles have no reserved words; only a complete specialized shape excludes this generic shape.
  if (matches.length === 0 && nodes.some(node => node.type === "Text" && nodeText(node).trim())) matches.push("learning-record");
  return matches;
}

type Node = { type: string; depth?: number; value?: string; values?: Node[] };
function nodeText(node: Node): string { return node.value ?? node.values?.map(nodeText).join("") ?? ""; }

export async function mq(input: string, output: string, query: string, content: string, options: string[] = []): Promise<string> {
  const process = Bun.spawn(["mise", "exec", "--", "mq", "--no-lockfile", "--allow-http-import", "-I", input, "-F", output, ...options, extension + query], { stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  process.stdin.write(content);
  process.stdin.end();
  const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
  if (code !== 0) throw new Error(`mq rejected teach content: ${stderr}`);
  return stdout;
}
