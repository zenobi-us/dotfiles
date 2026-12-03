#!/usr/bin/env -S mise x -- bun --install=fallback
// Setup adds missing anchors only after reopen validates the existing workspace.
import { lstat, mkdir, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import type { Stats } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv@8.17.1";
import { parseDocument } from "yaml@2.8.1";
import { loadContracts } from "../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));
const directories = ["characters", "stories", "timeline", "world/places", "world/factions", "world/technology", "world/history", "world/terms"];
const anchors = ["CONTEXT.md", "docs/agents/narrative-domain.md", "docs/agents/narrative-workflow.md"];

async function main(): Promise<void> {
  const [command, repository, alignment, layoutPath, ...extra] = process.argv.slice(2);
  if (!["setup", "reopen"].includes(command!) || !repository || !alignment || extra.length) {
    throw new Error("Usage: router.ts setup|reopen <repository-root> <resolved-alignment-root> [layout.json]");
  }
  const roots = [await realpath(repository), await realpath(alignment)];
  // Optional layout values are explicit existing locations, never inferred moves.
  const layout = layoutPath ? JSON.parse(await text(layoutPath)) : {};
  if (!layout || typeof layout !== "object" || Array.isArray(layout)) throw new Error("Layout must map default relative paths to relative paths.");
  for (const [key, value] of Object.entries(layout)) {
    if (![...directories, ...anchors, "docs/adr"].includes(key) || typeof value !== "string" || !value || !value.isWellFormed() || value.split(/[\\/]/).some(part => !part || part === "." || part === "..") || value.startsWith("/")) throw new Error("Layout contains an unsupported or unsafe path.");
  }
  const at = (root: string, key: string): string => join(root, layout[key] ?? key);
  const loaded = await loadContracts(skill);
  const validators = new Map(Object.entries(loaded.definitions).map(([id, definition]) => [id, new Ajv({ strict: false }).compile(JSON.parse(definition.content))]));
  const facets: { path: string; contract: string }[] = [];
  const ids = new Set<string>();
  const facetsSeen = new Set<string>();
  const plannedDirectories = [...directories.map(key => at(roots[0]!, key)), at(roots[1]!, "docs/adr")];
  const plannedFiles = anchors.map(key => ({ path: at(roots[1]!, key), template: key.split("/").pop()! }));
  const pointer = join(roots[0]!, "AGENTS.md");
  const instructionFiles = [pointer, join(roots[0]!, "CLAUDE.md")];
  const filePaths = [...plannedFiles.map(file => file.path), ...instructionFiles];
  const directoryPaths = [...roots, ...plannedDirectories];
  // Compare normalized absolute destinations across both roots, including implicit parents.
  for (let index = 0; index < filePaths.length; index++) {
    const file = filePaths[index]!;
    if (filePaths.slice(index + 1).some(other => other === file || other.startsWith(file + sep) || file.startsWith(other + sep))
      || directoryPaths.some(directory => directory === file || directory.startsWith(file + sep))) {
      throw new Error("Workspace layout has conflicting file and directory roles.");
    }
  }
  // Check every destination and existing input before the first mkdir or write.
  for (const path of [...plannedDirectories, ...filePaths]) await checkPath(path);
  for (const directory of plannedDirectories) {
    const state = await info(directory);
    if (state && !state.isDirectory()) throw new Error("A workspace directory is occupied by a file.");
  }
  for (const path of filePaths) {
    const state = await info(path);
    if (state && !state.isFile()) throw new Error("An anchor or instruction pointer is not a regular file.");
  }
  for (const key of directories) {
    // Shared or nested facet directories can expose the same record more than once.
    for (const path of await markdownFiles(at(roots[0]!, key))) {
      if (facetsSeen.has(path)) continue;
      facetsSeen.add(path);
      const content = await text(path);
      const header = /^(?:\uFEFF)?---\r?\n((?:[^\n]*\n)*?)---(?:\r?\n|$)/.exec(content);
      if (!header) {
        if (/^(?:\uFEFF)?---(?:\r?\n|$)/.test(content)) throw new Error("Facet frontmatter is not closed.");
        continue; // Ordinary prose is not a facet contract.
      }
      const document = parseDocument(header[1]!, { uniqueKeys: true });
      if (document.errors.length) throw new Error("Facet frontmatter is malformed or has duplicate keys.");
      const metadata = document.toJS({ maxAliasCount: 0 });
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) continue;
      for (const field of ["schema", "schema_version", "contract", "contractVersion"]) if (Object.hasOwn(metadata, field)) throw new Error("Unsupported reserved identity field; preserve the workspace.");
      const record = { metadata, body: content.slice(header[0].length) };
      let contract: string;
      if (Object.hasOwn(metadata, "schemaVersion")) {
        if (typeof metadata.schemaVersion !== "string" || !loaded.manifest.accepts.includes(metadata.schemaVersion)) throw new Error("Unknown explicit facet contract; preserve the workspace.");
        contract = metadata.schemaVersion;
      } else {
        if (!["id", "type", "kind"].some(field => Object.hasOwn(metadata, field))) continue;
        const matches = [...validators].filter(([, validate]) => validate(record)).map(([id]) => id);
        if (matches.length !== 1) throw new Error("Legacy facet must match exactly one accepted definition.");
        contract = matches[0]!;
      }
      if (!validators.get(contract)!(record)) throw new Error("Facet does not match its authoritative owner definition.");
      if (contract === "narrative-facet/v1" && !metadata.id.startsWith(metadata.type + ".")) throw new Error("Facet ID must use its type as the prefix.");
      if (ids.has(metadata.id)) throw new Error("Facet IDs must be unique within the workspace.");
      ids.add(metadata.id);
      facets.push({ path, contract });
    }
  }
  const created: string[] = [];
  const preserved: string[] = [];
  const missing: string[] = [];
  for (const file of plannedFiles) {
    if (await info(file.path)) preserved.push(file.path);
    else missing.push(file.path);
  }
  const templates = new Map<string, string>();
  if (command === "setup") for (const file of plannedFiles) templates.set(file.template, await text(join(skill, "templates", file.template)));
  if (command === "setup") {
    for (const directory of plannedDirectories) if (!await info(directory)) { await mkdir(directory, { recursive: true }); created.push(directory); }
    for (const file of plannedFiles) if (!await info(file.path)) {
      const content = templates.get(file.template)!;
      await mkdir(dirname(file.path), { recursive: true });
      await writeFile(file.path, content, { flag: "wx" });
      created.push(file.path);
    }
    // Existing instruction files remain authored; report pointer work instead of rewriting them.
    if (!await info(pointer) && !await info(join(roots[0]!, "CLAUDE.md"))) {
      await writeFile(pointer, `## Fictional writing\n\nRead ${at(roots[1]!, "docs/agents/narrative-domain.md")} for facet metadata. Read ${at(roots[1]!, "docs/agents/narrative-workflow.md")} for storage and update rules. Read ${at(roots[1]!, "CONTEXT.md")} before changing shared facts.\n`, { flag: "wx" });
      created.push(pointer);
    }
  }
  console.log(JSON.stringify({ operation: command, repository: roots[0], alignment: roots[1], facets, created, preserved, missing, review: "Review authored anchor content and existing instruction pointers manually. No records were converted." }, null, 2));
}

async function info(path: string): Promise<Stats | undefined> {
  try { return await lstat(path); } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
}
async function checkPath(path: string): Promise<void> {
  const state = await info(path);
  if (state?.isSymbolicLink()) throw new Error("Workspace operations do not follow symlink paths.");
  const parent = dirname(path);
  if (parent !== path) await checkPath(parent);
}
async function markdownFiles(directory: string): Promise<string[]> {
  if (!await info(directory)) return [];
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error("Facet directories must not contain symlinks.");
    if (entry.isDirectory()) files.push(...await markdownFiles(path));
    else if (entry.isFile() && entry.name.endsWith(".md")) files.push(path);
  }
  return files;
}
async function text(path: string): Promise<string> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("Workspace text must decode as lossless UTF-8.");
  return content;
}
if (import.meta.main) main().catch(error => { console.error(error instanceof Error ? error.message : "Workspace operation failed."); process.exitCode = 1; });
