// Normal file-backed destination writes preserve authored sections and membership.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { promises as fs, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument, stringify } from "yaml@^2.8.1";
import { resolveSharedContext, resolveContextRecord, type ResolvedRecord } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { validateStorePath } from "../../../../agent-core/skills/shared-context/scripts/shared-context/layout.ts";
import { checkRecord, validateDestinationCandidates, type Options } from "./record-migration.ts";
import { assertRecord } from "./record-schema.ts";
import { withRecordLocks } from "./record-locks.ts";
import type { Coverage, Proof } from "./coverage-schema.ts";

const lockfile = fileURLToPath(new URL("../mq.lock", import.meta.url));
export type Destination = { kind: "initiative" | "ticket"; id: string; ref: string; path: string; root: string; sha256: string; source: string; records: { initiatives: Record<string, unknown>[]; tickets: Record<string, unknown>[] }; publication: { status: string; commit?: string; remote?: string; membership?: { ref: string; status: string }[] } };

export function destinationContent(source: string): string {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Destination requires frontmatter");
  const document = parseDocument(match[1]);
  if (document.errors.length) throw new Error("Invalid destination YAML");
  document.delete("work_status");
  return digest(`${document.toString()}\0${source.slice(match[0].length)}`);
}

export function matchesDestinationProof(saved: Destination, proof: Proof, version: Coverage["schemaVersion"]): boolean {
  if (saved.ref !== proof.ref) return false;
  if (saved.sha256 === proof.sha256) return true;
  if (version === "tracker-coverage/v1") return false;
  const current = destinationContent(saved.source);
  if (proof.content_sha256) return proof.content_sha256 === current;
  // Only selected current authority can recover retained proof; v1 remains exact-byte.
  const git = (args: string[]) => spawnSync("git", ["-C", saved.root, ...args], { encoding: "utf8" });
  const top = git(["rev-parse", "--show-toplevel"]);
  if (top.status !== 0) return false;
  const relative = path.relative(realpathSync(top.stdout.trim()), realpathSync(saved.path)).split(path.sep).join("/");
  const history = git(["log", "--format=%H", "--", relative]);
  if (history.status !== 0) return false;
  for (const commit of history.stdout.trim().split("\n")) {
    if (!commit) continue;
    const prior = git(["show", `${commit}:${relative}`]);
    if (prior.status === 0 && digest(prior.stdout) === proof.sha256) return destinationContent(prior.stdout) === current;
  }
  return false;
}
export function digest(source: string): string { return createHash("sha256").update(source).digest("hex"); }
export async function recordTarget(options: Options, kind: "idea" | "initiative" | "ticket" | "alignment", id?: string): Promise<ResolvedRecord> {
  const context = await resolveSharedContext(async (command, args, cwd) => {
    const result = spawnSync(command, args, { cwd: cwd ?? options.repository, encoding: "utf8" });
    if (result.error) throw result.error;
    return { stdout: result.stdout, code: result.status ?? 1 };
  }, options.repository, options.sharedContextBase);
  if (!context || context.error) throw new Error(context?.error ?? "No repository context");
  if (kind !== "alignment" && !id) throw new Error("Select a record id");
  const target = await resolveContextRecord(context, kind === "alignment" ? { kind } : { kind, id: id! });
  if (!target.path || !target.root) throw new Error("This operation requires a file-backed tracker destination");
  return target;
}
export function markdown(args: string[], input: string): string {
  const result = spawnSync("mq", ["--allow-http-import", "--lockfile", lockfile, ...args], { input, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Markdown operation failed: ${result.stderr}`);
  return result.stdout;
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}

// A local commit is not publication. Compare exact committed bytes with the observed remote branch.
export function publication(root: string, filename: string, source: string): Destination["publication"] {
  const git = (args: string[]) => spawnSync("git", ["-C", root, ...args], { encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/usr/bin/false", SSH_ASKPASS: "/usr/bin/false", GCM_INTERACTIVE: "never" } });
  const top = git(["rev-parse", "--show-toplevel"]);
  if (top.status !== 0) return { status: "local-only" };
  const relative = path.relative(realpathSync(top.stdout.trim()), realpathSync(filename)).split(path.sep).join("/");
  const head = git(["rev-parse", "HEAD"]);
  if (head.status !== 0) return { status: "required" };
  const upstream = git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  if (upstream.status !== 0) {
    const committed = git(["show", `HEAD:${relative}`]);
    return { status: committed.status === 0 && committed.stdout === source ? "local-only" : "required", commit: head.stdout.trim() };
  }
  const branch = git(["symbolic-ref", "--short", "HEAD"]);
  const remote = git(["config", `branch.${branch.stdout.trim()}.remote`]);
  const merge = git(["config", `branch.${branch.stdout.trim()}.merge`]);
  if (remote.status !== 0 || merge.status !== 0 || remote.stdout.trim() === ".") return { status: "required" };
  const observed = git(["ls-remote", "--exit-code", remote.stdout.trim(), merge.stdout.trim()]);
  if (observed.status !== 0) throw new Error(`Publication observation failed; stop and inspect credentials or the configured remote: ${observed.stderr.trim()}`);
  const commit = observed.stdout.split(/\s/)[0]!;
  const committed = git(["show", `${commit}:${relative}`]);
  return { status: committed.status === 0 && committed.stdout === source ? "published" : "required", commit, remote: upstream.stdout.trim() };
}

export function publishedIdeaSource(root: string, filename: string, current: string): string | undefined {
  const top = spawnSync("git", ["-C", root, "rev-parse", "--show-toplevel"], { encoding: "utf8" });
  if (top.status !== 0) return current;
  const relative = path.relative(realpathSync(top.stdout.trim()), realpathSync(filename)).split(path.sep).join("/");
  const observed = publication(root, filename, current);
  if (!observed.commit) return undefined;
  const saved = spawnSync("git", ["-C", root, "show", `${observed.commit}:${relative}`], { encoding: "utf8" });
  return saved.status === 0 ? saved.stdout : undefined;
}

export async function readDestination(options: Options, kind: "initiative" | "ticket", id: string): Promise<Destination> {
  const checked = await checkRecord(options, kind, id);
  if (!checked.ok) throw new Error("Destination failed normal tracker discovery");
  const target = await recordTarget(options, kind, id);
  const filename = kind === "initiative" ? path.join(target.path!, "index.md") : target.path!;
  await validateStorePath(target.root!, path.relative(target.root!, filename));
  const source = await fs.readFile(filename, "utf8");
  const record = (checked[kind === "initiative" ? "initiatives" : "tickets"] as { ref: string }[])[0]!;
  const observed = publication(target.root!, filename, source);
  if (kind === "ticket") {
    let parent = fields(source).parent;
    const visited = new Set([id]);
    while (typeof parent === "string" && parent) {
      if (visited.has(parent)) throw new Error("Ticket parent membership contains a cycle");
      visited.add(parent);
      const initiative = await recordTarget(options, "initiative", parent);
      const index = path.join(initiative.path!, "index.md");
      await validateStorePath(initiative.root!, path.relative(initiative.root!, index));
      let parentSource: string;
      try { parentSource = await fs.readFile(index, "utf8"); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        const ancestor = await recordTarget(options, "ticket", parent);
        await validateStorePath(ancestor.root!, path.relative(ancestor.root!, ancestor.path!));
        parent = fields(await fs.readFile(ancestor.path!, "utf8")).parent;
        continue;
      }
      // Local membership is not enough: the initiative side must also be published.
      const membership = publication(initiative.root!, index, parentSource);
      observed.membership = [{ ref: `${initiative.ref}/index.md`, status: membership.status }];
      if (membership.status === "required") observed.status = "required";
      break;
    }
  }
  return { kind, id, ref: record.ref, path: filename, root: target.root!, sha256: digest(source), source, records: { initiatives: checked.initiatives as Record<string, unknown>[], tickets: checked.tickets as Record<string, unknown>[] }, publication: observed };
}

type Candidate = { kind: "initiative" | "ticket"; id: string; ref: string; path: string; root: string; source: string; before?: Destination };
const markdownHelper = fileURLToPath(new URL("./record-markdown.mq", import.meta.url));
function fields(source: string): Record<string, unknown> {
  return JSON.parse(markdown(["-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]'], source));
}
function rewrite(source: string, operation: string, name: string, value: unknown): string {
  return markdown(["-I", "raw", "-F", "raw", "--argjson", name, JSON.stringify(value), "--argjson", "operation", JSON.stringify(operation), "--from-file", markdownHelper], source);
}

export async function destinationOperation(options: Options, operation: string, request: unknown): Promise<Record<string, unknown>> {
  const input = object(request);
  const alignment = await recordTarget(options, "alignment");
  const configuration = path.join(alignment.path!, "docs/agents/issue-tracker.md");
  await validateStorePath(alignment.root!, path.relative(alignment.root!, configuration));
  if (fields(await fs.readFile(configuration, "utf8")).backend !== "local-markdown") throw new Error("Use the configured backend's native destination mapping; no Local Markdown fallback is authorized");
  if (operation === "read") {
    if (!["initiative", "ticket"].includes(String(input.kind)) || typeof input.id !== "string") throw new Error("Select destination kind and id");
    return { ok: true, destination: await readDestination(options, input.kind as "initiative" | "ticket", input.id), changes: null };
  }
  if (!["create", "update", "batch"].includes(operation)) throw new Error("Unsupported destination operation");
  const requests = operation === "batch" ? input.destinations : [{ ...input, operation }];
  if (!Array.isArray(requests) || !requests.length) throw new Error("Supply the complete nonempty destination breakdown");
  const candidates = new Map<string, Candidate>();
  const memberships = new Map<string, Candidate[]>();
  for (const value of requests) {
    const item = object(value);
    if (!["initiative", "ticket"].includes(String(item.kind)) || typeof item.id !== "string" || !["create", "update"].includes(String(item.operation))) throw new Error("Select destination kind, id and create or update");
    const kind = item.kind as Candidate["kind"];
    const id = item.id;
    const target = await recordTarget(options, kind, id);
    const filename = kind === "initiative" ? path.join(target.path!, "index.md") : target.path!;
    await validateStorePath(target.root!, path.relative(target.root!, filename));
    if (candidates.has(filename)) throw new Error("Select unique destinations; duplicate destination in breakdown");
    let before: Destination | undefined;
    let source: string;
    let record: Record<string, unknown>;
    if (item.operation === "create") {
      try { await fs.lstat(filename); throw new Error("Destination already exists; explicitly approve an update"); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
      record = object(item.record);
      assertRecord(record, kind, { expectedId: id });
      if (record.schemaVersion !== `tracker-${kind}/v2`) throw new Error("Create requires the current destination schema");
      if (kind === "ticket" && record.work_status !== "unclaimed") throw new Error("New planned tickets must remain unclaimed");
      if (typeof item.body !== "string" || !item.body.trim()) throw new Error("Supply the complete destination specification");
      source = `---\n${stringify(record)}---\n${item.body}`;
    } else {
      before = await readDestination(options, kind, id);
      if (item.expected_sha256 !== before.sha256) throw new Error("Destination changed; read it before updating");
      record = fields(before.source);
      if (record.schemaVersion !== `tracker-${kind}/v2`) throw new Error("Legacy destination changes require the normal explicit upgrade procedure");
      source = before.source;
      if (item.sections !== undefined) {
        const sections = object(item.sections);
        if (!Object.keys(sections).length || Object.entries(sections).some(([heading, text]) => !heading.trim() || /[\r\n]/.test(heading) || ["Tickets", "Comments"].includes(heading) || typeof text !== "string" || !text.trim())) throw new Error("Update named specification sections only; preserve Tickets and Comments");
        source = rewrite(source, "sections", "sections", sections);
      }
      if (item.planning !== undefined) {
        const planning = object(item.planning);
        if (kind !== "ticket" || !Object.keys(planning).length || Object.keys(planning).some(key => !["parent", "sequence", "blocked_by"].includes(key))) throw new Error("Planning updates accept ticket parent, sequence and direct blockers only");
        if (planning.parent !== undefined && record.parent !== undefined && planning.parent !== record.parent) throw new Error("Existing hierarchy requires separately approved reparenting; conversion preserves it");
        // The YAML owner keeps comments, unknown metadata and existing work state.
        const envelope = JSON.parse(markdown(["-I", "raw", "-F", "json", "--argjson", "operation", '"envelope"', "--from-file", markdownHelper], source)) as { frontmatter: string };
        const document = parseDocument(envelope.frontmatter);
        for (const [key, value] of Object.entries(planning)) document.set(key, value);
        source = rewrite(source, "frontmatter", "yamlSource", document.toString());
        record = { ...record, ...planning };
        assertRecord(record, kind, { expectedId: id });
      }
      if (item.sections === undefined && item.planning === undefined) throw new Error("Select specification sections or planning changes");
    }
    const candidate: Candidate = { kind, id, ref: kind === "initiative" ? `${target.ref}/index.md` : target.ref, path: filename, root: target.root!, source, before };
    candidates.set(filename, candidate);
    if (kind === "ticket" && typeof record.parent === "string" && (!before || fields(before.source).parent !== record.parent)) {
      const children = memberships.get(record.parent) ?? [];
      children.push(candidate);
      memberships.set(record.parent, children);
    }
  }
  for (const [id, children] of memberships) {
    // Conversion can join an existing initiative; creating an implicit parent is never authorized.
    const before = await readDestination(options, "initiative", id);
    if (fields(before.source).schemaVersion !== "tracker-initiative/v2") throw new Error("Upgrade the existing initiative through its owner before membership changes");
    const existing = candidates.get(before.path);
    const parent: Candidate = existing ?? { ...before, before };
    parent.source = rewrite(parent.source, "membership", "entries", children.map(child => ({
      text: String(fields(child.source).title),
      url: path.relative(path.dirname(before.path), child.path).split(path.sep).join("/"),
    })));
    candidates.set(parent.path, parent);
  }
  const selected = [...candidates.values()];
  await validateDestinationCandidates(options, selected);
  const persisted: { kind: string; id: string; ref: string; sha256: string }[] = [];
  const changes = { fields: {} as Record<string, unknown>, dependency_edges_added: [] as { from: string; to: string }[], dependency_edges_removed: [] as { from: string; to: string }[] };
  for (const item of selected) {
    changes.fields[item.ref] = { operation: item.before ? "update" : "create", before_sha256: item.before?.sha256 ?? null, after_sha256: digest(item.source) };
    if (item.kind === "ticket") {
      const previous = (item.before ? fields(item.before.source).blocked_by : []) as string[];
      const next = fields(item.source).blocked_by as string[];
      for (const to of next) if (!previous.includes(to)) changes.dependency_edges_added.push({ from: item.id, to });
      for (const to of previous) if (!next.includes(to)) changes.dependency_edges_removed.push({ from: item.id, to });
    }
  }
  return withRecordLocks(async acquire => {
    try {
      for (const item of [...selected].sort((a, b) => a.path.localeCompare(b.path))) {
        await fs.mkdir(path.dirname(item.path), { recursive: true });
        await acquire(`${item.path}.lock`);
      }
      // Check every snapshot before the first write, then again at each write boundary.
      for (const item of selected) if (item.before && digest(await fs.readFile(item.path, "utf8")) !== item.before.sha256) throw new Error("Destination changed during transaction");
      for (const item of selected) {
        const temporary = `${item.path}.${randomUUID()}.tmp`;
        try {
          markdown(["-I", "raw", "-F", "raw", "--no-clobber", "-o", temporary, 'import "github.com/harehare/okf.mq" | .'], item.source);
          await validateStorePath(item.root, path.relative(item.root, item.path));
          if (item.before) {
            if (digest(await fs.readFile(item.path, "utf8")) !== item.before.sha256) throw new Error("Destination changed during update");
            await fs.rename(temporary, item.path);
          } else await fs.link(temporary, item.path);
          persisted.push({ kind: item.kind, id: item.id, ref: item.ref, sha256: digest(item.source) });
        } finally { await fs.rm(temporary, { force: true }); }
      }
      const destinations: Destination[] = [];
      const initiatives: Record<string, unknown>[] = [];
      const tickets: Record<string, unknown>[] = [];
      for (const item of selected) {
        const destination = await readDestination(options, item.kind, item.id);
        destinations.push(destination);
        for (const record of destination.records.initiatives) if (!initiatives.some(saved => saved.id === record.id)) initiatives.push(record);
        for (const record of destination.records.tickets) if (!tickets.some(saved => saved.id === record.id)) tickets.push(record);
      }
      const required = destinations.some(item => item.publication.status === "required");
      return { ok: true, persisted: true, persisted_records: persisted, destinations, ...(operation !== "batch" ? { destination: destinations[0] } : {}), initiatives, tickets, changes, validation: { status: "passed", details: ["Complete membership and direct dependency graph validated before writes and through normal discovery afterward. Conversion requires separate publication and coverage confirmation."] }, publication: { status: required ? "required" : destinations.every(item => item.publication.status === "published") ? "published" : "local-only", details: destinations.map(item => `${item.ref}: ${item.publication.status}`) } };
    } catch (error) {
      if (!persisted.length) throw error;
      return { ok: false, persisted: true, persisted_records: persisted, references: persisted.map(item => item.ref), changes: { ...changes, fields: Object.fromEntries(persisted.map(item => [item.ref, changes.fields[item.ref]])), dependency_edges_added: changes.dependency_edges_added.filter(edge => persisted.some(item => item.kind === "ticket" && item.id === edge.from)), dependency_edges_removed: changes.dependency_edges_removed.filter(edge => persisted.some(item => item.kind === "ticket" && item.id === edge.from)) }, error: error instanceof Error ? error.message : String(error), validation: { status: "failed", details: ["Exact saved records remain persisted. Readback, membership or publication did not complete. No coverage was recorded; inspect and reconcile these records before retrying."] } };
    }
  });
}
