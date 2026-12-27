import { readConfiguration, skillRoot } from "./contracts";
import { preflightUpgrade, safeUpgrade } from "../../../skill-contracts/scripts/upgrades";
import { parseDocument } from "yaml@^2.8.1";
import { createHash } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import path from "node:path";
import { loadConfig } from "./config";
import { DEFAULT_LAYOUT, LAYOUT_FILE, readLayout, validateRelativePath, validateStorePath } from "./layout";
import type { ContextLayout } from "./layout";

const MAX_AGENTS_BYTES = 100_000;
export const ROUTE_MANIFEST_FILE = ".context-routes.toml";
const LEGACY_STORAGE_FILE = ".storage";
const PROJECT_IDENTITY_FILE = ".context-project.json";
const WORKTREE_CONFIG_FILE = "docs/agents/worktree.toml";
const DEFAULT_CONTEXT_MAP = `# Context map

Use this file for stable entry points. Do not list individual workflow receipts.

## Stable entry points

- \`docs/agents/\`
- \`docs/adr/index.md\`
- \`domains/\`
`;
const SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SOURCE_PATTERN = /^[a-z][a-z0-9-]*$/;

export type Store = "shared" | "repository";
export type RecordKind = "alignment" | "tickets" | "initiatives" | "workflows" | "evidence" | "sources";
export type RecordRoute = {
  adapter: string;
  store?: Store;
  inherits?: "alignment" | "workflows";
};
export type ContextRoutes = Record<RecordKind, RecordRoute>;

export type ResolvedRecord = {
  schemaVersion: "shared-context-resolution/v1";
  kind: RecordKind | "adr" | "tracker" | "ticket" | "initiative" | "workflow" | "source" | "worktree-config" | "idea" | "ideas" | "exploration" | "explorations";
  adapter: string;
  store?: Store;
  root?: string;
  path?: string;
  ref: string;
  publication: "repository" | "push-if-remote" | "external";
};

export type SharedAgentContext = {
  repositoryRoot: string;
  checkoutAvailable?: boolean;
  origin: string;
  canonicalOrigin: string;
  slug: string;
  sharedRoot: string;
  candidateSharedRoot?: string;
  root: string;
  storage: Store;
  mode: "repository" | "shared" | "mixed";
  alignmentRoot: string;
  routes: ContextRoutes;
  routeSource?: string;
  layout?: ContextLayout;
  source?: string;
  instructions?: string;
  error?: string;
};

export type StoredContext = { slug: string; root: string; storage?: Store; origin?: string };

export type Exec = (command: string, args: string[], cwd?: string) => Promise<{ stdout: string; code: number }>;

export type MigrationResult = {
  from: string;
  to: string;
  store: Store;
  kind: RecordKind;
  copied: string[];
};

