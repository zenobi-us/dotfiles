#!/usr/bin/env -S mise x -- bun --install=fallback
// The owner CLI checks canon records; the shared contract layer owns manifest resolution and safe writes.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadContracts } from "../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import { safeUpgrade } from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { checkConflict, readRecord } from "./records.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));

async function main(): Promise<void> {
  const [command, ...paths] = process.argv.slice(2);
  const contracts = await loadContracts(skill);
  if (command === "read" && paths.length === 1) {
    console.log(JSON.stringify(readRecord(await text(paths[0]!)), null, 2));
  } else if (command === "check-conflict" && paths.length >= 3) {
    const [conflict, ...sources] = await Promise.all(paths.map(async path => readRecord(await text(path))));
    console.log(JSON.stringify(checkConflict(conflict!, sources), null, 2));
  } else if (command === "create" && paths.length === 2) {
    const content = await text(paths[0]!);
    const record = readRecord(content);
    if (!contracts.manifest.produces.includes(record.contract)) throw new Error("Creation requires a current produced contract, not a historical template.");
    await writeFile(paths[1]!, content, { flag: "wx" });
    console.log(JSON.stringify({ created: paths[1], contract: record.contract }));
  } else if (command === "append-note" && paths.length === 2) {
    const result = await safeUpgrade({ skill, owner: "file:scripts/owner.ts", artifact: paths[0]!, operation: "append-note", request: JSON.parse(await text(paths[1]!)) });
    console.log(JSON.stringify(result));
    if (result.status !== "completed") process.exitCode = 1;
  } else {
    throw new Error("Usage: router.ts read <record> | create <draft> <new-path> | check-conflict <reconciliation> <source> <source> [...] | append-note <record> <request.json>");
  }
}

async function text(path: string): Promise<string> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("Record must contain losslessly decoded UTF-8 text.");
  return content;
}


if (import.meta.main) {
  try { await main(); }
  catch (error) {
    console.error(error instanceof Error ? error.message : "Canon operation failed.");
    process.exitCode = 1;
  }
}
