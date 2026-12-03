#!/usr/bin/env -S mise x -- bun --install=fallback
// Story commands share manifest resolution and the existing safe persistence boundary.
import { readFile, writeFile, realpath } from "node:fs/promises";
import { dirname, basename, join } from "node:path";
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
  } else if (command === "create" && paths.length === 2) {
    const content = await text(paths[0]!);
    const record = readRecord(content);
    if (!contracts.manifest.produces.includes(record.contract) || identify(content) !== record.contract) throw new Error("Create requires an explicit current story contract; historical records remain read-only.");
    if (!await owner.mutable(paths[1]!, content)) throw new Error("Create requires a mutable story destination.");
    const destination = join(await realpath(dirname(paths[1]!)), basename(paths[1]!));
    if (!await owner.mutable(destination, content)) throw new Error("Create requires a mutable story destination.");
    await writeFile(destination, content, { flag: "wx" });
    console.log(JSON.stringify({ created: paths[1], contract: record.contract }));
  } else if ((command === "append-note" && paths.length === 2) || (command === "upgrade" && paths.length === 1)) {
    const result = await safeUpgrade({ skill, owner: "file:scripts/owner.ts", artifact: paths[0]!, operation: command, ...(command === "append-note" ? { request: JSON.parse(await text(paths[1]!)) } : {}) });
    console.log(JSON.stringify(result));
    if (result.status !== "completed") process.exitCode = 1;
  } else throw new Error("Usage: router.ts read <record> | create <draft> <new-path> | append-note <record> <request.json> | upgrade <record>");
}
async function text(path: string): Promise<string> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("Story text must decode as lossless UTF-8.");
  return content;
}
if (import.meta.main) main().catch(error => { console.error(error instanceof Error ? error.message : "Story operation failed."); process.exitCode = 1; });