async function readStoragePreference(sharedRoot: string): Promise<Store | undefined> {
  try {
    const value = (await fs.readFile(path.join(sharedRoot, LEGACY_STORAGE_FILE), "utf8")).trim();
    return value === "shared" || value === "repository" ? value : undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}


export function canonicalizeGitRemote(remote: string): string {
  let value = remote.trim();
  const scp = value.match(/^(?:[^@/]+@)?([^/:]+):(.+)$/);
  if (scp && !value.includes("://")) value = `ssh://${scp[1]}/${scp[2]}`;

  const url = new URL(value);
  const pathname = url.pathname.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  if (!url.hostname || !pathname) throw new Error(`Unsupported git origin: ${remote}`);
  return `${url.hostname.toLowerCase()}/${pathname}`;
}

export function slugifyGitRemote(remote: string): string {
  const canonical = canonicalizeGitRemote(remote);
  const base = canonical.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const hash = createHash("sha256").update(canonical).digest("hex").slice(0, 8);
  return `${base}--${hash}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function existingRepositoryInstructions(repositoryRoot: string): Promise<string | undefined> {
  for (const name of ["CLAUDE.md", "AGENTS.md"]) {
    const candidate = path.join(repositoryRoot, name);
    try {
      if ((await fs.stat(candidate)).isFile()) return candidate;
    } catch {
      // Try the next supported repository instruction file.
    }
  }
}

async function readSharedInstructions(sharedRoot: string): Promise<{ source?: string; instructions?: string; error?: string }> {
  const source = path.join(sharedRoot, "AGENTS.md");
  try {
    const [rootReal, sourceReal, stat] = await Promise.all([
      fs.realpath(sharedRoot),
      fs.realpath(source),
      fs.stat(source),
    ]);
    if (sourceReal !== path.join(rootReal, "AGENTS.md")) return { error: `${source} resolves outside its shared-context root` };
    if (!stat.isFile()) return {};
    if (stat.size > MAX_AGENTS_BYTES) return { error: `${source} exceeds ${MAX_AGENTS_BYTES} bytes` };
    const instructions = await fs.readFile(sourceReal, "utf8");
    return instructions.trim() ? { source: sourceReal, instructions } : {};
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === "ENOENT" ? {} : { error: error instanceof Error ? error.message : String(error) };
  }
}

function defaultRoutes(store: Store, trackerAdapter = "local-markdown"): ContextRoutes {
  return {
    alignment: { adapter: "markdown", store },
    tickets: trackerAdapter === "local-markdown"
      ? { adapter: "local-markdown", store }
      : { adapter: trackerAdapter },
    initiatives: { adapter: "markdown", store },
    workflows: { adapter: "files", store },
    evidence: { adapter: "files", store, inherits: "workflows" },
    sources: { adapter: "files", store, inherits: "alignment" },
  };
}

function parseRouteManifest(source: string): Partial<Record<RecordKind, RecordRoute>> {
  const raw = readConfiguration(source, "routes") as {
    records: Record<RecordKind, { adapter: string; store?: string }>;
  };

  const routes: Partial<Record<RecordKind, RecordRoute>> = {};
  for (const kind of ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"] as const) {
    const configured = raw.records[kind];
    if (!configured || typeof configured.adapter !== "string") {
      throw new Error(`${ROUTE_MANIFEST_FILE} must define records.${kind}.adapter`);
    }
    const route: RecordRoute = { adapter: configured.adapter };
    if (kind === "tickets" && ["local-markdown", "markdown"].includes(route.adapter)) {
      route.adapter = "local-markdown";
      if (configured.store !== "shared" && configured.store !== "repository") {
        throw new Error("records.tickets.store must be shared or repository for local-markdown");
      }
      route.store = configured.store;
    } else if (kind === "tickets") {
      if (configured.store !== undefined) throw new Error(`records.tickets.store is not valid for ${route.adapter}`);
    } else if (kind === "evidence" || kind === "sources") {
      const parent = kind === "evidence" ? "workflows" : "alignment";
      if (configured.store === `inherit:${parent}`) {
        route.inherits = parent;
      } else if (configured.store === "shared" || configured.store === "repository") {
        route.store = configured.store;
      } else {
        throw new Error(`records.${kind}.store must be shared, repository, or inherit:${parent}`);
      }
    } else {
      if (configured.store !== "shared" && configured.store !== "repository") {
        throw new Error(`records.${kind}.store must be shared or repository`);
      }
      route.store = configured.store;
    }
    routes[kind] = route;
  }
  return routes;
}

function routeStore(routes: ContextRoutes, kind: RecordKind): Store | undefined {
  const route = routes[kind];
  if (route.store) return route.store;
  if (route.inherits) return routeStore(routes, route.inherits);
  return undefined;
}

function routeMode(routes: ContextRoutes): "repository" | "shared" | "mixed" {
  const stores = new Set((Object.keys(routes) as RecordKind[]).map((kind) => routeStore(routes, kind)).filter(Boolean));
  return stores.size === 1 ? [...stores][0]! : "mixed";
}

async function loadRoutes(candidateSharedRoot: string, repositoryRoot: string): Promise<{ routes: ContextRoutes; routeSource?: string }> {
  const manifest = path.join(candidateSharedRoot, ROUTE_MANIFEST_FILE);
  try {
    return { routes: parseRouteManifest(await fs.readFile(manifest, "utf8")) as ContextRoutes, routeSource: manifest };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  // An explicit repository policy outranks inferred storage from copied instructions.
  const repositoryManifest = path.join(repositoryRoot, ROUTE_MANIFEST_FILE);
  try {
    return {
      routes: parseRouteManifest(await fs.readFile(repositoryManifest, "utf8")) as ContextRoutes,
      routeSource: repositoryManifest,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const legacy = await readStoragePreference(candidateSharedRoot);
  const shared = legacy === undefined ? await readSharedInstructions(candidateSharedRoot) : undefined;
  const store = legacy ?? (shared?.instructions ? "shared" : "repository");
  let routeSource = legacy ? path.join(candidateSharedRoot, LEGACY_STORAGE_FILE) : shared?.source;
  let trackerAdapter = "local-markdown";
  const trackerPath = path.join(store === "shared" ? candidateSharedRoot : repositoryRoot, "docs", "agents", "issue-tracker.md");
  try {
    const trackerConfig = await fs.readFile(trackerPath, "utf8");
    routeSource ??= trackerPath;
    const backend = trackerConfig.match(/^backend:\s*([A-Za-z0-9-]+)/m)?.[1];
    if (backend && backend !== "local-markdown") trackerAdapter = backend;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (!routeSource) {
    const layoutFile = path.join(repositoryRoot, LAYOUT_FILE);
    if (await exists(layoutFile)) routeSource = layoutFile;
  }
  return { routes: defaultRoutes(store, trackerAdapter), routeSource };
}

export async function resolveSharedContext(
  exec: Exec,
  cwd: string,
  sharedContextBase?: string,
): Promise<SharedAgentContext | undefined> {
  const base = sharedContextBase ?? (await loadConfig()).storagePath;
  const rootResult = await exec("git", ["-C", cwd, "rev-parse", "--show-toplevel"]);
  if (rootResult.code !== 0 || !rootResult.stdout.trim()) return;

  const repositoryRoot = rootResult.stdout.trim();
  const originResult = await exec("git", ["-C", repositoryRoot, "remote", "get-url", "origin"]);
  if (originResult.code !== 0 || !originResult.stdout.trim()) return;

  const origin = originResult.stdout.trim();
  let canonicalOrigin: string;
  let slug: string;
  try {
    canonicalOrigin = canonicalizeGitRemote(origin);
    slug = slugifyGitRemote(origin);
  } catch (error) {
    const routes = defaultRoutes("repository");
    return {
      repositoryRoot, origin, canonicalOrigin: "", slug: "", sharedRoot: repositoryRoot,
      root: repositoryRoot, storage: "repository", mode: "repository", alignmentRoot: repositoryRoot, routes,
      source: await existingRepositoryInstructions(repositoryRoot),
      error: error instanceof Error ? error.message : String(error),
    };
  }

  const candidateSharedRoot = path.join(base, slug);
  return resolveProjectRoutes(repositoryRoot, origin, canonicalOrigin, slug, candidateSharedRoot);
}

export async function resolveStoredContext(project: StoredContext): Promise<SharedAgentContext> {
  await validateStorePath(project.root, PROJECT_IDENTITY_FILE);
  const stored = await readIfPresent(path.join(project.root, PROJECT_IDENTITY_FILE));
  const identity = stored === undefined ? undefined : JSON.parse(stored);
  if (identity && Object.hasOwn(identity, "schemaVersion") && identity.schemaVersion !== "shared-context-project/v1") throw new Error("Unsupported project identity contract");
  const origin: unknown = identity === undefined ? project.origin ?? "" : identity.origin;
  if (typeof origin !== "string") throw new Error("Stored project origin must be a Git remote.");
  if (origin && slugifyGitRemote(origin) !== project.slug) throw new Error("Stored project origin does not match its context directory.");
  if (!origin) {
    const { routes } = await loadRoutes(project.root, path.join(project.root, ".unavailable-checkout"));
    if (routes.tickets.adapter !== "local-markdown") {
      throw new Error("Stored hosted tracker identity is unavailable. Run shared-context recover-identity SLUG --checkout PATH or --remote URL with the authoritative Git origin, then reopen Projects. No remote can be recovered from the directory name alone.");
    }
  }
  const context = await resolveProjectRoutes(
    path.join(project.root, ".unavailable-checkout"), origin, origin ? canonicalizeGitRemote(origin) : "", project.slug, project.root,
  );
  return { ...context, checkoutAvailable: false };
}

/** Recover only identity metadata. Routes and authored records remain unchanged. */
export async function recoverStoredContextIdentity(
  exec: Exec, project: StoredContext, options: { checkout?: string; remote?: string },
): Promise<SharedAgentContext> {
  if (Boolean(options.checkout) === Boolean(options.remote)) {
    throw new Error("Choose exactly one identity source: --checkout PATH or --remote URL.");
  }
  let origin = options.remote;
  if (options.checkout) {
    const checkout = await resolveSharedContext(exec, options.checkout, path.dirname(project.root));
    if (!checkout || checkout.slug !== project.slug || checkout.candidateSharedRoot !== project.root) {
      throw new Error("The checkout origin does not identify the selected stored project.");
    }
    origin = checkout.origin;
  }
  if (!origin || slugifyGitRemote(origin) !== project.slug) {
    throw new Error("The remote does not identify the selected stored project.");
  }
  const canonicalOrigin = canonicalizeGitRemote(origin);
  await validateStorePath(project.root, PROJECT_IDENTITY_FILE);
  if (!(await fs.stat(project.root)).isDirectory()) throw new Error("The selected context store is not a directory.");
  const identityPath = path.join(project.root, PROJECT_IDENTITY_FILE);
  try {
    await fs.writeFile(identityPath, serializeProjectIdentity(canonicalOrigin), { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const existing = await resolveStoredContext(project);
    if (existing.canonicalOrigin !== canonicalOrigin) throw new Error("Stored project identity already exists and differs. It was not changed.");
  }
  return resolveStoredContext(project);
}

function serializeProjectIdentity(canonicalOrigin: string): string {
  return `${JSON.stringify({ schemaVersion: "shared-context-project/v1", origin: `https://${canonicalOrigin}` })}\n`;
}

async function writeProjectIdentity(context: SharedAgentContext): Promise<void> {
  if (!context.candidateSharedRoot) return;
  await validateStorePath(context.candidateSharedRoot, PROJECT_IDENTITY_FILE);
  const file = path.join(context.candidateSharedRoot, PROJECT_IDENTITY_FILE);
  const previous = await readIfPresent(file);
  if (previous === undefined) {
    await fs.writeFile(file, serializeProjectIdentity(context.canonicalOrigin), { flag: "wx" });
    return;
  }
  const identity = JSON.parse(previous);
  if (!identity || typeof identity !== "object" || Array.isArray(identity) || (Object.hasOwn(identity, "schemaVersion") && identity.schemaVersion !== "shared-context-project/v1")) throw new Error("Unsupported project identity contract");
  if (typeof identity.origin !== "string" || canonicalizeGitRemote(identity.origin) !== context.canonicalOrigin) {
    throw new Error("Stored project identity already exists and differs. It was not changed.");
  }
}

async function resolveProjectRoutes(
  repositoryRoot: string, origin: string, canonicalOrigin: string, slug: string, candidateSharedRoot: string,
): Promise<SharedAgentContext> {
  const { routes, routeSource } = await loadRoutes(candidateSharedRoot, repositoryRoot);
  const alignmentRoot = routeStore(routes, "alignment") === "shared" ? candidateSharedRoot : repositoryRoot;
  const layout = await readLayout(alignmentRoot);
  await validateStorePath(alignmentRoot, "docs/agents/issue-tracker.md");
  const trackerConfig = await readIfPresent(path.join(alignmentRoot, "docs", "agents", "issue-tracker.md"));
  if (trackerConfig !== undefined) {
    const fields = parseFrontmatter(trackerConfig);
    if (!fields.backend || fields.backend === "local-markdown") {
      if (fields["issue-root"] !== undefined) layout.tickets = validateRelativePath(fields["issue-root"], "issue-root");
      if (fields["initiative-root"] !== undefined) layout.initiatives = validateRelativePath(fields["initiative-root"], "initiative-root");
    }
  }
  for (const [kind, relative] of [["tickets", layout.tickets], ["initiatives", layout.initiatives], ["sources", layout.sources]] as const) {
    const store = routeStore(routes, kind);
    if (store) await validateStorePath(store === "shared" ? candidateSharedRoot : repositoryRoot, relative);
  }
  const trackerStore = routeStore(routes, "tickets");
  if (trackerStore) await validateStorePath(trackerStore === "shared" ? candidateSharedRoot : repositoryRoot, layout.tracker);
  const shared = await readSharedInstructions(candidateSharedRoot);
  return {
    repositoryRoot,
    checkoutAvailable: true,
    origin,
    canonicalOrigin,
    slug,
    sharedRoot: alignmentRoot,
    candidateSharedRoot,
    root: alignmentRoot,
    storage: routeStore(routes, "alignment")!,
    mode: routeMode(routes),
    alignmentRoot,
    routes,
    routeSource,
    layout,
    source: routeStore(routes, "alignment") === "shared" ? shared.source : await existingRepositoryInstructions(repositoryRoot),
    instructions: routeStore(routes, "alignment") === "shared" ? shared.instructions : undefined,
    error: shared.error,
  };
}

export async function initializeRepositoryContext(context: SharedAgentContext): Promise<{ agents: string; created: boolean }> {
  const agents = await existingRepositoryInstructions(context.repositoryRoot) ?? path.join(context.repositoryRoot, "AGENTS.md");
  let created = true;
  try {
    await fs.writeFile(agents, "# Agent context\n\nSee `docs/agents/` for engineering workflow configuration.\n", { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    created = false;
  }
  try {
    await fs.writeFile(path.join(context.repositoryRoot, "CONTEXT-MAP.md"), DEFAULT_CONTEXT_MAP, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  await writeRouteManifest(context.repositoryRoot, context.routes, true);
  return { agents, created };
}

export async function initializeSharedContext(context: SharedAgentContext): Promise<{ agents: string; created: boolean }> {
  if (!context.candidateSharedRoot) throw new Error("Cannot initialize shared context without a canonical git origin");
  const carry: Array<{ source: string; target: string }> = [];
  for (const relative of [LAYOUT_FILE, "docs/agents/issue-tracker.md", WORKTREE_CONFIG_FILE]) {
    await validateStorePath(context.alignmentRoot, relative);
    await validateStorePath(context.candidateSharedRoot, relative);
    const source = path.join(context.alignmentRoot, relative);
    const target = path.join(context.candidateSharedRoot, relative);
    if (source === target || !await exists(source)) continue;
    if (await exists(target)) {
      const [sourceContent, targetContent] = await Promise.all([fs.readFile(source), fs.readFile(target)]);
      if (!sourceContent.equals(targetContent)) throw new Error(`Initialization target differs:\n${target}`);
    } else carry.push({ source, target });
  }
  await fs.mkdir(context.candidateSharedRoot, { recursive: true });
  await writeProjectIdentity(context);
  const agents = path.join(context.candidateSharedRoot, "AGENTS.md");
  let created = true;
  try {
    await fs.writeFile(agents, "# Shared agent context\n\nSee `docs/agents/` for engineering workflow configuration.\n", { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    created = false;
  }
  try {
    await fs.writeFile(path.join(context.candidateSharedRoot, "CONTEXT-MAP.md"), DEFAULT_CONTEXT_MAP, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  for (const { source, target } of carry) {
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(source, target, constants.COPYFILE_EXCL);
  }
  if (!await exists(path.join(context.candidateSharedRoot, ROUTE_MANIFEST_FILE))) {
    const routes = context.storage === "shared" && context.routeSource
      ? context.routes
      : defaultRoutes("shared", context.routes.tickets.adapter);
    await writeRouteManifest(context.candidateSharedRoot, routes);
  }
  return { agents, created };
}

async function writeRouteManifest(sharedRoot: string, routes: ContextRoutes, preserveExisting = false): Promise<void> {
  const destination = path.join(sharedRoot, ROUTE_MANIFEST_FILE);
  if (await exists(destination)) {
    if (preserveExisting) return;
    throw new Error("Existing authored routing policy requires an explicit configuration operation");
  }
  const lines = ['schemaVersion = "shared-context-routes/v3"', ""];
  for (const kind of ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"] as const) {
    const route = routes[kind];
    lines.push(`[records.${kind}]`, `adapter = "${route.adapter}"`);
    if (kind === "tickets" && route.adapter !== "local-markdown") {
      // External trackers have no file store.
    } else {
      const store = route.inherits ? `inherit:${route.inherits}` : route.store ?? "repository";
      lines.push(`store = "${store}"`);
    }
    lines.push("");
  }
  try {
    await fs.writeFile(path.join(sharedRoot, ROUTE_MANIFEST_FILE), lines.join("\n"), { flag: preserveExisting ? "wx" : "w" });
  } catch (error) {
    if (!preserveExisting || (error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
}

export async function resolveContextRecord(
  context: SharedAgentContext,
  options:
    | { kind: "alignment" }
    | { kind: "worktree-config" }
    | { kind: "tracker" }
    | { kind: "tickets" }
    | { kind: "initiatives" }
    | { kind: "ideas" }
    | { kind: "idea"; id: string }
    | { kind: "explorations"; idea: string }
    | { kind: "exploration"; idea: string; id: string }
    | { kind: "sources" }
    | { kind: "ticket"; id: string }
    | { kind: "initiative"; id: string }
    | { kind: "workflow"; id: string }
    | { kind: "evidence"; workflow: string; run: string }
    | { kind: "source"; source: string; ticket?: string; library?: boolean }
    | { kind: "adr"; id: string },
): Promise<ResolvedRecord> {
  const kind: RecordKind = options.kind === "tracker" ? "tickets" : options.kind === "adr" || options.kind === "worktree-config" ? "alignment"
    : options.kind === "ticket" ? "tickets"
      : options.kind === "initiative" || options.kind === "idea" || options.kind === "ideas" || options.kind === "exploration" || options.kind === "explorations" ? "initiatives"
        : options.kind === "workflow" ? "workflows"
          : options.kind === "source" ? "sources"
            : options.kind;
  const route = context.routes[kind];
  if (kind === "tickets" && route.adapter !== "local-markdown") {
    throw new Error(`${route.adapter} owns tickets; resolve ticket references through the ticket skill`);
  }
  const store = routeStore(context.routes, kind)!;
  const root = store === "shared" ? context.candidateSharedRoot : context.repositoryRoot;
  if (!root) throw new Error(`No ${store} root is available for ${kind}`);
  let relative: string;
  const layout = context.layout ?? DEFAULT_LAYOUT;
  if (options.kind === "alignment") relative = "";
  else if (options.kind === "worktree-config") relative = WORKTREE_CONFIG_FILE;
  else if (options.kind === "tracker") relative = layout.tracker;
  else if (options.kind === "tickets") relative = layout.tickets;
  else if (options.kind === "initiatives") relative = layout.initiatives;
  else if (options.kind === "ideas") relative = path.join(layout.tracker, "ideas");
  else if (options.kind === "idea") {
    assertSegment(options.id, "id");
    relative = path.join(layout.tracker, "ideas", `${options.id}.md`);
  }
  else if (options.kind === "explorations" || options.kind === "exploration") {
    assertSegment(options.idea, "idea");
    relative = path.join(layout.tracker, "explorations", options.idea);
    if (options.kind === "exploration") {
      assertSegment(options.id, "id");
      relative = path.join(relative, `${options.id}.md`);
    }
  }
  else if (options.kind === "sources") relative = layout.sources;
  else if (options.kind === "ticket") {
    assertSegment(options.id, "id");
    relative = path.join(layout.tickets, `${options.id}.md`);
  } else if (options.kind === "initiative") {
    assertSegment(options.id, "id");
    relative = path.join(layout.initiatives, options.id);
  } else if (options.kind === "workflow") {
    assertSegment(options.id, "id");
    relative = path.join("workflows", options.id);
  } else if (options.kind === "evidence") {
    assertSegment(options.workflow, "workflow");
    assertSegment(options.run, "run");
    relative = path.join("workflows", options.workflow, "artifacts", "evidence", options.run);
  } else if (options.kind === "source") {
    if (!SOURCE_PATTERN.test(options.source)) throw new Error(`Invalid source "${options.source}"`);
    if (Boolean(options.ticket) === Boolean(options.library)) throw new Error("Source paths require exactly one of ticket or library");
    if (options.ticket) {
      assertSegment(options.ticket, "ticket");
      relative = path.join(layout.sources, "tickets", options.ticket, options.source);
    } else relative = path.join(layout.sources, "library", options.source);
  } else {
    assertSegment(options.id, "id");
    const dir = path.join(root, "docs", "adr");
    let names: string[] = [];
    try { names = await fs.readdir(dir); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const matches = names.filter((name) => name === `${options.id}.md` || (name.startsWith(`${options.id}-`) && name.endsWith(".md")));
    if (matches.length > 1) throw new Error(`ADR id "${options.id}" is ambiguous: ${matches.join(", ")}`);
    relative = path.join("docs", "adr", matches[0] ?? `${options.id}.md`);
  }
  if (relative) await validateStorePath(root, relative);
  const ref = relative
    ? store === "shared" ? `shared://${relative.split(path.sep).join("/")}` : relative.split(path.sep).join("/")
    : store === "shared" ? "shared://." : ".";
  return {
    schemaVersion: "shared-context-resolution/v1",
    kind: options.kind,
    adapter: route.adapter,
    store,
    root,
    path: path.join(root, relative),
    ref,
    publication: store === "shared" ? "push-if-remote" : "repository",
  };
}

export function renderContextReport(context: SharedAgentContext): string {
  const storeText = (kind: RecordKind) => routeStore(context.routes, kind);
  const inheritedStore = (kind: "evidence" | "sources") => {
    const route = context.routes[kind];
    return route.inherits ? `${route.inherits} -> ${storeText(kind)}` : storeText(kind);
  };
  return [
    `mode: ${context.mode}`,
    `origin: ${context.origin}`,
    `slug: ${context.slug}`,
    "",
    `alignment: ${storeText("alignment")}`,
    `tickets: ${context.routes.tickets.adapter === "local-markdown" ? storeText("tickets") : context.routes.tickets.adapter}`,
    `initiatives: ${storeText("initiatives")}`,
    `workflows: ${storeText("workflows")}`,
    `evidence: ${inheritedStore("evidence")}`,
    `sources: ${inheritedStore("sources")}`,
    ...((context.layout && (context.layout.tracker !== "tracker" || context.layout.sources !== "sources"
      || context.layout.tickets !== "tracker/tickets" || context.layout.initiatives !== "tracker/initiatives"))
      ? [`tracker path: ${context.layout.tracker}`, `tickets path: ${context.layout.tickets}`,
      `initiatives path: ${context.layout.initiatives}`, `sources path: ${context.layout.sources}`] : []),
  ].join("\n");
}


async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}


