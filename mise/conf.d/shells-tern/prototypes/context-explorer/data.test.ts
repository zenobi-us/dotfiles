import { expect, test } from "bun:test";
import type { Metadata } from "./metadata";
import { chmod, mkdir, mkdtemp, rename, rm, stat, symlink, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import type { SharedAgentContext } from "../../../devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib";

type Message = {
  error?: string;
  slug?: string;
  database?: string;
  context?: SharedAgentContext;
  records?: { key: string; id: string; kind: string; title: string; status: string; parent?: string; sequence?: number; relationships: { kind: string; name: string; ref?: string }[]; members: string[]; blockedBy: { id: string; key?: string; issue?: string }[]; blocks: { id: string; key?: string; issue?: string }[] }[];
  preview?: { key: string; text: string; cwd: string; metadata: Metadata };
};
const backend = resolve(import.meta.dir, "data.ts");

async function* messages(stream: ReadableStream<Uint8Array>): AsyncGenerator<Message> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    let end: number;
    while ((end = buffer.indexOf("\n")) !== -1) {
      yield JSON.parse(buffer.slice(0, end)) as Message;
      buffer = buffer.slice(end + 1);
    }
  }
}

test("SQL records stay synchronized across edits, moves, route changes, concurrent readers and cache rebuilds", async () => {
  const temporary = await mkdtemp(resolve(tmpdir(), "tern-context-db-"));
  const project = resolve(temporary, "owner's 😀 project");
  const cache = resolve(temporary, "cache");
  await mkdir(project, { recursive: true });
  const env = { ...process.env, XDG_CACHE_HOME: cache, PATH: process.env.PATH };
  const git = async (args: string[]) => {
    const child = Bun.spawn(["git", ...args], { cwd: project, stdout: "ignore", stderr: "pipe" });
    const error = await new Response(child.stderr).text();
    if (await child.exited !== 0) throw new Error(error);
  };
  const write = async (path: string, text: string) => {
    const file = resolve(project, path);
    await mkdir(resolve(file, ".."), { recursive: true });
    await Bun.write(file, text);
    return file;
  };
  const bin = resolve(temporary, "bin");
  const interrupt = resolve(temporary, "interrupt-next-index");
  const scratch = resolve(project, "scratch.tmp");
  await mkdir(bin);
  const wrapper = resolve(bin, "mq-db");
  await Bun.write(wrapper, `#!${process.execPath}
import { unlink } from "node:fs/promises";
const child = Bun.spawnSync([${JSON.stringify(Bun.which("mq-db"))}, ...process.argv.slice(2)], { stdin: "inherit", stdout: "inherit", stderr: "inherit" });
if (child.exitCode === 0 && process.argv[2] === "index" && await Bun.file(${JSON.stringify(interrupt)}).exists()) {
  await unlink(${JSON.stringify(interrupt)});
  await Bun.write(${JSON.stringify(scratch)}, "Transient non-Markdown activity");
  await unlink(${JSON.stringify(scratch)});
}
process.exit(child.exitCode);
`);
  await chmod(wrapper, 0o755);
  env.PATH = `${bin}:${process.env.PATH}`;
  await git(["init", "--quiet"]);
  await git(["remote", "add", "origin", `https://example.invalid/context-${temporary.split("/").at(-1)}`]);
  await write(".context-routes.toml", `schema = 2\n
[records.alignment]\nadapter = "markdown"\nstore = "repository"\n
[records.tickets]\nadapter = "local-markdown"\nstore = "repository"\n
[records.initiatives]\nadapter = "markdown"\nstore = "repository"\n
[records.workflows]\nadapter = "files"\nstore = "repository"\n
[records.evidence]\nadapter = "files"\nstore = "inherit:workflows"\n
[records.sources]\nadapter = "files"\nstore = "inherit:alignment"\n`);
  const ideaBody = "\n" + [
    "# Portable context",
    "The selected record comes from this project.",
    "## Structured content",
    "- Parent item\n  - Nested **strong** item\n- [x] Completed item",
    "> A quoted explanation.",
    "| Item | Status |\n| --- | --- |\n| Cache | Ready |",
    "```sh\nprintf '%s\\n' 'Do not execute this preview'\n```",
    "[Related document](./guide.md)\n\n![Diagram](./diagram.svg)",
    ...Array.from({ length: 12 }, (_, index) => `Paragraph ${index}: ${"Complete source remains available. ".repeat(12)}`),
    "## End of document\n\nContent after the old paragraph and character limits.",
  ].join("\n\n") + "\n";
  const ideaText = "---\ntype: idea\nid: idea-a\ntitle: Portable context\nstatus: open\ncustom:\n  missing: null\n  empty: \"\"\n  list: []\n  object: {}\n  enabled: false\n  count: 0\n  nested:\n    - text: café 😀\nrelationships:\n  - kind: initiative\n    name: Context navigation\n    ref: tracker/initiatives/navigation/index.md\n  - kind: ticket\n    name: An unresolved ticket\n---\n" + ideaBody;
  const idea = await write("ideas/owner's idea.md", ideaText);
  const initiative = await write("tracker/initiatives/navigation/index.md", "---\nschemaVersion: tracker-initiative/v2\nid: navigation\ntitle: Context navigation\n---\n\n# Context navigation\n");
  const foundation = await write("tracker/initiatives/foundation/index.md", "---\nschemaVersion: tracker-initiative/v2\nid: foundation\ntitle: Foundation\n---\n");
  const bootstrap = await write("tracker/tickets/bootstrap.md", "---\nschemaVersion: tracker-ticket/v2\nid: bootstrap\ntitle: Prepare foundation\nwork_status: completed\nblocked_by: []\nparent: foundation\n---\n");
  const task = await write("tracker/tickets/move.md", "---\nschemaVersion: tracker-ticket/v2\nid: move\ntitle: Move context\nwork_status: unclaimed\nblocked_by: [bootstrap]\nparent: navigation\nsequence: 2\n---\n\n# Move context\n");
  const ship = await write("tracker/tickets/ship.md", "---\nschemaVersion: tracker-ticket/v2\nid: ship\ntitle: Ship context\nwork_status: unclaimed\nblocked_by: [move]\nparent: foundation\n---\n");
  const researchBody = "\n# Index research\n\nA complete research document.\n";
  const research = await write("notes/lookup.markdown", "---\ntype: research\nid: lookup\ntitle: Index research\ntriage: ready\nsequence: 2\n---\n" + researchBody);
  const adrText = "# Keep a disposable cache\n\n---\n\nA body rule is not front matter.\n\n```text\n---\n```\n";
  const adr = await write("docs/adr/0001-cache.md", adrText);
  const overview = await write("docs/adr/index.md", "# Architecture decisions\n");
  const readme = await write("README.md", "# Ordinary project documentation\n");
  await write("node_modules/vendor/record.md", "---\ntype: idea\nid: vendor\ntitle: Not project data\n---\n");
  await symlink(project, resolve(project, "loop"), "dir");
  const worker = Bun.spawn([process.execPath, backend, "watch", project], { cwd: project, env, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  const errors = new Response(worker.stderr).text();
  const iterator = messages(worker.stdout);
  const next = async (predicate: (message: Message) => boolean): Promise<Message> => {
    const deadline = Promise.withResolvers<never>();
    // The watcher runs in another process; this timer only bounds a missing filesystem event.
    const timer = setTimeout(() => deadline.reject(new Error("Context did not synchronize within five seconds.")), 5000);
    try {
      return await Promise.race([
        (async () => {
          for (; ;) {
            const entry = await iterator.next();
            if (entry.done) throw new Error(`Context watcher ended: ${await errors}`);
            if (entry.value.error) throw new Error(entry.value.error);
            if (predicate(entry.value)) return entry.value;
          }
        })(),
        deadline.promise,
      ]);
    } finally { clearTimeout(timer); }
  };
  try {
    const initial = await next(message => message.records !== undefined);
    expect(initial.records!.map(record => [record.id, record.kind]).sort()).toEqual([
      ["0001-cache", "ADR"], ["bootstrap", "TASK"], ["foundation", "INIT"], ["idea-a", "IDEA"], ["lookup", "RESEARCH"], ["move", "TASK"], ["navigation", "INIT"], ["ship", "TASK"],
    ]);
    expect(initial.context).toMatchObject({
      slug: initial.slug, repositoryRoot: project, alignmentRoot: project,
      origin: `https://example.invalid/context-${temporary.split("/").at(-1)}`,
      mode: "repository", storage: "repository",
      routes: { tickets: { adapter: "local-markdown", store: "repository" } },
    });
    expect(initial.context!.routeSource).toContain(".context-routes.toml");
    expect(initial.records!.find(record => record.id === "navigation")).toMatchObject({
      members: [task], status: "todo", blockedBy: [{ id: "move", key: task }], blocks: [],
    });
    expect(initial.records!.find(record => record.id === "foundation")).toMatchObject({
      status: "in-progress", blockedBy: [{ id: "bootstrap", key: bootstrap }, { id: "ship", key: ship }],
    });
    expect(initial.records!.find(record => record.id === "move")!.status).toBe("unclaimed");
    expect(initial.records!.find(record => record.id === "move")).toMatchObject({ parent: "navigation", sequence: 2, relationships: [] });
    expect(initial.records!.find(record => record.id === "idea-a")!.relationships).toEqual([
      { kind: "initiative", name: "Context navigation", ref: "tracker/initiatives/navigation/index.md" },
      { kind: "ticket", name: "An unresolved ticket" },
    ]);
    expect(initial.records!.find(record => record.id === "ship")!.sequence).toBeUndefined();
    expect(initial.records!.find(record => record.id === "lookup")).toMatchObject({ status: "", relationships: [] });
    expect(initial.records!.find(record => record.id === "lookup")!.sequence).toBeUndefined();
    expect(initial.records!.find(record => record.id === "move")!.blockedBy).toEqual([{ id: "bootstrap", key: bootstrap }]);
    expect(initial.records!.find(record => record.id === "move")!.blocks).toEqual([{ id: "ship", key: ship }, { id: "navigation", key: initiative }]);
    expect(initial.records!.find(record => record.id === "bootstrap")!.blockedBy).toEqual([]);
    expect(initial.records!.find(record => record.id === "bootstrap")!.blocks).toEqual([{ id: "move", key: task }, { id: "foundation", key: foundation }]);
    expect(initial.records!.find(record => record.id === "ship")!.blockedBy).toEqual([{ id: "move", key: task }]);
    expect(initial.records!.find(record => record.id === "ship")!.blocks).toEqual([{ id: "foundation", key: foundation }]);
    expect(initial.database).toBe(resolve(cache, "shared-context", `${initial.slug}.db`));
    expect((await stat(initial.database!)).mode & 0o777).toBe(0o600);
    worker.stdin.write(`${JSON.stringify({ preview: idea })}\n`);
    const preview = await next(message => message.preview?.key === idea);
    expect(preview.preview!.text).toBe(ideaBody);
    expect(preview.preview!.cwd).toBe(resolve(project, "ideas"));
    expect(preview.preview!.metadata.source).toBe(ideaText.slice(0, -ideaBody.length));
    const custom = preview.preview!.metadata.properties.find(property => property.name === "custom")!;
    expect(JSON.parse(custom.copy)).toEqual({ missing: null, empty: "", list: [], object: {}, enabled: false, count: 0, nested: [{ text: "café 😀" }] });
    expect(custom.children.find(property => property.name === "missing")!.kind).toBe("null");
    expect(await Bun.file(idea).text()).toBe(ideaText);
    worker.stdin.write(`${JSON.stringify({ preview: research })}\n`);
    expect((await next(message => message.preview?.key === research)).preview!.text).toBe(researchBody);
    worker.stdin.write(`${JSON.stringify({ preview: adr })}\n`);
    const adrPreview = (await next(message => message.preview?.key === adr)).preview!;
    expect(adrPreview.text).toBe(adrText);
    expect(adrPreview.metadata).toEqual({ source: "", properties: [] });
    const unchangedSize = (await stat(initial.database!)).size;
    const snapshots = await Promise.all([0, 1].map(async () => {
      const child = Bun.spawn([process.execPath, backend, "snapshot", project], { env, stdout: "pipe", stderr: "pipe" });
      const [out, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
      expect(error).toBe("");
      expect(code).toBe(0);
      return JSON.parse(out) as Message;
    }));
    for (const snapshot of snapshots) expect(snapshot.records).toEqual(initial.records);
    expect((await stat(initial.database!)).size).toBe(unchangedSize);
    const configuration = await write("docs/agents/context-layout.toml", 'schema = 1\n\n[paths]\nsources = "reference-material"\n');
    await next(message => message.context?.layout?.sources === "reference-material");
    expect((await stat(initial.database!)).size).toBe(unchangedSize);
    const unrelated = await write("scratch.tmp", "Unrelated file activity\n");
    await rename(unrelated, resolve(project, "scratch.log"));
    await unlink(resolve(project, "scratch.log"));
    await unlink(configuration);
    await next(message => message.context?.layout?.sources === "sources");
    expect((await stat(initial.database!)).size).toBe(unchangedSize);
    // Force one warm refresh to reconcile again without another relevant file event.
    await Bun.write(interrupt, "");
    for (const status of ["claimed", "implemented", "merged"]) {
      await write("tracker/tickets/move.md", `---\nschemaVersion: tracker-ticket/v2\nid: move\ntitle: Move context\nwork_status: ${status}\nblocked_by: [bootstrap]\nparent: navigation\nsequence: 2\n---\n`);
      const progressing = await next(message => message.records?.some(record => record.id === "move" && record.status === status) === true);
      expect(progressing.records!.find(record => record.id === "navigation")!.status).toBe("in-progress");
    }
    await write("tracker/tickets/move.md", "---\nschemaVersion: tracker-ticket/v2\nid: move\ntitle: Context moved\nwork_status: completed\nblocked_by: []\nparent: navigation\n---\n");
    const updated = await next(message => message.records?.some(record => record.id === "move" && record.title === "Context moved") === true);
    expect(updated.records!.find(record => record.id === "move")!.status).toBe("completed");
    expect(updated.records!.find(record => record.id === "move")!.sequence).toBeUndefined();
    expect(updated.records!.find(record => record.id === "bootstrap")!.blocks).toEqual([{ id: "foundation", key: foundation }]);
    expect(updated.records!.find(record => record.id === "move")!.blockedBy).toEqual([]);
    expect(updated.records!.find(record => record.id === "navigation")).toMatchObject({
      status: "completed", blockedBy: [{ id: "move", key: task }],
    });
    expect(updated.records!.find(record => record.id === "move")!.blocks).toEqual([{ id: "ship", key: ship }, { id: "navigation", key: initiative }]);
    expect(await Bun.file(initiative).text()).toBe("---\nschemaVersion: tracker-initiative/v2\nid: navigation\ntitle: Context navigation\n---\n\n# Context navigation\n");
    const added = await write("new-folder/nested/second.md", "---\ntype: idea\nid: second\ntitle: A newly created idea\nrelationships:\n  - kind: ticket\n    name: Ship context\n    ref: tracker/tickets/ship.md\n---\n");
    const withSecond = await next(message => message.records?.some(record => record.id === "second") === true);
    expect(withSecond.records!.find(record => record.id === "second")!.relationships).toEqual([
      { kind: "ticket", name: "Ship context", ref: "tracker/tickets/ship.md" },
    ]);
    expect(withSecond.records!.find(record => record.id === "idea-a")!.relationships).toEqual(initial.records!.find(record => record.id === "idea-a")!.relationships);
    const moved = resolve(project, "moved-folder/nested/second.md");
    await rename(resolve(project, "new-folder"), resolve(project, "moved-folder"));
    const movedSnapshot = await next(message => message.records?.some(record => record.key === moved) === true);
    expect(movedSnapshot.records!.some(record => record.key === added)).toBe(false);
    await unlink(moved);
    const removed = await next(message => message.records?.length === 8);
    expect(removed.records!.some(record => record.id === "second")).toBe(false);
    await unlink(initial.database!);
    const rebuilt = await next(message => message.database === initial.database);
    expect(rebuilt.records).toEqual(updated.records);
    expect(await Bun.file(initial.database!).exists()).toBe(true);
    const duplicate = await write("tracker/tickets/move-shadow.md", "---\ntype: task\nid: move\ntitle: Legacy duplicate\nblocked_by: []\n---\n");
    const ambiguous = await next(message => message.records?.find(record => record.id === "ship")?.blockedBy[0]?.issue === "ambiguous");
    expect(ambiguous.records!.find(record => record.id === "ship")!.blockedBy).toEqual([{ id: "move", issue: "ambiguous" }]);
    expect(ambiguous.records!.find(record => record.key === task)!.blocks).toEqual([{ id: "navigation", key: initiative }]);
    await unlink(duplicate);
    const resolved = await next(message => message.records?.find(record => record.id === "ship")?.blockedBy[0]?.key === task);
    expect(resolved.records!.find(record => record.id === "ship")!.blockedBy).toEqual([{ id: "move", key: task }]);
    await unlink(task);
    const missing = await next(message => message.records?.find(record => record.id === "ship")?.blockedBy[0]?.issue === "missing");
    expect(missing.records!.find(record => record.id === "ship")!.blockedBy).toEqual([{ id: "move", issue: "missing" }]);
    expect(missing.records!.find(record => record.id === "navigation")).toMatchObject({ status: "todo", members: [], blockedBy: [] });
    await Promise.all([idea, initiative, foundation, bootstrap, ship, research, adr, overview, readme].map(path => unlink(path)));
    const empty = await next(message => message.records?.length === 0);
    expect(empty.records).toEqual([]);
    worker.stdin.end();
    expect(await worker.exited).toBe(0);
  } finally {
    worker.kill();
    await worker.exited;
    await iterator.return(undefined);
    await rm(temporary, { recursive: true, force: true });
  }
}, 20000);

test("repository routing changes refresh viewers whose source stores are all external", async () => {
  const temporary = await mkdtemp(resolve(tmpdir(), "tern-context-routes-"));
  const project = resolve(temporary, "project");
  const home = resolve(temporary, "home");
  const storage = resolve(temporary, "shared");
  await Promise.all([mkdir(project), mkdir(resolve(home, ".config/shared-agent-context"), { recursive: true })]);
  await Bun.write(resolve(home, ".config/shared-agent-context/config.json"), JSON.stringify({ storage_path: storage }));
  const env = {
    ...process.env, HOME: home, XDG_CACHE_HOME: resolve(temporary, "cache"),
    BUN_INSTALL_CACHE_DIR: process.env.BUN_INSTALL_CACHE_DIR || resolve(process.env.HOME!, ".bun/install/cache"),
  };
  const invoke = async (argv: string[]): Promise<string> => {
    const child = Bun.spawn(argv, { cwd: project, env, stdout: "pipe", stderr: "pipe" });
    const [out, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code !== 0) throw new Error(error || out);
    return out;
  };
  let worker: Bun.Subprocess | undefined;
  try {
    await invoke(["git", "init", "--quiet"]);
    await invoke(["git", "remote", "add", "origin", "https://example.invalid/external-context-routes"]);
    const identity = JSON.parse(await invoke([process.execPath, backend, "identity", project])) as { slug: string };
    const shared = resolve(storage, identity.slug);
    await mkdir(resolve(shared, "ideas"), { recursive: true });
    await Bun.write(resolve(shared, "ideas/external.md"), "---\ntype: idea\nid: external\ntitle: External idea\n---\n");
    await Bun.write(resolve(project, "local.md"), "---\ntype: idea\nid: local\ntitle: Local idea\n---\n");
    const routes = (store: string) => "schema = 2\n" + ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"].map(kind =>
      `\n[records.${kind}]\nadapter = "${kind === "tickets" ? "local-markdown" : ["alignment", "initiatives"].includes(kind) ? "markdown" : "files"}"\nstore = "${store}"\n`).join("");
    const manifest = resolve(project, ".context-routes.toml");
    await Bun.write(manifest, routes("shared"));
    const child = Bun.spawn([process.execPath, backend, "watch", project], { cwd: project, env, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
    worker = child;
    const errors = new Response(child.stderr).text();
    const iterator = messages(child.stdout);
    const next = async (predicate: (message: Message) => boolean): Promise<Message> => {
      const deadline = Promise.withResolvers<never>();
      // The watcher runs in another process; bound a missing event without delaying success.
      const timer = setTimeout(() => deadline.reject(new Error("Missing snapshot after source or route change")), 5000);
      try {
        return await Promise.race([
          (async () => {
            for (; ;) {
              const entry = await iterator.next();
              if (entry.done) throw new Error(`Context watcher ended: ${await errors}`);
              if (entry.value.error) throw new Error(entry.value.error);
              if (predicate(entry.value)) return entry.value;
            }
          })(),
          deadline.promise,
        ]);
      } finally { clearTimeout(timer); }
    };
    expect((await next(message => message.records?.some(record => record.id === "external") === true)).records!.some(record => record.id === "local")).toBe(false);
    const moved = `${shared}.moved`;
    await rename(shared, moved);
    expect((await next(message => message.records?.length === 0)).records).toEqual([]);
    await rename(moved, shared);
    await next(message => message.records?.some(record => record.id === "external") === true);
    await rm(shared, { recursive: true });
    expect((await next(message => message.records?.length === 0)).records).toEqual([]);
    await mkdir(resolve(shared, "ideas"), { recursive: true });
    await Bun.write(resolve(shared, "ideas/external.md"), "---\ntype: idea\nid: external\ntitle: External idea\n---\n");
    await next(message => message.records?.some(record => record.id === "external") === true);
    await Bun.write(manifest, routes("repository"));
    const local = await next(message => message.records?.some(record => record.id === "local") === true);
    expect(local.context!.alignmentRoot).toBe(project);
    expect(local.records!.some(record => record.id === "external")).toBe(false);
    child.stdin.end();
    expect(await child.exited).toBe(0);
  } finally {
    worker?.kill();
    if (worker) await worker.exited;
    await rm(temporary, { recursive: true, force: true });
  }
}, 12000);

test("repository identity follows origin across directories without building a context database", async () => {
  const temporary = await mkdtemp(resolve(tmpdir(), "tern-context-identity-"));
  const first = resolve(temporary, "first 😀");
  const nested = resolve(first, "nested");
  const second = resolve(temporary, "second");
  const outside = resolve(temporary, "outside");
  const cache = resolve(temporary, "cache");
  await Promise.all([nested, second, outside].map(path => mkdir(path, { recursive: true })));
  const invoke = async (argv: string[], cwd: string) => {
    const child = Bun.spawn(argv, { cwd, env: { ...process.env, XDG_CACHE_HOME: cache }, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    expect(stderr).toBe("");
    expect(code).toBe(0);
    return stdout;
  };
  const identity = async (cwd: string): Promise<{ slug: string | null }> =>
    JSON.parse(await invoke([process.execPath, backend, "identity", cwd], cwd)) as { slug: string | null };
  try {
    await invoke(["git", "init", "--quiet"], first);
    await invoke(["git", "init", "--quiet"], second);
    expect(await identity(outside)).toEqual({ slug: null });
    expect(await identity(first)).toEqual({ slug: null });
    await invoke(["git", "remote", "add", "origin", "https://example.invalid/team/first.git"], first);
    await invoke(["git", "remote", "add", "origin", "https://example.invalid/team/second.git"], second);
    const firstIdentity = await identity(first);
    const secondIdentity = await identity(second);
    expect(firstIdentity.slug).toContain("first");
    expect(secondIdentity.slug).toContain("second");
    expect(secondIdentity).not.toEqual(firstIdentity);
    expect(await identity(nested)).toEqual(firstIdentity);
    await invoke(["git", "remote", "set-url", "origin", "https://example.invalid/team/first.git"], second);
    expect(await identity(second)).toEqual(firstIdentity);
    for (const { slug } of [firstIdentity, secondIdentity]) {
      await expect(stat(resolve(cache, "shared-context", `${slug}.db`))).rejects.toMatchObject({ code: "ENOENT" });
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
