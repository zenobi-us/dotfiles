// The shared writer upgrades one mutable idea while preserving every historical proposal.
import path from "node:path";
import { realpath } from "node:fs/promises";
import { isMap, isScalar, parseDocument } from "yaml@^2.8.1";
import type { UpgradeOwner } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { validateRecord } from "./record-schema.ts";
import { validCoverage } from "./coverage-schema.ts";

function inspect(content: string) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Idea requires frontmatter");
  const document = parseDocument(match[1]);
  if (document.errors.length) throw new Error("Invalid idea YAML");
  const fields = document.toJS({ maxAliasCount: 0 });
  if (validateRecord(fields, "idea").length || !validCoverage(fields.conversion)) throw new Error("Invalid idea or embedded coverage");
  return { match, document, fields };
}
function replaceVersion(content: string, version: string): string {
  const { match, document } = inspect(content);
  const node = document.getIn(["conversion", "schemaVersion"], true);
  if (!isScalar(node) || !node.range) throw new Error("Coverage version must be a scalar");
  const offset = match[0].indexOf(match[1]!);
  return `${content.slice(0, offset + node.range[0])}${version}${content.slice(offset + node.range[1])}`;
}
const owner: UpgradeOwner = {
  identify(content) { return inspect(content).fields.conversion.schemaVersion; },
  detectLegacy() { return []; },
  validate(contract, content) {
    try { return inspect(content).fields.conversion.schemaVersion === contract; } catch { return false; }
  },
  preservation(_contract, content) { return replaceVersion(content, "coverage-version"); },
  async mutable(filename, content) {
    const canonical = await realpath(filename);
    if ([filename, canonical].some(value => value.split(path.sep).some(segment => ["events", "reviews", "artifacts", ".git"].includes(segment)))) return false;
    const { fields } = inspect(content);
    return fields.immutable !== true && path.basename(path.dirname(filename)) === "ideas" && path.basename(filename) === `${fields.id}.md`;
  },
  destinations(operation) {
    if (operation !== "coverage" && operation !== "upgrade") throw new Error("Unsupported coverage upgrade operation");
    return ["tracker-coverage/v3"];
  },
  convert(procedure, from, to, content) {
    if (procedure !== "file:references/contracts/coverage-upgrade.md" ||
      !((from === "tracker-coverage/v1" && to === "tracker-coverage/v2") || (from === "tracker-coverage/v2" && to === "tracker-coverage/v3"))) throw new Error("Unsupported coverage upgrade path");
    return { content: replaceVersion(content, to), lossless: true, requiresDecision: false };
  },
  mutate(operation, contract, content, request) {
    if (operation !== "coverage" || contract !== "tracker-coverage/v3" || !validCoverage(request) || request.schemaVersion !== contract) throw new Error("Supply owner-validated current coverage");
    const { document, match } = inspect(content);
    if (!isMap(document.contents)) throw new Error("Idea frontmatter must be a map");
    document.set("conversion", request);
    document.set("status", "open");
    return `---\n${document.toString()}---\n${content.slice(match[0].length)}`;
  },
};
export default owner;
