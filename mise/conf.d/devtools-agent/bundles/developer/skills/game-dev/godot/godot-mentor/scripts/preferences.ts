#!/usr/bin/env -S mise x -- bun --install=fallback
// One command serves mentor writes, brainstorming refusals, and project preference reads.
import { mkdir, open, readFile, lstat, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { safeUpgrade } from "../../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { loadContracts } from "../../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import { canonicalProject, storageKey, current, checked, parse, patch } from "./state.ts";

async function main(): Promise<void> {
  const [operation, rawProject, argument, ...extra] = process.argv.slice(2);
  if (!rawProject || extra.length || !["path", "read", "merge"].includes(operation)) throw new Error("Usage: preferences.ts path PROJECT | read PROJECT [FIELD] | merge PROJECT PATCH_JSON");
  const project = canonicalProject(rawProject);
  const skill = resolve(import.meta.dir, "..");
  await loadContracts(skill);
  const directory = join(homedir(), ".godot-prompter/state");
  const file = join(directory, `${storageKey(project)}.json`);
  if (operation === "path") { if (argument) throw new Error("path takes only PROJECT."); console.log(file); return; }
  if (operation === "merge") {
    if (!argument) throw new Error("merge requires PATCH_JSON after user authorization.");
    const changes = patch(parse(argument));
    const content = JSON.stringify({ schemaVersion: current, project, ...changes }, null, 2) + "\n";
    checked(content, project);
    // Resolve existing ancestors before mkdir, so rejected storage creates no project state.
    const physicalProject = await realpath(project).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return project;
    });
    // A nested Godot project still belongs to the whole game repository.
    const git = Bun.spawnSync(["git", "-C", physicalProject, "rev-parse", "--show-toplevel"], { stdout: "pipe", stderr: "pipe" });
    const repository = git.exitCode === 0 ? await realpath(git.stdout.toString().trim()) : physicalProject;
    const destination = await physicalTarget(directory);
    assertOutsideProject(physicalProject, destination);
    assertOutsideProject(repository, destination);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const createdDestination = await realpath(directory);
    assertOutsideProject(physicalProject, createdDestination);
    assertOutsideProject(repository, createdDestination);
    try {
      const output = await open(file, "wx", 0o600);
      try { await output.writeFile(content); await output.sync(); } finally { await output.close(); }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const result = await safeUpgrade({ skill, owner: "file:scripts/owner.ts", artifact: file, operation: "merge", request: { project, patch: changes } });
      if (result.status !== "completed") throw new Error("Preference write persisted but cleanup failed.");
    }
  } else if (argument && !["mode", "level", "language", "section_offer"].includes(argument)) throw new Error("read FIELD must name a preference field.");
  let content: string;
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error("Preferences must be a regular, non-symlink, singly linked file.");
    content = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT" && operation === "read") { console.log(argument ? "" : "null"); return; }
    throw error;
  }
  const value = checked(content, project);
  console.log(operation === "read" && argument ? value[argument] ?? "" : JSON.stringify(value));
}

async function physicalTarget(directory: string): Promise<string> {
  try { return await realpath(directory); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const parent = resolve(directory, "..");
    if (parent === directory) throw error;
    return join(await physicalTarget(parent), basename(directory));
  }
}

function assertOutsideProject(project: string, directory: string): void {
  const child = relative(project, directory);
  if (!child.startsWith(`..${sep}`) && child !== "..") throw new Error("Preference storage must be outside the game project and its repository.");
}

if (import.meta.main) main().catch(error => { console.error(error instanceof Error ? error.message : "Preference operation failed."); process.exitCode = 1; });
