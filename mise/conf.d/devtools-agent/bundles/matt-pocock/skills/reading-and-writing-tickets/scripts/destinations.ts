// Normal file-backed destination writes preserve authored sections and membership.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { promises as fs, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument, stringify } from "yaml@^2.8.1";
import { resolveSharedContext, resolveContextRecord, type ResolvedRecord } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { validateStorePath } from "../../../../agent-core/skills/shared-context/scripts/shared-context/layout.ts";
import { checkRecord, validateDestinationCandidate, type Options } from "./record-migration.ts";
import { assertRecord } from "./record-schema.ts";

const lockfile = fileURLToPath(new URL("../mq.lock", import.meta.url));
export type Destination = { kind: "initiative" | "ticket"; id: string; ref: string; path: string; root: string; sha256: string; source: string; publication: { status: string; commit?: string; remote?: string } };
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
  return { kind, id, ref: record.ref, path: filename, root: target.root!, sha256: digest(source), source, publication: publication(target.root!, filename, source) };
}

export async function destinationOperation(options: Options, operation: string, request: unknown): Promise<Record<string, unknown>> {
  const input = object(request);
  if (!["initiative", "ticket"].includes(String(input.kind)) || typeof input.id !== "string") throw new Error("Select destination kind and id");
  const kind = input.kind as "initiative" | "ticket";
  const id = input.id;
  const alignment = await recordTarget(options, "alignment");
  const configuration = path.join(alignment.path!, "docs/agents/issue-tracker.md");
  await validateStorePath(alignment.root!, path.relative(alignment.root!, configuration));
  const definition = JSON.parse(markdown(["-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]'], await fs.readFile(configuration, "utf8")));
  if (definition.backend !== "local-markdown") throw new Error("Use the configured backend's native destination mapping; no Local Markdown fallback is authorized");
  if (operation === "read") return { ok: true, destination: await readDestination(options, kind, id), changes: null };
  if (!["create", "update"].includes(operation)) throw new Error("Unsupported destination operation");
  const target = await recordTarget(options, kind, id);
  const filename = kind === "initiative" ? path.join(target.path!, "index.md") : target.path!;
  await validateStorePath(target.root!, path.relative(target.root!, filename));
  await fs.mkdir(path.dirname(filename), { recursive: true });
  const lock = await fs.open(`${filename}.lock`, "wx");
  let persisted = false;
  try {
    let source: string;
    let before: Destination | undefined;
    if (operation === "create") {
      const fields = object(input.record);
      assertRecord(fields, kind, { expectedId: id });
      if (fields.schemaVersion !== `tracker-${kind}/v2`) throw new Error("Create requires the current destination schema");
      if (kind === "ticket" && fields.parent !== undefined) throw new Error("Use the coordinated membership owner to create a parented ticket");
      if (typeof input.body !== "string" || !input.body.trim()) throw new Error("Supply the complete destination specification");
      source = `---\n${stringify(fields)}---\n${input.body}`;
    } else {
      before = await readDestination(options, kind, id);
      if (input.expected_sha256 !== before.sha256) throw new Error("Destination changed; read it before updating");
      const fields = JSON.parse(markdown(["-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]'], before.source));
      if (fields.schemaVersion !== `tracker-${kind}/v2`) throw new Error("Legacy destination changes require the normal explicit upgrade procedure");
      const sections = object(input.sections);
      if (!Object.keys(sections).length || Object.entries(sections).some(([heading, text]) => !heading.trim() || /[\r\n]/.test(heading) || ["Tickets", "Comments"].includes(heading) || typeof text !== "string" || !text.trim())) throw new Error("Update named specification sections only; preserve Tickets and Comments");
      source = markdown(["-I", "raw", "-F", "raw", "--argjson", "sections", JSON.stringify(sections), "--argjson", "operation", '"sections"', "--from-file", fileURLToPath(new URL("./record-markdown.mq", import.meta.url))], before.source);
    }
    await validateDestinationCandidate(options, kind, id, source);
    const temporary = `${filename}.${randomUUID()}.tmp`;
    try {
      markdown(["-I", "raw", "-F", "raw", "--no-clobber", "-o", temporary, 'import "github.com/harehare/okf.mq" | .'], source);
      await validateStorePath(target.root!, path.relative(target.root!, filename));
      if (before) {
        if (digest(await fs.readFile(filename, "utf8")) !== before.sha256) throw new Error("Destination changed during update");
        await fs.rename(temporary, filename);
      } else await fs.link(temporary, filename);
      persisted = true;
    } finally { await fs.rm(temporary, { force: true }); }
    const destination = await readDestination(options, kind, id);
    const checked = await checkRecord(options, kind, id);
    return { ok: true, persisted, destination, initiatives: checked.initiatives, tickets: checked.tickets, validation: checked.validation, changes: { fields: { [destination.ref]: { operation } }, dependency_edges_added: [], dependency_edges_removed: [] }, publication: destination.publication };
  } catch (error) {
    if (!persisted) throw error;
    return { ok: false, persisted, references: [kind === "initiative" ? `${target.ref}/index.md` : target.ref], error: error instanceof Error ? error.message : String(error), validation: { status: "failed", details: ["Destination remains persisted; readback or publication failed. No coverage was recorded."] } };
  } finally { await lock.close(); await fs.unlink(`${filename}.lock`); }
}
