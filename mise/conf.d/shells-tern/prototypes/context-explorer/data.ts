import { watch, type Dirent, type FSWatcher } from "node:fs";
import { metadata } from "./metadata";
import { IndexChangedError, refreshIndex } from "./index-cache";
import { mkdir, readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { ROUTE_MANIFEST_FILE, resolveContextRecord, resolveSharedContext, type Exec, type SharedAgentContext } from "../../../devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib";
import { LAYOUT_FILE } from "../../../devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/layout";

type Root = { path: string; store: string };
type Catalog = { slug: string; database: string; context: SharedAgentContext; roots: Root[]; paths: string[]; files: string[]; directories: string[]; tickets?: string; initiatives: string; adrs: string; warnings: string[] };
type DocumentRow = { path: string; title: string | null; properties: string };
type Relation = { id: string; key?: string; issue?: "missing" | "ambiguous" };
type Relationship = { kind: string; name: string; ref?: string };
type RecordRow = { key: string; id: string; kind: string; title: string; status: string; store: string; path: string; parent?: string; sequence?: number; members: string[]; blockedBy: Relation[]; blocks: Relation[]; relationships: Relationship[] };
type Snapshot = { database: string; slug: string; context: SharedAgentContext; records: RecordRow[]; warnings: string[] };
const activeChildren = new Set<{ kill(): void }>();

async function run(argv: string[], cwd?: string, stdin?: string): Promise<string> {
  const child = Bun.spawn(argv, { cwd, stdin: stdin === undefined ? "ignore" : new TextEncoder().encode(stdin), stdout: "pipe", stderr: "pipe" });
  activeChildren.add(child);
  const [out, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  activeChildren.delete(child);
  if (code !== 0) throw new Error(`${argv[0]} exited ${code}: ${error.trim() || out.trim()}`);
  return out;
}

async function execute(command: string, args: string[], cwd: string | undefined, reportErrors: boolean): Promise<{ stdout: string; code: number }> {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  activeChildren.add(child);
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  activeChildren.delete(child);
  if (reportErrors && code !== 0 && stderr) process.stderr.write(stderr);
  return { stdout, code };
}
const exec: Exec = (command, args, cwd) => execute(command, args, cwd, true);

function inside(root: string, file: string): boolean {
  const rel = relative(root, file);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

const excluded: Record<string, true> = { ".git": true, node_modules: true, ".cache": true, ".venv": true, ".next": true };

async function existingDirectory(path: string): Promise<string> {
  for (; ;) {
    try { await stat(path); return path; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      path = dirname(path);
    }
  }
}

async function scan(path: string, cache: string): Promise<{ paths: string[]; files: string[]; directories: string[]; excluded: boolean }> {
  const paths: string[] = [];
  const files: string[] = [];
  const directories = [path];
  let omitted = false;
  let entries: Dirent[];
  try { entries = await readdir(path, { withFileTypes: true }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { paths: [], files: [], directories: [await existingDirectory(dirname(path))], excluded: true };
  }
  for (const entry of entries) {
    const child = resolve(path, entry.name);
    if (entry.isSymbolicLink() || excluded[entry.name] || child === cache) { omitted = true; continue; }
    if (entry.isDirectory()) {
      const nested = await scan(child, cache);
      paths.push(...nested.paths);
      files.push(...nested.files);
      directories.push(...nested.directories);
      omitted ||= nested.excluded;
    } else if (entry.isFile() && /\.(md|markdown)$/.test(entry.name)) {
      paths.push(child);
      files.push(child);
    }
  }
  return { paths: !omitted && paths.length ? [path] : paths, files, directories, excluded: omitted };
}

async function collectionPath(path: string): Promise<string> {
  try { return await realpath(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return path;
  }
}

async function catalog(cwd: string): Promise<Catalog> {
  const context = await resolveSharedContext(exec, cwd);
  if (!context) throw new Error("No Git origin identifies this project's shared context.");
  if (context.error) throw new Error(context.error);
  const kinds = ["alignment", "initiatives", "sources"] as const;
  const locations = await Promise.all(kinds.map(kind => resolveContextRecord(context, { kind })));
  const adr = await resolveContextRecord(context, { kind: "adr", id: "index" });
  const warnings: string[] = [];
  let tickets: string | undefined;
  if (context.routes.tickets.adapter === "local-markdown") {
    const location = await resolveContextRecord(context, { kind: "tickets" });
    locations.push(location);
    tickets = location.path ? await collectionPath(location.path) : undefined;
  } else warnings.push(`Tickets use ${context.routes.tickets.adapter}; only file-backed records are indexed.`);
  const roots: Root[] = [];
  for (const location of locations) {
    if (!location.path || !location.store) continue;
    const path = await collectionPath(location.path);
    if (!roots.some(root => root.path === path)) roots.push({ path, store: location.store });
  }
  const cachePath = resolve(process.env.XDG_CACHE_HOME || resolve(homedir(), ".cache"), "shared-context");
  await mkdir(cachePath, { recursive: true, mode: 0o700 });
  const cache = await realpath(cachePath);
  if (roots.some(root => inside(cache, root.path))) throw new Error("Context sources must be outside the disposable shared-context cache.");
  const scopes = await Promise.all(roots.filter(root => !roots.some(other => other !== root && inside(other.path, root.path))).map(root => scan(root.path, cache)));
  return {
    slug: context.slug, database: resolve(cache, `${context.slug}.db`), context, roots, tickets,
    paths: scopes.flatMap(scope => scope.paths), files: scopes.flatMap(scope => scope.files), directories: scopes.flatMap(scope => scope.directories),
    initiatives: await collectionPath(locations[1]!.path!), adrs: await collectionPath(dirname(adr.path!)), warnings
  };
}

const quote = (value: string): string => `'${value.replaceAll("'", "''")}'`;
function prefix(path: string): string {
  let length = 1;
  for (const _char of path) length++;
  return `substr(path, 1, ${length}) = ${quote(path + sep)}`;
}

async function query(database: string, sql: string): Promise<unknown[]> {
  return JSON.parse(await run(["mq-db", "sql", sql, "--db", database, "--format", "json"])) as unknown[];
}

async function indexAndRead(source: Catalog): Promise<Snapshot> {
  const marker = `${source.database}.index.md`;
  if (!await Bun.file(marker).exists()) await Bun.write(marker, "---\ntype: context-cache\n---\n");
  source.warnings.push(...await refreshIndex({
    database: source.database, paths: [...source.paths, marker], files: [...source.files, marker], directories: source.directories,
  }, run));
  const docs = await query(source.database, `SELECT path, title, properties FROM documents WHERE
    lower(properties->>'type') IN ('idea', 'research', 'initiative', 'task', 'ticket', 'adr')
    OR properties->>'schemaVersion' IS NOT NULL
    OR properties->>'schema' IS NOT NULL
    OR ${prefix(source.adrs)}
    OR ${prefix(source.initiatives)}
    ${source.tickets ? `OR ${prefix(source.tickets)}` : ""}
    ORDER BY path`) as DocumentRow[];
  const records: RecordRow[] = [];
  const relatedIdeas: RecordRow[] = [];
  for (const doc of docs) {
    if (!doc.path) continue;
    const path = resolve(doc.path);
    const meta = JSON.parse(doc.properties || "{}") as Record<string, unknown>;
    const type = String(meta.type || "").toLowerCase();
    const schema = String(meta.schemaVersion || meta.schema || "");
    const file = basename(path);
    let kind: string | undefined;
    if (type === "idea" || /(^|-)idea(?:-record)?\//.test(schema)) kind = "IDEA";
    else if (type === "research" || /(^|-)research(?:-record)?\//.test(schema)) kind = "RESEARCH";
    else if (type === "adr" || (inside(source.adrs, path) && file !== "index.md")) kind = "ADR";
    else if (type === "initiative" || schema.startsWith("tracker-initiative/") || (inside(source.initiatives, path) && file === "index.md" && meta.id)) kind = "INIT";
    else if (type === "task" || type === "ticket" || (source.tickets && inside(source.tickets, path) && file !== "index.md" && meta.id)) kind = "TASK";
    if (!kind) continue;
    const root = source.roots.filter(root => inside(root.path, path)).sort((a, b) => b.path.length - a.path.length)[0];
    if (!root) continue;
    const blockedBy = kind === "TASK" ? meta.blocked_by : undefined;
    if (blockedBy !== undefined && (!Array.isArray(blockedBy) || blockedBy.some(id => typeof id !== "string"))) {
      throw new Error(`Invalid blocked_by in ${path}: expected a list of ticket IDs.`);
    }
    const row: RecordRow = {
      key: path, id: String(meta.id || file.replace(/\.md$/i, "")), kind,
      title: String(meta.title || doc.title || file.replace(/\.md$/i, "")),
      status: String((kind === "TASK" ? meta.work_status : undefined) || meta.status || ""), store: root.store, path,
      parent: typeof meta.parent === "string" ? meta.parent : undefined,
      sequence: kind === "TASK" && typeof meta.sequence === "number" && Number.isInteger(meta.sequence) && meta.sequence > 0 ? meta.sequence : undefined,
      members: [],
      blockedBy: blockedBy === undefined ? [] : Array.from(new Set(blockedBy as string[]), id => ({ id })), blocks: [], relationships: []
    };
    records.push(row);
    if (kind === "IDEA" && Array.isArray(meta.relationships) && meta.relationships.length > 0) relatedIdeas.push(row);
  }
  if (relatedIdeas.length > 0) {
    const values = JSON.parse(await run([
      "mq", "--allow-http-import", "--lockfile", `${source.database}.mq.lock`, "-I", "json", "-F", "json",
      'import "github.com/harehare/okf.mq" | let input = . | {"records": map(input["sources"], fn(source): {"relationships": okf::okf_parse(source)["frontmatter"]["relationships"]};)}',
    ], undefined, JSON.stringify({ sources: await Promise.all(relatedIdeas.map(record => Bun.file(record.path).text())) }))) as { records: { relationships?: unknown }[] };
    for (const [index, record] of relatedIdeas.entries()) {
      const relationships = values.records[index]?.relationships;
      if (!Array.isArray(relationships)) continue;
      record.relationships = relationships.flatMap((entry: unknown): Relationship[] => {
        if (!entry || typeof entry !== "object") return [];
        const relationship = entry as Record<string, unknown>;
        if ((relationship.kind !== "initiative" && relationship.kind !== "ticket") || typeof relationship.name !== "string") return [];
        return [{ kind: relationship.kind, name: relationship.name, ...(typeof relationship.ref === "string" ? { ref: relationship.ref } : {}) }];
      });
    }
  }
  const initiatives = new Map<string, RecordRow[]>();
  for (const record of records) if (record.kind === "INIT") {
    const matches = initiatives.get(record.id) || [];
    matches.push(record);
    initiatives.set(record.id, matches);
  }
  const tickets = new Map<string, RecordRow[]>();
  for (const record of records) if (record.kind === "TASK") {
    const matches = tickets.get(record.id);
    if (matches) matches.push(record);
    else tickets.set(record.id, [record]);
  }
  for (const record of records) for (const relation of record.blockedBy) {
    const matches = tickets.get(relation.id);
    if (!matches) relation.issue = "missing";
    else if (matches.length !== 1) relation.issue = "ambiguous";
    else {
      const target = matches[0]!;
      relation.key = target.key;
      target.blocks.push({ id: record.id, key: record.key });
    }
  }
  for (const record of records) if (record.kind === "TASK" && record.parent) {
    const parents = initiatives.get(record.parent);
    if (parents?.length === 1) {
      const parent = parents[0]!;
      parent.members.push(record.key);
      parent.blockedBy.push({ id: record.id, key: record.key });
      record.blocks.push({ id: parent.id, key: parent.key });
    }
  }
  const byKey = new Map(records.map(record => [record.key, record]));
  for (const record of records) if (record.kind === "INIT" && record.status === "") {
    let completed = 0;
    let started = false;
    for (const key of record.members) {
      const status = byKey.get(key)!.status;
      if (status === "completed") completed++;
      if (status !== "" && status !== "unclaimed") started = true;
    }
    record.status = record.members.length > 0 && completed === record.members.length ? "completed" : started ? "in-progress" : "todo";
  }
  return { database: source.database, slug: source.slug, context: source.context, records, warnings: source.warnings };
}

async function snapshot(source: Catalog, cwd: string): Promise<Snapshot> {
  // mq-db owns .db.lock; coordinating helpers must use a different lock file.
  const text = await run(["flock", "--no-fork", "--exclusive", `${source.database}.refresh.lock`, process.execPath, import.meta.path, "locked"], cwd, JSON.stringify(source));
  const result = JSON.parse(text) as Snapshot | { retry: true };
  if ("retry" in result) throw new IndexChangedError("Context changed during indexing; refresh again.");
  return result;
}

async function watchContext(cwd: string): Promise<void> {
  const watchers = new Map<string, FSWatcher>();
  let pending = true;
  const renamed = new Set<string>();
  let configuration = new Set<string>();
  let roots: string[] = [];
  let requiredPaths: string[] = [];
  let running = false;
  let timer: NodeJS.Timeout | undefined;
  let database: string | undefined;
  let previous = "";
  let stopped = false;
  const emit = (value: unknown): void => { process.stdout.write(`${JSON.stringify(value)}\n`); };
  const fail = (error: unknown): void => {
    previous = "";
    emit({ error: error instanceof Error ? error.message : String(error) });
  };
  const schedule = (requested = true): void => {
    if (stopped) return;
    pending ||= requested;
    clearTimeout(timer);
    timer = setTimeout(() => { void refresh(); }, 200);
  };
  const refresh = async (): Promise<void> => {
    if (running || stopped) return;
    const requested = pending;
    pending = false;
    const candidates = [...renamed];
    renamed.clear();
    running = true;
    try {
      let directoryChanged = false;
      for (const path of candidates) {
        try { directoryChanged ||= (await stat(path)).isDirectory(); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
      }
      if (!requested && !directoryChanged) return;
      const source = await catalog(cwd);
      database = source.database;
      configuration = new Set([
        ...[source.context.repositoryRoot, source.context.sharedRoot].flatMap(root =>
          [ROUTE_MANIFEST_FILE, LAYOUT_FILE, ".storage", ".context-project.json"].map(file => resolve(root, file))),
        ...(source.context.routeSource ? [source.context.routeSource] : []),
      ]);
      roots = source.roots.map(root => root.path);
      requiredPaths = [...configuration, ...roots];
      const wanted = new Set([
        ...source.directories,
        ...await Promise.all(requiredPaths.map(path => existingDirectory(dirname(path)))),
      ]);
      for (const [path, watcher] of watchers) if (!wanted.has(path)) { watcher.close(); watchers.delete(path); }
      for (const path of wanted) if (!watchers.has(path)) {
        const watcher = watch(path, (event, name) => {
          const file = name?.toString();
          if (file && excluded[file]) return;
          if (!file) { schedule(); return; }
          const child = resolve(path, file);
          // Parent watches track a root's disappearance and return, not its siblings.
          if (!roots.some(root => inside(root, path))) {
            if (requiredPaths.some(target => inside(child, target))) schedule();
            return;
          }
          if (/\.(md|markdown)$/.test(file) || configuration.has(child) || watchers.has(child)) schedule();
          else if (event === "rename") { renamed.add(child); schedule(false); }
        });
        watcher.on("error", error => { watcher.close(); watchers.delete(path); fail(error); });
        watchers.set(path, watcher);
      }
      const result = await snapshot(source, cwd);
      const value = JSON.stringify(result);
      if (value !== previous) { previous = value; emit(result); }
    } catch (error) {
      if (error instanceof IndexChangedError) pending = true;
      else fail(error);
    } finally {
      running = false;
      if (pending || renamed.size > 0) schedule(false);
    }
  };
  const health = setInterval(() => { if (database) void stat(database).catch(error => { if ((error as NodeJS.ErrnoException).code === "ENOENT") { previous = ""; schedule(); } else fail(error); }); }, 3000);
  const stop = (): void => {
    stopped = true;
    clearTimeout(timer);
    clearInterval(health);
    for (const watcher of watchers.values()) watcher.close();
    process.exit(0);
  };
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk: string) => {
    input += chunk;
    let end: number;
    while ((end = input.indexOf("\n")) !== -1) {
      const line = input.slice(0, end);
      input = input.slice(end + 1);
      void (async () => {
        const request = JSON.parse(line) as { preview: string };
        if (!database) throw new Error("The context database has not loaded.");
        const sql = `SELECT path FROM documents WHERE path = ${quote(request.preview)} LIMIT 1`;
        const documents = JSON.parse(await run(["flock", "--shared", `${database}.refresh.lock`, "mq-db", "sql", sql, "--db", database, "--format", "json"])) as { path: string }[];
        const document = documents[0];
        if (!document) throw new Error("The selected record is no longer indexed.");
        const source = await Bun.file(document.path).text();
        const frontmatter = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(source)?.[0] ?? "";
        const parsed = frontmatter ? JSON.parse(await run([
          "mq", "--allow-http-import", "--lockfile", `${database}.mq.lock`, "-I", "raw", "-F", "json",
          'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]',
        ], undefined, source)) as Record<string, unknown> : {};
        emit({
          preview: {
            key: request.preview, text: source.slice(frontmatter.length), cwd: dirname(document.path),
            metadata: metadata(parsed, frontmatter),
          }
        });
      })().catch(fail);
    }
  });
  process.stdin.on("end", stop);
  await refresh();
}

process.umask(0o077);
process.on("exit", () => { for (const child of activeChildren) child.kill(); });
process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
const mode = process.argv[2];
try {
  if (mode === "identity") {
    const context = await resolveSharedContext((command, args, cwd) => execute(command, args, cwd, false), resolve(process.argv[3] || process.cwd()));
    if (context?.error) throw new Error(context.error);
    process.stdout.write(JSON.stringify({ slug: context?.slug ?? null }));
  } else if (mode === "locked") {
    const requested = JSON.parse(await Bun.stdin.text()) as Catalog;
    const source = await catalog(requested.context.repositoryRoot);
    if (source.database !== requested.database) process.stdout.write(JSON.stringify({ retry: true }));
    else {
      try { process.stdout.write(JSON.stringify(await indexAndRead(source))); }
      catch (error) {
        if (!(error instanceof IndexChangedError)) throw error;
        process.stdout.write(JSON.stringify({ retry: true }));
      }
    }
  } else if (mode === "watch") {
    await watchContext(resolve(process.argv[3] || process.cwd()));
  } else if (mode === "snapshot") {
    const cwd = resolve(process.argv[3] || process.cwd());
    process.stdout.write(JSON.stringify(await snapshot(await catalog(cwd), cwd)));
  } else throw new Error("Usage: data.ts identity|snapshot|watch <project-directory>");
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
