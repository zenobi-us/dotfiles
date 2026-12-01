#!/usr/bin/env -S mise x -- bun --install=fallback
// Owning operations require an explicitly resolved alignment root, not the process cwd.
import { lstat, open, readFile, realpath } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { loadContracts } from "../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import { safeUpgrade, bulkUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { inspect, stamp } from "./owner.ts";

const skill = resolve(import.meta.dir, "..");

export async function main(argv: string[]): Promise<void> {
  if (argv.includes("--help")) {
    console.log("records.ts read|check|create|append|correct|status|upgrade --root <resolved-alignment-root> --artifact <path> [--request <json>]\nrecords.ts bulk-upgrade --root <resolved-alignment-root> --artifacts <paths.json>\ncreate request: {content:string}; append: {text:string}; correct: {term:string,from:string,to:string}; status: {status:string}. No operation commits or publishes.");
    return;
  }
  const operation = argv.shift();
  const options: Record<string, string> = {};
  while (argv.length) {
    const key = argv.shift()!;
    const value = argv.shift();
    if (!["--root", "--artifact", "--artifacts", "--request"].includes(key) || !value || key in options) throw new Error("Unknown, duplicate or missing command argument.");
    options[key] = value;
  }
  if (!options["--root"] || !operation || !["read", "check", "create", "append", "correct", "status", "upgrade", "bulk-upgrade"].includes(operation)) throw new Error("Use --help for the owning command syntax.");
  const root = await realpath(options["--root"]);
  await loadContracts(skill);
  if (operation === "bulk-upgrade") {
    if (!options["--artifacts"] || options["--artifact"] || options["--request"]) throw new Error("Bulk conversion requires only --root and --artifacts.");
    const paths: unknown = JSON.parse(await readFile(options["--artifacts"], "utf8"));
    if (!Array.isArray(paths) || !paths.length || paths.some(p => typeof p !== "string")) throw new Error("Bulk selection must be a nonempty path array.");
    const selected = [];
    for (const path of paths) selected.push(await target(root, path));
    const result = await bulkUpgrade({ skill, owner: "file:scripts/owner.ts" }, selected);
    console.log(JSON.stringify(result));
    if (result.status !== "completed") process.exitCode = 1;
    return;
  }
  if (!options["--artifact"] || options["--artifacts"]) throw new Error("Select exactly one artifact.");
  const path = await target(root, options["--artifact"]);
  const request = options["--request"] ? JSON.parse(await readFile(options["--request"], "utf8")) : undefined;
  if (["append", "correct", "status", "create"].includes(operation) !== (request !== undefined)) throw new Error("Only create, append, correct and status require a request.");
  if (operation === "create") {
    if (!request || Object.keys(request).length !== 1 || typeof request.content !== "string") throw new Error("Creation requires only a content string.");
    const record = await inspect(request.content);
    assertKind(root, path, record.family);
    const content = record.historical ? stamp(request.content, record.family) : request.content;
    await inspect(content);
    const file = await open(path, "wx", 0o644);
    try { await file.writeFile(content); await file.sync(); } finally { await file.close(); }
    console.log(JSON.stringify({ artifact: path, contract: `${record.family}/v2`, changed: true }));
    return;
  }
  const bytes = await readFile(path);
  const stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink() || !Buffer.from(bytes.toString("utf8")).equals(bytes)) throw new Error("Record must be a regular UTF-8 file.");
  const content = bytes.toString("utf8");
  const record = await inspect(content);
  assertKind(root, path, record.family);
  if (operation === "read") { process.stdout.write(content); return; }
  if (operation === "check") { console.log(JSON.stringify({ artifact: path, ...record })); return; }
  console.log(JSON.stringify(await safeUpgrade({ skill, owner: "file:scripts/owner.ts", artifact: path, operation, request })));
}

async function target(root: string, input: string): Promise<string> {
  const path = resolve(root, input);
  const parent = await realpath(dirname(path));
  if (relative(root, parent).split("/").includes("..") || parent !== dirname(path)) throw new Error("Record path escapes the alignment root or uses an ancestor alias.");
  const name = relative(root, path);
  if (!/^(CONTEXT(?:-MAP)?\.md|domains\/[^/]+\/CONTEXT\.md|docs\/adr\/(index|[0-9]{4,}-[a-z0-9-]+)\.md)$/.test(name)) throw new Error("Select a live glossary, context map, numbered ADR or ADR index.");
  return path;
}
function assertKind(root: string, path: string, family: string): void {
  const name = relative(root, path);
  const expected = name.endsWith("CONTEXT.md") ? "domain-glossary" : name === "CONTEXT-MAP.md" || name === "docs/adr/index.md" ? "domain-navigation" : "architecture-decision";
  if (family !== expected) throw new Error("Record structure does not match its canonical path.");
}
if (import.meta.main) main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