async function filesUnder(source: string, target: string): Promise<Array<{ source: string; target: string }>> {
  const stat = await fs.stat(source);
  if (stat.isFile()) return [{ source, target }];

  const files: Array<{ source: string; target: string }> = [];
  for (const entry of await fs.readdir(source, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      files.push(...await filesUnder(path.join(source, entry.name), path.join(target, entry.name)));
    } else if (entry.isFile()) {
      files.push({ source: path.join(source, entry.name), target: path.join(target, entry.name) });
    }
  }
  return files;
}


function routeWithStore(routes: ContextRoutes, kind: RecordKind, store: Store): ContextRoutes {
  const updated: ContextRoutes = {
    ...routes,
    [kind]: { ...routes[kind], store, inherits: undefined },
  };
  for (const child of Object.keys(routes) as RecordKind[]) {
    if (routes[child].inherits !== kind) continue;
    updated[child] = { ...routes[child], store: routeStore(routes, child), inherits: undefined };
  }
  return updated;
}

export async function migrateContextRoute(
  context: SharedAgentContext,
  kind: RecordKind,
  targetStore: Store,
): Promise<MigrationResult> {
  if (!context.candidateSharedRoot) throw new Error("Cannot migrate context without a canonical git origin");
  if (kind === "tickets" && context.routes.tickets.adapter !== "local-markdown") {
    throw new Error(`${context.routes.tickets.adapter} owns tickets; there are no local ticket files to migrate`);
  }
  const sourceStore = routeStore(context.routes, kind);
  if (!sourceStore) throw new Error(`No file store is configured for ${kind}`);
  if (sourceStore === targetStore) throw new Error(`${kind} already uses ${targetStore}`);

  const from = sourceStore === "shared" ? context.candidateSharedRoot : context.repositoryRoot;
  const to = targetStore === "shared" ? context.candidateSharedRoot : context.repositoryRoot;
  const relatives: Record<RecordKind, string[]> = {
    alignment: ["docs/agents", "CONTEXT.md", "CONTEXT-MAP.md", "docs/adr", "domains"],
    tickets: [(context.layout ?? DEFAULT_LAYOUT).tickets],
    initiatives: [(context.layout ?? DEFAULT_LAYOUT).initiatives],
    workflows: ["workflows"],
    evidence: [],
    sources: [(context.layout ?? DEFAULT_LAYOUT).sources],
  };
  const entries: Array<{ relative: string; source: string; target: string }> = [];
  if (kind === "evidence") {
    const workflows = path.join(from, "workflows");
    if (await exists(workflows)) {
      for (const workflow of await fs.readdir(workflows, { withFileTypes: true })) {
        if (!workflow.isDirectory()) continue;
        const relative = path.join("workflows", workflow.name, "artifacts", "evidence");
        const source = path.join(from, relative);
        if (await exists(source)) entries.push({ relative, source, target: path.join(to, relative) });
      }
    }
  } else {
    for (const relative of relatives[kind]) {
      await validateStorePath(from, relative);
      await validateStorePath(to, relative);
      const source = path.join(from, relative);
      if (await exists(source)) entries.push({ relative, source, target: path.join(to, relative) });
    }
  }
  if (kind === "alignment") {
    await validateStorePath(from, WORKTREE_CONFIG_FILE);
    await validateStorePath(to, WORKTREE_CONFIG_FILE);
    const instructions = sourceStore === "shared"
      ? path.join(from, "AGENTS.md")
      : await existingRepositoryInstructions(context.repositoryRoot);
    if (instructions && await exists(instructions)) {
      entries.unshift({
        relative: path.relative(from, instructions) || path.basename(instructions),
        source: instructions,
        target: sourceStore === "shared"
          ? (await existingRepositoryInstructions(context.repositoryRoot)) ?? path.join(to, path.basename(instructions))
          : path.join(to, "AGENTS.md"),
      });
    }
  }
  const files = (await Promise.all(entries.map((entry) => filesUnder(entry.source, entry.target)))).flat()
    .filter((file) => {
      if (kind !== "workflows") return true;
      const segments = path.relative(from, file.source).split(path.sep);
      return !segments.some((segment, index) => segment === "artifacts" && segments[index + 1] === "evidence");
    });
  if (kind === "alignment" && await exists(path.join(from, WORKTREE_CONFIG_FILE))
    && !files.some((file) => file.source === path.join(from, WORKTREE_CONFIG_FILE))) {
    files.push({ source: path.join(from, WORKTREE_CONFIG_FILE), target: path.join(to, WORKTREE_CONFIG_FILE) });
  }
  for (const file of files) {
    await validateStorePath(from, path.relative(from, file.source));
    await validateStorePath(to, path.relative(to, file.target));
  }
  const conflicts: string[] = [];
  const missing: Array<{ source: string; target: string }> = [];
  for (const file of files) {
    if (!await exists(file.target)) {
      missing.push(file);
      continue;
    }
    const [sourceContent, targetContent] = await Promise.all([fs.readFile(file.source), fs.readFile(file.target)]);
    if (!sourceContent.equals(targetContent)) conflicts.push(file.target);
  }
  if (conflicts.length > 0) throw new Error(`Migration target differs:\n${conflicts.join("\n")}`);
  if (context.routeSource?.endsWith(ROUTE_MANIFEST_FILE)) {
    await preflightUpgrade({ skill: skillRoot, owner: "file:scripts/shared-context/contracts.ts", artifact: context.routeSource, operation: "set-route", request: { kind, store: targetStore } });
  }
  // Identity creation must succeed before committing a route, including an empty collection.
  await fs.mkdir(context.candidateSharedRoot, { recursive: true });
  await writeProjectIdentity(context);
  for (const file of missing) {
    await fs.mkdir(path.dirname(file.target), { recursive: true });
    await fs.copyFile(file.source, file.target, constants.COPYFILE_EXCL);
  }

  const updatedRoutes = routeWithStore(context.routes, kind, targetStore);
  if (context.routeSource?.endsWith(ROUTE_MANIFEST_FILE)) {
    const result = await safeUpgrade({ skill: skillRoot, owner: "file:scripts/shared-context/contracts.ts", artifact: context.routeSource, operation: "set-route", request: { kind, store: targetStore } });
    if (result.status !== "completed") throw new Error("Route update committed but cleanup failed");
  } else {
    await writeRouteManifest(context.candidateSharedRoot, updatedRoutes);
  }
  return { from, to, store: targetStore, kind, copied: entries.map((entry) => entry.relative) };
}

