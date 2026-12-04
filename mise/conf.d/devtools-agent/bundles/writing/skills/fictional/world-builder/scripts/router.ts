#!/usr/bin/env -S mise x -- bun --install=fallback
// A package is a set of linked facets, not a second persisted package format.
import { lstat, readFile, writeFile, realpath } from "node:fs/promises";
import { dirname, basename, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContracts } from "../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import { safeUpgrade } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import owner from "./owner.ts";
import { identify, readRecord } from "./records.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));
async function main(): Promise<void> {
  const [command, ...paths] = process.argv.slice(2);
  const contracts = await loadContracts(skill);
  if (command === "read" && paths.length === 1) {
    console.log(JSON.stringify(readRecord(await text(paths[0]!)), null, 2));
  } else if (command === "create" && paths.length >= 2 && paths.length % 2 === 0) {
    const plan: { destination: string; content: string; id: string; contract: string }[] = [];
    const ids = new Set<string>();
    for (let index = 0; index < paths.length; index += 2) {
      const content = await text(paths[index]!);
      const record = readRecord(content);
      if (!contracts.manifest.produces.includes(record.contract) || identify(content) !== record.contract) throw new Error("Create requires an explicit produced contract; historical records remain read-only.");
      const destination = join(await realpath(dirname(paths[index + 1]!)), basename(paths[index + 1]!));
      if (!await owner.mutable(destination, content)) throw new Error("Create requires a mutable world destination.");
      for (const path of [destination, destination + ".contract-upgrade.lock"]) {
        try { await lstat(path); } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") continue; throw error; }
        throw new Error("A destination or its contract lock already exists.");
      }
      if (ids.has(record.id)) throw new Error("Facet package IDs must be unique.");
      ids.add(record.id);
      plan.push({ destination, content, id: record.id, contract: record.contract });
    }
    // Validate all inputs and normalized destinations before creating any facet.
    for (let index = 0; index < plan.length; index++) for (const other of plan.slice(index + 1)) {
      const path = plan[index]!.destination;
      if (path === other.destination || path.startsWith(other.destination + sep) || other.destination.startsWith(path + sep)) throw new Error("Facet package destinations overlap.");
    }
    for (const item of plan) await writeFile(item.destination, item.content, { flag: "wx" });
    console.log(JSON.stringify({ created: plan.map(({ destination, id, contract }) => ({ path: destination, id, contract })) }));
  } else if ((command === "append-note" && paths.length === 2) || (command === "upgrade" && paths.length === 1)) {
    const result = await safeUpgrade({ skill, owner: "file:scripts/owner.ts", artifact: paths[0]!, operation: command, ...(command === "append-note" ? { request: JSON.parse(await text(paths[1]!)) } : {}) });
    console.log(JSON.stringify(result));
    if (result.status !== "completed") process.exitCode = 1;
  } else throw new Error("Usage: router.ts read <facet> | create <draft> <new-path> [<draft> <new-path> ...] | append-note <facet> <request.json> | upgrade <facet>");
}
async function text(path: string): Promise<string> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("World text must decode as lossless UTF-8.");
  return content;
}
if (import.meta.main) main().catch(error => { console.error(error instanceof Error ? error.message : "World operation failed."); process.exitCode = 1; });
