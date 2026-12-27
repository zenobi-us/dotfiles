#!/usr/bin/env -S mise x -- bun --install=fallback
import path from "node:path";
import { readFile } from "node:fs/promises";
import { skillRoot, routeKinds } from "./contracts";
import { bulkUpgrade, safeUpgrade } from "../../../skill-contracts/scripts/upgrades";
import { buildSharedContextReport, initializeContextForCwd } from "./api";
import { Crust } from "@crustjs/core@^0.0.19";
import { helpPlugin } from "@crustjs/plugins@^0.1.2";
import {
  buildContextIndex,
  listSharedContextFiles,
  listSharedContexts,
  migrateAlignmentContext,
  migrateContextRoute,
  migrateLegacyStorage,
  recoverStoredContextIdentity,
  renderSharedContext,
  resolveContextPath,
  resolveContextRecord,
  resolveSharedContext,
  type ContextPathOptions,
  type Exec,
  type RecordKind,
  type SharedAgentContext,
  type Store,
} from "./lib";

const exec: Exec = async (command, args) => {
  const result = Bun.spawnSync([command, ...args], { stdout: "pipe", stderr: "pipe" });
  return { stdout: Buffer.from(result.stdout).toString("utf8"), code: result.exitCode };
};

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

async function runInject(): Promise<void> {
  let cwd = process.cwd();
  try {
    const raw = await readStdin();
    if (raw.trim()) {
      const payload = JSON.parse(raw) as { cwd?: string };
      if (payload.cwd) cwd = payload.cwd;
    }
  } catch {
    // No/invalid stdin JSON: fall back to the hook process's own cwd.
  }

  const context = await resolveSharedContext(exec, cwd);
  if (!context) {
    process.stdout.write("null\n");
    return;
  }

  const escapeXml = (value: string) => value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
  const additions: string[] = [];
  if (context.instructions?.trim() && context.source) {
    additions.push(`<project_instructions path="${escapeXml(context.source)}">\n${escapeXml(context.instructions.trim())}\n</project_instructions>`);
  }

  const appendFiles = [
    path.join(context.sharedRoot, "APPEND_SYSTEM.md"),
    path.join(context.repositoryRoot, "APPEND_SYSTEM.md"),
  ];
  for (const file of [...new Set(appendFiles)]) {
    try {
      const contents = (await Bun.file(file).text()).trim();
      if (contents) additions.push(contents);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  if (additions.length === 0) {
    process.stdout.write("null\n");
    return;
  }
  process.stdout.write(`${JSON.stringify([renderSharedContext(context), ...additions].join("\n\n"))}\n`);
}

async function runFiles(): Promise<void> {
  const result = await listSharedContextFiles(exec, process.cwd());
  process.stdout.write(result.stdout);
  process.exitCode = result.code;
}

async function runList(): Promise<void> {
  const contexts = await listSharedContexts();
  console.log(contexts.length > 0
    ? contexts.map((item) => `${item.slug}${item.storage ? ` [${item.storage}]` : ""}\n  ${item.root}`).join("\n")
    : "No shared engineering contexts found");
}

async function runRecoverIdentity(ctx: { args: { slug: string }; flags: { checkout?: string; remote?: string } }): Promise<void> {
  try {
    const project = (await listSharedContexts()).find(project => project.slug === ctx.args.slug);
    if (!project) throw new Error("No existing shared context matches that slug. Run shared-context list.");
    const context = await recoverStoredContextIdentity(exec, project, ctx.flags);
    console.log(`Recovered project identity: ${context.canonicalOrigin}. Reopen Projects. Routes and session instructions are unchanged.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

async function requireContext(): Promise<SharedAgentContext | undefined> {
  const context = await resolveSharedContext(exec, process.cwd());
  if (!context) {
    console.error("No git repository with an origin remote found");
    process.exitCode = 1;
    return undefined;
  }
  return context;
}

async function runInit(ctx: { flags: { store?: string; preset?: string } }): Promise<void> {
  try {
    const store = ctx.flags.store;
    if (store !== "repository" && store !== "shared") {
      throw new Error("Choose storage with init --store repository|shared [--preset hosted-shared]");
    }
    const { agents, created, hostedShared } = await initializeContextForCwd(exec, process.cwd(), { store, preset: ctx.flags.preset });
    console.log(`${created ? `Created ${agents}` : `${agents} already exists`}. Context storage: ${store}. Reopen the session to refresh instructions.`);
    if (hostedShared) console.log("Preset: Hosted tickets with shared engineering records");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

async function runMigrate(ctx: {
  args: { kind?: string };
  flags: { to?: string; legacyOnly?: boolean };
}): Promise<void> {
  const context = await requireContext();
  if (!context) return;
  try {
    if (ctx.flags.legacyOnly) {
      await migrateLegacyStorage(context);
      console.log(`Wrote ${path.join(context.candidateSharedRoot!, ".context-routes.toml")} and removed the legacy .storage marker`);
      return;
    }
    if (!ctx.args.kind && !ctx.flags.to) {
      const result = await migrateAlignmentContext(context);
      console.log(`Copied ${result.copied.length} alignment path(s) to ${result.store} storage:\n${result.copied.join("\n")}`);
      console.log(result.store === "shared" ? "Publication: push-if-remote" : "Publication: repository Git");
      return;
    }
    const validKinds = ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"];
    const kind = ctx.args.kind === "ticket" ? "tickets" : ctx.args.kind;
    if (!kind || !validKinds.includes(kind)) throw new Error(`Migration requires one of: ${validKinds.join(", ")}`);
    if (ctx.flags.to !== "shared" && ctx.flags.to !== "repository") throw new Error("Migration requires --to shared or --to repository");
    const result = await migrateContextRoute(context, kind as RecordKind, ctx.flags.to as Store);
    console.log(`Copied ${result.copied.length} ${result.kind} path(s) to ${result.store} storage:\n${result.copied.join("\n")}`);
    console.log(result.store === "shared" ? "Publication: push-if-remote" : "Publication: repository Git");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

type RecordFlags = {
  id?: string;
  idea?: string;
  workflow?: string;
  run?: string;
  ticket?: string;
  source?: string;
  library?: boolean;
};
type RecordOptions = Parameters<typeof resolveContextRecord>[1];

function recordOptions(kind: string, flags: RecordFlags, operation: string): RecordOptions {
  switch (kind) {
    case "tracker":
    case "tickets":
    case "initiatives":
    case "ideas":
    case "sources":
      return { kind };
    case "alignment":
    case "worktree-config":
      return { kind };
    case "ticket":
      if (!flags.id) throw new Error(`${operation} ticket requires --id`);
      return { kind: "ticket", id: flags.id };
    case "idea":
      if (!flags.id) throw new Error(`${operation} idea requires --id`);
      return { kind: "idea", id: flags.id };
    case "explorations":
      if (!flags.idea) throw new Error(`${operation} explorations requires --idea`);
      return { kind: "explorations", idea: flags.idea };
    case "exploration":
      if (!flags.idea || !flags.id) throw new Error(`${operation} exploration requires --idea and --id`);
      return { kind: "exploration", idea: flags.idea, id: flags.id };
    case "initiative":
    case "workflow":
    case "adr":
      if (!flags.id) throw new Error(`${operation} ${kind} requires --id`);
      return { kind, id: flags.id };
    case "evidence":
      if (!flags.workflow || !flags.run) throw new Error(`${operation} evidence requires --workflow and --run`);
      return { kind: "evidence", workflow: flags.workflow, run: flags.run };
    case "source":
      if (!flags.source) throw new Error(`${operation} source requires --source`);
      return { kind: "source", source: flags.source, ticket: flags.ticket, library: flags.library };
    default:
      throw new Error(`Unknown record kind "${kind}"`);
  }
}

async function runResolve(ctx: {
  args: { kind: string };
  flags: { id?: string; idea?: string; workflow?: string; run?: string; ticket?: string; source?: string; library?: boolean; json?: boolean };
}): Promise<void> {
  const context = await requireContext();
  if (!context) return;
  try {
    const record = await resolveContextRecord(context, recordOptions(ctx.args.kind, ctx.flags, "resolve"));
    if (ctx.flags.json) console.log(JSON.stringify(record, null, 2));
    else console.log(record.path ?? record.ref);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

type PathFlags = { id?: string; idea?: string; ticket?: string; source?: string; library?: boolean };

async function runPath(ctx: { args: { kind: string }; flags: PathFlags }): Promise<void> {
  const context = await requireContext();
  if (!context) return;

  try {
    let options: ContextPathOptions;
    switch (ctx.args.kind) {
      case "tracker":
      case "tickets":
      case "initiatives":
      case "sources":
        options = { kind: ctx.args.kind };
        break;
      case "ticket":
      case "initiative":
      case "workflow":
      case "adr":
        if (!ctx.flags.id) throw new Error(`${ctx.args.kind} paths require --id`);
        options = { kind: ctx.args.kind, id: ctx.flags.id };
        break;
      case "source":
        if (!ctx.flags.source) throw new Error("source paths require --source");
        options = {
          kind: "source",
          source: ctx.flags.source,
          ticket: ctx.flags.ticket,
          library: ctx.flags.library,
        };
        break;
      default:
        throw new Error(`Unknown path kind "${ctx.args.kind}"`);
    }
    console.log(await resolveContextPath(context, options));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

async function runIndex(ctx: {
  args: { directory: string };
  flags: {
    force?: boolean;
    kind?: string;
    id?: string;
    workflow?: string;
    run?: string;
    ticket?: string;
    source?: string;
    library?: boolean;
  };
}): Promise<void> {
  const context = await requireContext();
  if (!context) return;

  try {
    let root = context.alignmentRoot;
    if (ctx.flags.kind) {
      const record = await resolveContextRecord(
        context,
        recordOptions(ctx.flags.kind, ctx.flags, "index --kind"),
      );
      if (!record.root) throw new Error(`No file store is available for ${ctx.flags.kind}`);
      root = record.root;
    }
    const result = await buildContextIndex(path.resolve(ctx.args.directory), { force: ctx.flags.force, root });
    const count = `${result.entries.length} entr${result.entries.length === 1 ? "y" : "ies"}`;
    console.log(`${result.path}\n${count}${result.preserved ? " (managed block updated, surrounding text kept)" : ""}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

async function runRoot(): Promise<void> {
  const context = await requireContext();
  if (context) console.log(context.root);
}

function runDoctor(): void {
  const checks = [
    ["bun", Bun.version],
    ["mise", Bun.which("mise") ? "available" : "missing"],
    ["git", Bun.which("git") ? "available" : "missing"],
    ["fd", Bun.which("fd") ? "available" : "missing"],
  ];
  console.log(checks.map(([name, status]) => `${name}: ${status}`).join("\n"));
  if (checks.some(([name, status]) => name !== "bun" && status === "missing")) process.exitCode = 1;
}

async function runReport(ctx: { args: { command: string[] } }): Promise<void> {
  const rest = ctx.args.command[0] === "report" ? ctx.args.command.slice(1) : ctx.args.command;
  if (rest.length > 0) {
    console.error(`Unknown subcommand: ${rest.join(" ")}`);
    process.exitCode = 1;
    return;
  }

  const report = await buildSharedContextReport(exec, process.cwd());
  if (!report) {
    console.error("No git repository with an origin remote found");
    process.exitCode = 1;
    return;
  }
  console.log(report);
}

async function runUpgrade(ctx: { flags: { artifacts: string } }): Promise<void> {
  const paths: unknown = JSON.parse(await readFile(ctx.flags.artifacts, "utf8"));
  if (!Array.isArray(paths) || paths.some(item => typeof item !== "string")) throw new Error("--artifacts must contain a JSON array of paths");
  const result = await bulkUpgrade({ skill: skillRoot, owner: "file:scripts/shared-context/contracts.ts" }, paths);
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "completed") process.exitCode = 1;
}

async function runConfigureRoute(ctx: { flags: { kind: string; store: string } }): Promise<void> {
  if (!routeKinds.includes(ctx.flags.kind as typeof routeKinds[number]) || !["shared", "repository"].includes(ctx.flags.store)) throw new Error("Choose a known route kind and repository or shared store");
  const context = await requireContext();
  if (!context) return;
  if (!context.routeSource?.endsWith(".context-routes.toml")) throw new Error("Explicit routing configuration is required; use init to establish it");
  const result = await safeUpgrade({ skill: skillRoot, owner: "file:scripts/shared-context/contracts.ts", artifact: context.routeSource, operation: "set-route", request: { kind: ctx.flags.kind, store: ctx.flags.store } });
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "completed") process.exitCode = 1;
}

const cli = new Crust("shared-context")
  .meta({ description: "Origin-keyed shared engineering context" })
  .use(helpPlugin())
  .command("upgrade", cmd => cmd
    .meta({ description: "Explicitly upgrade selected route/layout content; does not move storage" })
    .flags({ artifacts: { type: "string", required: true } })
    .run(runUpgrade))
  .command("configure-route", cmd => cmd
    .meta({ description: "Update a routing policy without copying stored files" })
    .flags({ kind: { type: "string", required: true }, store: { type: "string", required: true } })
    .run(runConfigureRoute))
  .command("inject", (cmd) => cmd
    .meta({ description: "Emit hook JSON injecting shared context for the current session" })
    .run(runInject))
  .command("files", (cmd) => cmd
    .meta({ description: "List files under the resolved context root" })
    .run(runFiles))
  .command("list", (cmd) => cmd
    .meta({ description: "List every known shared context" })
    .run(runList))
  .command("recover-identity", (cmd) => cmd
    .meta({ description: "Recover an existing store's identity from an authoritative Git origin without initialization or migration" })
    .flags({ checkout: { type: "string" }, remote: { type: "string" } })
    .args([{ name: "slug", type: "string", required: true }] as const)
    .run(runRecoverIdentity))
  .command("init", (cmd) => cmd
    .meta({ description: "Initialize context in repository or shared storage; existing routes require explicit migration to change stores" })
    .flags({ store: { type: "string" }, preset: { type: "string" } })
    .run(runInit))
  .command("resolve", (cmd) => cmd
    .meta({ description: "Resolve a record or collection (tracker, tickets, initiatives, sources) through its configured store" })
    .flags({
      id: { type: "string" },
      idea: { type: "string" },
      workflow: { type: "string" },
      run: { type: "string" },
      ticket: { type: "string" },
      source: { type: "string" },
      library: { type: "boolean" },
      json: { type: "boolean" },
    })
    .args([{ name: "kind", type: "string", required: true }] as const)
    .run(runResolve))
  .command("path", (cmd) => cmd
    .meta({ description: "Print a typed path under the resolved context root" })
    .flags({
      id: { type: "string" },
      idea: { type: "string" },
      ticket: { type: "string" },
      source: { type: "string" },
      library: { type: "boolean" },
    })
    .args([{ name: "kind", type: "string", required: true }] as const)
    .run(runPath))
  .command("index", (cmd) => cmd
    .meta({ description: "Rebuild index.md within a resolved record store" })
    .flags({
      force: { type: "boolean" },
      kind: { type: "string" },
      id: { type: "string" },
      idea: { type: "string" },
      workflow: { type: "string" },
      run: { type: "string" },
      ticket: { type: "string" },
      source: { type: "string" },
      library: { type: "boolean" },
    })
    .args([{ name: "directory", type: "string", required: true }] as const)
    .run(runIndex))
  .command("migrate", (cmd) => cmd
    .meta({ description: "Migrate one record kind between repository and shared storage" })
    .flags({
      to: { type: "string" },
      legacyOnly: { type: "boolean" },
    })
    .args([{ name: "kind", type: "string" }] as const)
    .run(runMigrate))
  .command("doctor", (cmd) => cmd
    .meta({ description: "Check Bun and external command prerequisites" })
    .run(runDoctor))
  .command("root", (cmd) => cmd
    .meta({ description: "Print the resolved context root" })
    .run(runRoot))
  .args([{ name: "command", type: "string", variadic: true }] as const)
  .run(runReport);

await cli.execute();
