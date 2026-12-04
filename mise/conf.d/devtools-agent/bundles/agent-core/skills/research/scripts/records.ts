#!/usr/bin/env -S mise x -- bun --install=fallback
// Creates, reads, and synthesizes research units without rewriting source evidence.
import { open, readFile, unlink } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContracts } from "../../skill-contracts/scripts/contracts.ts";
import { safeUpgrade } from "../../skill-contracts/scripts/upgrades.ts";
import owner from "./owner.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));
async function read(path: string): Promise<string> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("Record must be lossless UTF-8");
  return content;
}
try {
  const [command, ...args] = process.argv.slice(2);
  if (!["create", "load", "synthesize"].includes(command)) throw new Error("Usage: records.ts create --input FILE --artifact FILE | load --artifact FILE | synthesize --artifact FILE --request JSON");
  const flags: Record<string, string> = {};
  const allowed = command === "create" ? ["--artifact", "--input"] : command === "load" ? ["--artifact"] : ["--artifact", "--request"];
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    if (!allowed.includes(key) || flags[key] || !args[index + 1] || args[index + 1].startsWith("--")) throw new Error("Invalid, duplicate, or incomplete flag");
    flags[key] = args[index + 1];
  }
  if (allowed.some(key => !flags[key])) throw new Error("Missing required flag");
  const artifact = resolve(flags["--artifact"]);
  if (!/^research-[^-]+-.+-.+\.md$/.test(basename(artifact))) throw new Error("Require research-{hash}-{parent_topic}-{child_topic}.md");
  const contracts = await loadContracts(skill);
  if (command === "synthesize") {
    const result = await safeUpgrade({ skill, owner: "file:scripts/owner.ts", artifact, operation: "synthesize", request: JSON.parse(await read(flags["--request"])) });
    console.log(JSON.stringify(result));
    if (result.status !== "completed") process.exitCode = 1;
  } else {
    const content = await read(command === "create" ? flags["--input"] : artifact);
    const explicit = await owner.identify(content);
    const detected = explicit === null ? await owner.detectLegacy(content) : [explicit];
    if (detected.length !== 1 || !contracts.manifest.accepts.includes(detected[0])) throw new Error("Unsupported or ambiguous research identity");
    await owner.validate(detected[0], content);
    if (command === "load") {
      process.stdout.write(content);
    } else {
      if (!contracts.manifest.produces.includes(detected[0])) throw new Error("Historical input is read-only; creation requires current identity");
      const output = await open(artifact, "wx", 0o600);
      try { await output.writeFile(content); await output.sync(); }
      catch (error) { await output.close(); await unlink(artifact); throw error; }
      await output.close();
      console.log(artifact);
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