export async function migrateAlignmentContext(context: SharedAgentContext): Promise<MigrationResult> {
  const targetStore = context.routes.alignment.store === "shared" ? "repository" : "shared";
  return migrateContextRoute(context, "alignment", targetStore);
}

export async function migrateLegacyStorage(context: SharedAgentContext): Promise<void> {
  if (!context.candidateSharedRoot) throw new Error("Cannot migrate storage without a canonical git origin");
  if (await exists(path.join(context.candidateSharedRoot, ROUTE_MANIFEST_FILE))) {
    throw new Error(`${ROUTE_MANIFEST_FILE} already exists`);
  }
  await writeRouteManifest(context.candidateSharedRoot, context.routes);
  await writeProjectIdentity(context);
  await fs.rm(path.join(context.candidateSharedRoot, LEGACY_STORAGE_FILE), { force: true });
}

export async function listSharedContextFiles(
  exec: Exec,
  cwd: string,
  sharedContextBase?: string,
): Promise<{ stdout: string; code: number }> {
  const context = await resolveSharedContext(exec, cwd, sharedContextBase);
  if (!context) return { stdout: "", code: 0 };

  return exec("fd", [
    "--type", "f",
    "--hidden",
    "--absolute-path",
    "--exclude", ".git",
    "--exclude", ".DS_Store",
    "--exclude", ".env.local",
    ".",
    context.root,
  ]);
}

