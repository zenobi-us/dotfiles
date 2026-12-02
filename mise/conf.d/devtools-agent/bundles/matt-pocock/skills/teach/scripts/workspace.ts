#!/usr/bin/env -S mise exec -- bun run --install=fallback
// Workspace paths and learner authorization belong here, not in the shared upgrade engine.
import { lstat, mkdir, open, realpath, unlink } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { loadContracts } from "../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import { bulkUpgrade, safeUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import owner, { addIdentity, identifier, kinds, mq, pathMatches, readContract, type Kind } from "./records.ts";

const skill = resolve(import.meta.dir, "..");
const adapter = "file:scripts/records.ts";

try { await main(); } catch (error) {
  console.error(error instanceof Error ? error.message : "Teach operation failed.");
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const [operation, ...args] = process.argv.slice(2);
  if (!operation || operation === "--help") {
    console.log("Teach workspace commands (human-readable output):\ncreate <kind> --workspace DIR --from FILE [--slug SLUG]\nresume --workspace DIR\nappend|revise --workspace DIR --record PATH --request JSON\nupgrade --workspace DIR --artifacts JSON\nKinds: mission, resources, glossary, learning-record. Paths in a selection are workspace-relative.");
    return;
  }
  if (!["create", "resume", "append", "revise", "upgrade"].includes(operation)) throw new Error("Use create, resume, append, revise, or upgrade.");
  let kind: Kind | undefined;
  if (operation === "create") {
    kind = args.shift() as Kind;
    if (!kinds.includes(kind)) throw new Error("Create requires a supported record kind.");
  }
  const flags: Record<string, string> = {};
  const allowed = operation === "create" ? ["workspace", "from", "slug"] : operation === "resume" ? ["workspace"] : ["append", "revise"].includes(operation) ? ["workspace", "record", "request"] : ["workspace", "artifacts"];
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index]?.slice(2);
    if (!args[index]?.startsWith("--") || !allowed.includes(key) || Object.hasOwn(flags, key) || !args[index + 1]) throw new Error("Unknown, duplicate, or incomplete command option.");
    flags[key] = args[index + 1];
  }
  if (!flags.workspace) throw new Error("Select --workspace DIR explicitly.");
  const workspace = await realpath(flags.workspace);
  await loadContracts(skill);
  if (operation === "create") {
    if (!flags.from || !kind) throw new Error("Create requires --from FILE.");
    const input = await readMarkdown(resolve(flags.from));
    const source = await readContract(input);
    if (source !== identifier(kind, 1) && source !== identifier(kind, 2)) throw new Error("Source kind does not match the selected kind.");
    const content = source.endsWith("/v1") ? addIdentity(input, identifier(kind, 2)) : input;
    if (!await owner.validate(identifier(kind, 2), content)) throw new Error("New record failed content validation.");
    const lockPath = join(workspace, ".teach-create.lock");
    const lock = await open(lockPath, "wx", 0o600);
    try {
      let record = `${kind.toUpperCase()}.md`;
      if (kind === "learning-record") {
        if (!flags.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(flags.slug)) throw new Error("Learning records require --slug in lowercase dash-case.");
        await mkdir(join(workspace, "learning-records"), { recursive: true });
        if (await realpath(join(workspace, "learning-records")) !== join(workspace, "learning-records")) throw new Error("The learning-records directory must not be a symlink.");
        const existing = await listRecords(workspace);
        const maximum = Math.max(0, ...existing.filter(path => path.startsWith("learning-records/")).map(path => Number(path.slice("learning-records/".length).split("-")[0])));
        if (!Number.isSafeInteger(maximum + 1)) throw new Error("Learning-record numbering exceeds the safe integer range.");
        record = `learning-records/${String(maximum + 1).padStart(4, "0")}-${flags.slug}.md`;
      } else if (flags.slug) throw new Error("Only learning records accept --slug.");
      const path = await contained(workspace, record, true);
      await mq("raw", "raw", ".", content, ["--no-clobber", "-o", path]);
      console.log(`Created ${record}.`);
    } finally { await lock.close(); await unlink(lockPath); }
    return;
  }
  if (operation === "resume") {
    const records = await listRecords(workspace);
    if (!records.includes("MISSION.md")) throw new Error("No MISSION.md. Ask the learner for a mission before creating it.");
    for (const record of records) {
      const path = await contained(workspace, record);
      const content = await readMarkdown(path);
      const contract = await readContract(content);
      const kind = kinds.find(kind => pathMatches(kind, record));
      if (!kind || !contract.startsWith(`teach-${kind}/`)) throw new Error("Record path and content kind disagree.");
      console.log(`\n--- ${record} (${contract}; read-only) ---\n${content}`);
    }
    return;
  }
  if (["append", "revise"].includes(operation)) {
    if (!flags.record || !flags.request) throw new Error("Mutation requires --record PATH and --request JSON.");
    const path = await contained(workspace, flags.record);
    const request = await Bun.file(resolve(flags.request)).json();
    const result = await safeUpgrade({ skill, owner: adapter, artifact: path, operation, request });
    console.log(`${result.status}: ${flags.record}; changed=${result.changed}.`);
    if (result.status !== "completed") process.exitCode = 1;
    return;
  }
  if (!flags.artifacts) throw new Error("Upgrade requires an explicit --artifacts JSON array.");
  const selected: unknown = await Bun.file(resolve(flags.artifacts)).json();
  if (!Array.isArray(selected) || selected.length === 0 || selected.some(path => typeof path !== "string")) throw new Error("Select a nonempty array of workspace-relative record paths.");
  const paths = await Promise.all(selected.map(path => contained(workspace, path)));
  const result = await bulkUpgrade({ skill, owner: adapter }, paths);
  for (const item of result.results) console.log(`${item.status}: ${relative(workspace, item.artifact)}; changed=${item.changed}.`);
  console.log(`Upgrade ${result.status}.`);
  if (result.status !== "completed") process.exitCode = 1;
}

async function readMarkdown(path: string): Promise<string> {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Read a regular Markdown record, not a symlink.");
  return JSON.parse(await mq("null", "json", `read_file(${JSON.stringify(path)})`, "", [`--allow-read=${path}`]));
}

async function contained(workspace: string, record: string, creating = false): Promise<string> {
  const path = resolve(workspace, record);
  const parent = await realpath(dirname(path));
  if (relative(workspace, path).startsWith("..") || relative(workspace, parent).startsWith("..") || path === workspace) throw new Error("Record must stay inside the selected workspace.");
  const selected = relative(workspace, path);
  const kind = kinds.find(kind => pathMatches(kind, selected));
  // The shared owner receives absolute paths; only this workspace boundary can prove root ownership.
  if (!kind || dirname(selected) !== (kind === "learning-record" ? "learning-records" : ".")) throw new Error("Select a root workspace record or a direct learning-records/NNNN-slug.md record.");
  if (parent !== dirname(path)) throw new Error("Record parent directory must not be a symlink.");
  if (!creating && !(await lstat(path)).isFile()) throw new Error("Record must be a regular file.");
  return path;
}

async function listRecords(workspace: string): Promise<string[]> {
  const files = JSON.parse(await mq("null", "json", `walk_files(${JSON.stringify(workspace)}, "**/*.md")`, "", [`--allow-read=${workspace}`])) as string[];
  const records = files.filter(path => ["MISSION.md", "RESOURCES.md", "GLOSSARY.md"].includes(path) || dirname(path) === "learning-records");
  if (records.some(path => path.startsWith("learning-records/") && !pathMatches("learning-record", path))) throw new Error("Learning record filenames must use sequential numbers and dash-case slugs.");
  return records.sort();
}
