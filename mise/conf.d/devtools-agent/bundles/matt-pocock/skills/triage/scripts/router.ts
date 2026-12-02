#!/usr/bin/env -S mise exec -- bun run --install=fallback
// Runs triage content operations. Tracker publication remains with the ticket skill.
import { readFile, open } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContracts } from "../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import { safeUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { readRecord, createRecord } from "./records.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));

async function main(args: string[]): Promise<void> {
  if (!args.length || args[0] === "--help") {
    console.log("Usage: router.ts read|handoff <record.md>\n       router.ts create <agent-brief|needs-info|out-of-scope> <draft.md> <new-record.md>\n       router.ts append-request <.out-of-scope/concept.md> <request.json>\nRead and handoff return unchanged Markdown. Create never overwrites. Append requires an authorised maintainer decision; it never changes tracker state.");
    return;
  }
  await loadContracts(skill);
  const [command, artifact, input, output] = args;
  if ((command === "read" || command === "handoff") && args.length === 2) {
    const record = await readRecord(await readFile(resolve(artifact), "utf8"));
    if (command === "handoff" && !record.contract.startsWith("triage-agent-brief") && !record.contract.startsWith("triage-needs-info")) throw new Error("Handoff requires an agent brief or needs-info notes.");
    process.stdout.write(record.content);
    console.error(`Validated ${record.contract}; no tracker state was changed.`);
    return;
  }
  if (command === "create" && args.length === 4) {
    const content = await createRecord(artifact, await readFile(resolve(input), "utf8"));
    const file = await open(resolve(output), "wx", 0o600);
    try { await file.writeFile(content); await file.sync(); } finally { await file.close(); }
    console.log("Created validated triage record; no tracker state was changed.");
    return;
  }
  if (command === "append-request" && args.length === 3) {
    const result = await safeUpgrade({ skill, owner: "file:scripts/records.ts", artifact: resolve(artifact), operation: command, request: JSON.parse(await readFile(resolve(input), "utf8")) });
    if (result.status !== "completed") throw new Error(`Request persisted: ${result.changed}; shared writer cleanup failed.`);
    console.log(`Validated request append; changed=${result.changed}; no tracker state was changed.`);
    return;
  }
  throw new Error("Unsupported triage command or arguments. Run --help.");
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Triage operation failed.");
  process.exitCode = 1;
});