export async function listSharedContexts(
  sharedContextBase?: string,
): Promise<Array<{ slug: string; root: string; storage?: "shared" | "repository" }>> {
  const base = sharedContextBase ?? (await loadConfig()).storagePath;
  let entries;
  try {
    entries = await fs.readdir(base, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const contexts = await Promise.all(entries
    .filter((entry) => entry.isDirectory())
    .map(async (entry) => {
      const root = path.join(base, entry.name);
      const preference = await readStoragePreference(root);
      const storage = preference ?? ((await readSharedInstructions(root)).instructions ? "shared" : undefined);
      return { slug: entry.name, root, storage };
    }));
  return contexts.sort((a, b) => a.slug.localeCompare(b.slug));
}

export function renderSharedContext(context: SharedAgentContext): string {
  const routes = [
    `alignment=${routeStore(context.routes, "alignment")}`,
    `tickets=${context.routes.tickets.adapter === "local-markdown" ? routeStore(context.routes, "tickets") : context.routes.tickets.adapter}`,
    `initiatives=${routeStore(context.routes, "initiatives")}`,
    `workflows=${routeStore(context.routes, "workflows")}`,
    `evidence=${context.routes.evidence.inherits ? `${context.routes.evidence.inherits}->` : ""}${routeStore(context.routes, "evidence")}`,
    `sources=${context.routes.sources.inherits ? `${context.routes.sources.inherits}->` : ""}${routeStore(context.routes, "sources")}`,
  ].join(",");
  const attributes = [
    `storage="${context.storage}"`,
    `mode="${context.mode}"`,
    `root="${escapeXml(context.alignmentRoot)}"`,
    `alignment-root="${escapeXml(context.alignmentRoot)}"`,
    `routes="${escapeXml(routes)}"`,
    `shared-root="${escapeXml(context.sharedRoot)}"`,
    `repository-root="${escapeXml(context.repositoryRoot)}"`,
    `origin="${escapeXml(context.origin)}"`,
    `slug="${escapeXml(context.slug)}"`,
    `tickets="${escapeXml(context.routes.tickets.adapter)}"`,
    `initiatives="${routeStore(context.routes, "initiatives")}"`,
    `workflows="${routeStore(context.routes, "workflows")}"`,
    `evidence="${routeStore(context.routes, "evidence")}"`,
    `sources="${routeStore(context.routes, "sources")}"`,
  ];
  if (context.layout) {
    attributes.push(`tracker-path="${escapeXml(context.layout.tracker)}"`,
      `tickets-path="${escapeXml(context.layout.tickets)}"`,
      `initiatives-path="${escapeXml(context.layout.initiatives)}"`,
      `sources-path="${escapeXml(context.layout.sources)}"`);
  }
  if (context.source) attributes.push(`source="${escapeXml(context.source)}"`);

  const instructions = context.storage === "shared" && context.instructions && context.source
    ? `<instructions source="${escapeXml(context.source)}">\n${escapeXml(context.instructions)}\n</instructions>`
    : `<instructions${context.source ? ` source="${escapeXml(context.source)}"` : ""} already-loaded="true" />`;

  return `\n\n<shared-agent-context ${attributes.join(" ")}>\n${instructions}\n</shared-agent-context>`;
}

export type ContextPathOptions =
  | { kind: "tracker" | "tickets" | "initiatives" | "sources" | "ideas" }
  | { kind: "idea"; id: string }
  | { kind: "explorations"; idea: string }
  | { kind: "exploration"; idea: string; id: string }
  | { kind: "ticket"; id: string }
  | { kind: "initiative"; id: string }
  | { kind: "workflow"; id: string }
  | { kind: "source"; source: string; ticket?: string; library?: boolean }
  | { kind: "adr"; id: string };

function assertSegment(value: string, label: string): void {
  if (!SEGMENT_PATTERN.test(value)) {
    throw new Error(`Invalid ${label} "${value}": use letters, numbers, dot, dash, or underscore`);
  }
}

export async function resolveContextPath(context: SharedAgentContext, options: ContextPathOptions): Promise<string> {
  return (await resolveContextRecord(context, options)).path!;
}

export function parseFrontmatter(text: string): Record<string, string> {
  const fields = structuredFrontmatter(text);
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => ["string", "number", "boolean"].includes(typeof value)).map(([key, value]) => [key, String(value)]));
}

