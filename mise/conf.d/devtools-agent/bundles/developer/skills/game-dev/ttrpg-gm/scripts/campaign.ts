#!/usr/bin/env -S mise x -- bun --install=fallback
// Explicit GM reads stay private. Default reads contain only the player's public recap.
import { readFile, open, mkdir } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type * as Contracts from "../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";
import type * as Upgrades from "../../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import owner, { current, legacy, readCampaign, playerView } from "./campaign-owner.ts";

const skill = resolve(import.meta.dir, "..");
try { await main(process.argv.slice(2)); }
catch { console.error("Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed."); process.exitCode = 1; }

async function main(args: string[]): Promise<void> {
  const [command, name, input] = args;
  if (command === "--help" && args.length === 1) {
    console.log("campaign.ts create <name> <draft.md> | read <name> [--gm] | update <name> <request.json> | upgrade <name>\nPackaged installs require SKILL_CONTRACTS_ROOT: the absolute installed skill-contracts directory.\nUses TTRPG_CAMPAIGNS, then XDG_DATA_HOME/ttrpg-campaigns, then HOME/.local/share/ttrpg-campaigns. GM output is private. Updates require prior player/GM authorization.\nUpdate targets: PC, FACTION, COMPANION, NPC_NPC, LOCATION, QUEST, INVENTORY, CONSEQUENCE, DELAYED, INTERNAL_STATE, SITUATION, Character, Location, Session, Universe, Lines, Veils, adult_mode, Next Session Hooks.\nRequests contain exactly section, expected and text strings. Next Session Hooks replaces its exact body up to the next visible level-two heading or EOF; retain its existing opaque comments verbatim and in order.");
    return;
  }
  if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(name) || args.length > 3) throw new Error("Use a simple campaign name.");
  // Resolve the authoritative installed owner, not a bundled or hand-maintained copy.
  const runtime = process.env.SKILL_CONTRACTS_ROOT ?? resolve(import.meta.dir, "../../../../../agent-core/skills/skill-contracts");
  let contracts: typeof Contracts;
  let upgrades: typeof Upgrades;
  try {
    if (!isAbsolute(runtime)) throw new Error("Runtime path must be absolute.");
    [contracts, upgrades] = await Promise.all([
      import(pathToFileURL(resolve(runtime, "scripts/contracts.ts")).href),
      import(pathToFileURL(resolve(runtime, "scripts/upgrades.ts")).href),
    ]);
    if (typeof contracts.loadContracts !== "function" || typeof upgrades.safeUpgrade !== "function") throw new Error("Incompatible runtime.");
  } catch {
    console.error("Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.");
    throw new Error("Missing shared runtime.");
  }
  await contracts.loadContracts(skill);
  const root = process.env.TTRPG_CAMPAIGNS || resolve(process.env.XDG_DATA_HOME || resolve(process.env.HOME!, ".local/share"), "ttrpg-campaigns");
  const artifact = resolve(root, `${name}.md`);
  if (command === "create" && input) {
    let content = await readUtf8(resolve(input));
    const from = readCampaign(content);
    if (from === legacy) content = owner.convert("file:contracts/upgrade-v1-v2.json", legacy, current, content).content;
    readCampaign(content);
    await mkdir(root, { recursive: true, mode: 0o700 });
    const file = await open(artifact, "wx", 0o600);
    try { await file.writeFile(content); await file.sync(); } finally { await file.close(); }
    console.log("Campaign created.");
  } else if (command === "read" && (!input || input === "--gm")) {
    const content = await readUtf8(artifact);
    readCampaign(content);
    process.stdout.write(input === "--gm" ? content : playerView(content));
  } else if ((command === "update" && input) || (command === "upgrade" && !input)) {
    const request = input ? JSON.parse(await readUtf8(resolve(input))) : undefined;
    const result = await upgrades.safeUpgrade({ skill, owner: "file:scripts/campaign-owner.ts", artifact, operation: command, request });
    if (result.status !== "completed") { process.exitCode = 1; console.error("Campaign was saved, but lock cleanup failed."); }
    else console.log(result.changed ? "Campaign saved." : "Campaign unchanged.");
  } else throw new Error("Invalid campaign command.");
}

async function readUtf8(path: string): Promise<string> {
  const bytes = await readFile(path);
  const content = bytes.toString("utf8");
  if (!Buffer.from(content).equals(bytes)) throw new Error("Campaign requires lossless UTF-8.");
  return content;
}