function structuredFrontmatter(text: string): Record<string, unknown> {
  const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!block) return {};
  const document = parseDocument(block[1], { uniqueKeys: true });
  if (document.errors.length) throw new Error(`Invalid frontmatter: ${document.errors[0].message}`);
  const fields: unknown = document.toJS({ maxAliasCount: 100 });
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new Error("Frontmatter must be a mapping");
  return fields as Record<string, unknown>;
}

function validateSourceMetadata(fields: Record<string, unknown>): void {
  if (Object.hasOwn(fields, "schemaVersion") && fields.schemaVersion !== "shared-context-source/v1") {
    if (typeof fields.schemaVersion !== "string" || fields.schemaVersion.startsWith("shared-context-")) throw new Error("Unsupported source contract");
    return;
  }
  for (const key of ["source", "title", "url"]) {
    if (Object.hasOwn(fields, key) && typeof fields[key] !== "string") throw new Error(`Source ${key} must be a string`);
  }
  if (typeof fields.source === "string" && !SOURCE_PATTERN.test(fields.source)) throw new Error("Invalid source metadata");
}

function validateIndexMetadata(fields: Record<string, unknown>): void {
  if (!Object.hasOwn(fields, "schemaVersion")) return;
  if (fields.schemaVersion !== "shared-context-index/v1") throw new Error("Unsupported index contract");
  for (const key of ["source", "scope", "generated_at"]) {
    if (typeof fields[key] !== "string" || !fields[key]) throw new Error(`Index requires ${key}`);
  }
  if (!SOURCE_PATTERN.test(fields.source as string) || fields.generated_by !== "shared-context" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(fields.generated_at as string) || !Number.isFinite(Date.parse(fields.generated_at as string))) throw new Error("Invalid owned index metadata");
}

export type ContextIndexEntry = {
  file: string;
  title: string;
  url?: string;
};

function isWithinRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/**
 * Check an index target after resolving both paths through symlinks.
 * Lexical checks alone allow a directory inside the root to point outside it.
 */
export async function validateIndexTarget(root: string, directory: string): Promise<void> {
  const [rootReal, directoryReal] = await Promise.all([fs.realpath(root), fs.realpath(directory)]);
  if (!isWithinRoot(rootReal, directoryReal) || rootReal === directoryReal) {
    throw new Error(`Index target ${directory} must be a directory below resolved root ${root}`);
  }
  const stat = await fs.stat(directoryReal);
  if (!stat.isDirectory()) throw new Error(`Index target ${directory} is not a directory`);
}

export const INDEX_MARKER_START = "<!-- shared-context:index start -->";
export const INDEX_MARKER_END = "<!-- shared-context:index end -->";

export async function buildContextIndex(
  directory: string,
  options: { force?: boolean; root?: string } = {},
): Promise<{ path: string; entries: ContextIndexEntry[]; preserved: boolean }> {
  if (directory.split(path.sep).some(part => ["events", "artifacts"].includes(part))) throw new Error("Immutable history cannot be indexed in place");
  if (options.root) await validateIndexTarget(options.root, directory);

  let source = path.basename(directory);
  const scope = path.basename(path.dirname(directory));
  const directoryReal = await fs.realpath(directory);
  if (directoryReal.split(path.sep).some(part => ["events", "artifacts"].includes(part))) throw new Error("Immutable history cannot be indexed in place");
  directory = directoryReal;
  const names = (await fs.readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "index.md")
    .map((entry) => entry.name)
    .sort();

  for (const file of names) {
    const fileReal = await fs.realpath(path.join(directory, file));
    if (!isWithinRoot(directoryReal, fileReal)) {
      throw new Error(`Index source ${path.join(directory, file)} escapes its target through a symlink`);
    }
  }

  // Canonical paths guard filesystem access, not the logical record identity.
  const entries = await Promise.all(names.map(async (file): Promise<ContextIndexEntry> => {
    const fields = structuredFrontmatter(await fs.readFile(path.join(directory, file), "utf8"));
    validateSourceMetadata(fields);
    if (typeof fields.source === "string" && SOURCE_PATTERN.test(fields.source)) source = fields.source;
    return { file, title: typeof fields.title === "string" && fields.title ? fields.title : path.basename(file, ".md"), url: typeof fields.url === "string" ? fields.url : undefined };
  }));

  const lines = entries.map((entry) => (entry.url
    ? `- [${entry.title}](${entry.url}) — local copy: [${entry.file}](${entry.file})`
    : `- ${entry.title} — local copy: [${entry.file}](${entry.file})`));
  const block = [INDEX_MARKER_START, lines.length > 0 ? lines.join("\n") : "No files recorded yet.", INDEX_MARKER_END].join("\n");
  const indexPath = path.join(directory, "index.md");
  try {
    const indexReal = await fs.realpath(indexPath);
    if (indexReal.split(path.sep).some(part => ["events", "artifacts"].includes(part))) throw new Error("Immutable history cannot be indexed in place");
    if (!isWithinRoot(directoryReal, indexReal)) {
      throw new Error(`Index file ${indexPath} escapes its target through a symlink`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const existing = await readIfPresent(indexPath);
  if (existing !== undefined) {
    const fields = structuredFrontmatter(existing);
    validateIndexMetadata(fields);
    const starts = existing.split(INDEX_MARKER_START).length - 1;
    const ends = existing.split(INDEX_MARKER_END).length - 1;
    if (starts !== ends || starts > 1 || (starts === 1 && existing.indexOf(INDEX_MARKER_END) < existing.indexOf(INDEX_MARKER_START))) throw new Error("Ambiguous managed index markers");
    const start = existing.indexOf(INDEX_MARKER_START);
    const end = existing.indexOf(INDEX_MARKER_END);
    if (fields.schemaVersion === "shared-context-index/v1" && starts !== 1) throw new Error("Owned index requires a managed block");
    if (start !== -1 && end > start) {
      const updated = `${existing.slice(0, start)}${block}${existing.slice(end + INDEX_MARKER_END.length)}`;
      await fs.writeFile(indexPath, updated);
      return { path: indexPath, entries, preserved: true };
    }
    if (!options.force) {
      throw new Error([
        `${indexPath} was written by hand and has no managed block.`,
        `Add ${INDEX_MARKER_START} and ${INDEX_MARKER_END} around the generated list to keep your own notes,`,
        "or pass --force to replace the whole file.",
      ].join("\n"));
    }
  }

  const generated = [
    "---",
    'schemaVersion: "shared-context-index/v1"',
    `source: ${JSON.stringify(source)}`,
    `scope: ${JSON.stringify(scope)}`,
    `generated_by: "shared-context"`,
    `generated_at: "${new Date().toISOString()}"`,
    "---",
    "",
    `# ${source} sources for ${scope}`,
    "",
    block,
    "",
  ].join("\n");
  validateIndexMetadata(structuredFrontmatter(generated));
  await fs.writeFile(indexPath, generated);
  return { path: indexPath, entries, preserved: false };
}

async function readIfPresent(file: string): Promise<string | undefined> {
  try {
    return await fs.readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}
