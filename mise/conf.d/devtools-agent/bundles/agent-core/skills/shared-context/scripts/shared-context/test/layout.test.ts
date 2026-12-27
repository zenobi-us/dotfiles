import { afterEach, expect, test } from "bun:test";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildContextIndex, initializeRepositoryContext, initializeSharedContext, migrateContextRoute, resolveContextPath,
  resolveContextRecord, resolveSharedContext, slugifyGitRemote } from "../lib";
import type { Exec } from "../lib";

const directories: string[] = [];
const origin = "https://github.com/Owner/Layout.git";
const exec: Exec = async (command, args) => {
  const result = Bun.spawnSync([command, ...args], { stdout: "pipe", stderr: "pipe" });
  return { stdout: Buffer.from(result.stdout).toString(), code: result.exitCode };
};
afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => fs.rm(directory, { recursive: true, force: true })));
});

async function fixture(layout = 'schema = 1\n[paths]\ntracker = "docs/tracker"\nsources = "docs/sources"\n') {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "context-layout-"));
  directories.push(sandbox);
  const repo = path.join(sandbox, "repo");
  const base = path.join(sandbox, "shared");
  await fs.mkdir(path.join(repo, "docs/agents"), { recursive: true });
  for (const args of [["init", repo], ["-C", repo, "remote", "add", "origin", origin]]) {
    const result = await exec("git", args);
    if (result.code !== 0) throw new Error("Cannot prepare Git fixture");
  }
  await fs.writeFile(path.join(repo, "docs/agents/context-layout.toml"), layout);
  return { sandbox, repo, base, shared: path.join(base, slugifyGitRemote(origin)) };
}

async function routes(shared: string, stores: { alignment?: string; tickets?: string; initiatives?: string; sources?: string; workflows?: string; evidence?: string } = {}) {
  await fs.mkdir(shared, { recursive: true });
  const lines = ["schema = 2"];
  for (const kind of ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"] as const) {
    const adapter = kind === "tickets" ? "local-markdown" : kind === "alignment" || kind === "initiatives" ? "markdown" : "files";
    const store = stores[kind as keyof typeof stores] ?? "repository";
    lines.push(`[records.${kind}]`, `adapter = "${adapter}"`, `store = "${store}"`);
  }
  await fs.writeFile(path.join(shared, ".context-routes.toml"), lines.join("\n"));
}

test("layout resolves collection roots, files, refs, unchanged workflows and indexed source content", async () => {
  const { repo, base } = await fixture();
  const context = (await resolveSharedContext(exec, repo, base))!;
  for (const [kind, relative] of [["tracker", "docs/tracker"], ["tickets", "docs/tracker/tickets"],
    ["initiatives", "docs/tracker/initiatives"], ["sources", "docs/sources"]] as const) {
    expect(await resolveContextRecord(context, { kind })).toMatchObject({ kind, root: repo, path: path.join(repo, relative), ref: relative, store: "repository" });
  }
  expect(await resolveContextPath(context, { kind: "tracker" })).toBe(path.join(repo, "docs/tracker"));
  expect((await resolveContextRecord(context, { kind: "ticket", id: "TASK-1" })).path).toBe(path.join(repo, "docs/tracker/tickets/TASK-1.md"));
  expect((await resolveContextRecord(context, { kind: "initiative", id: "launch" })).path).toBe(path.join(repo, "docs/tracker/initiatives/launch"));
  expect((await resolveContextRecord(context, { kind: "workflow", id: "launch" })).path).toBe(path.join(repo, "workflows/launch"));
  const source = await resolveContextRecord(context, { kind: "source", ticket: "TASK-1", source: "web" });
  expect(source.path).toBe(path.join(repo, "docs/sources/tickets/TASK-1/web"));
  await fs.mkdir(source.path!, { recursive: true });
  await fs.writeFile(path.join(source.path!, "page.md"), '---\nsource: web\ntitle: Actual page\nurl: https://example.com/page\n---\nBody\n');
  const index = await buildContextIndex(source.path!, { root: source.root });
  expect(index.entries).toEqual([{ file: "page.md", title: "Actual page", url: "https://example.com/page" }]);
  expect(await fs.readFile(index.path, "utf8")).toContain("[page.md](page.md)");
  expect((await resolveContextRecord(context, { kind: "source", library: true, source: "document" })).path).toBe(path.join(repo, "docs/sources/library/document"));
});

for (const store of ["repository", "shared"] as const) test(`exploration locations follow custom layout and idea store: ${store}`, async () => {
  const { repo, base, shared, sandbox } = await fixture();
  await routes(shared, { initiatives: store });
  const context = (await resolveSharedContext(exec, repo, base))!;
  const root = store === "shared" ? shared : repo;
  const ref = `${store === "shared" ? "shared://" : ""}docs/tracker/explorations/note`;
  expect(await resolveContextRecord(context, { kind: "explorations", idea: "note" })).toMatchObject({ schemaVersion: "shared-context-resolution/v1", kind: "explorations", store, root, path: path.join(root, "docs/tracker/explorations/note"), ref });
  expect(await resolveContextRecord(context, { kind: "exploration", idea: "note", id: "research-1" })).toMatchObject({ schemaVersion: "shared-context-resolution/v1", kind: "exploration", path: path.join(root, "docs/tracker/explorations/note/research-1.md"), ref: `${ref}/research-1.md`, publication: store === "shared" ? "push-if-remote" : "repository" });
  for (const invalid of ["../outside", "/absolute", "nested/id", "x\\y", ""]) {
    await expect(resolveContextRecord(context, { kind: "exploration", idea: invalid, id: "research-1" })).rejects.toThrow();
    await expect(resolveContextRecord(context, { kind: "exploration", idea: "note", id: invalid })).rejects.toThrow();
  }
  const outside = path.join(sandbox, "outside");
  await fs.mkdir(outside);
  await fs.mkdir(path.join(root, "docs/tracker"), { recursive: true });
  await fs.symlink(outside, path.join(root, "docs/tracker/explorations"));
  await expect(resolveContextRecord(context, { kind: "explorations", idea: "note" })).rejects.toThrow("symlink");
  await expect(resolveContextRecord(context, { kind: "exploration", idea: "note", id: "research-1" })).rejects.toThrow("symlink");
  expect(await fs.readdir(outside)).toEqual([]);
});

test("explicit local tracker roots override layout defaults independently", async () => {
  const { repo, base } = await fixture();
  await fs.writeFile(path.join(repo, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\nissue-root: 'records/issues'\ninitiative-root: records/plans\n---\n");
  const context = (await resolveSharedContext(exec, repo, base))!;
  expect((await resolveContextRecord(context, { kind: "tickets" })).path).toBe(path.join(repo, "records/issues"));
  expect((await resolveContextRecord(context, { kind: "ticket", id: "TASK-1" })).path).toBe(path.join(repo, "records/issues/TASK-1.md"));
  expect((await resolveContextRecord(context, { kind: "initiatives" })).path).toBe(path.join(repo, "records/plans"));
  expect((await resolveContextRecord(context, { kind: "initiative", id: "launch" })).path).toBe(path.join(repo, "records/plans/launch"));
  expect((await resolveContextRecord(context, { kind: "tracker" })).path).toBe(path.join(repo, "docs/tracker"));
});

for (const layout of ["schema = 2", 'schema = 1\nunknown = true', 'schema = 1\n[paths]\nworkflows = "docs/workflows"',
  'schema = 1\npaths = "docs"', 'schema = 1\n[paths]\ntracker = 42', 'schema = 1\n[paths]\ntracker = ""',
  'schema = 1\n[paths]\ntracker = "/tmp/tracker"', 'schema = 1\n[paths]\nsources = "../sources"',
  'schema = 1\n[paths]\ntracker = "docs/../tracker"', 'schema = 1\n[paths]\ntracker = [',
  'schema = 1\n[paths]\ntracker = "C:/tracker"']) {
  test(`invalid layout fails closed: ${JSON.stringify(layout)}`, async () => {
    const { repo, base } = await fixture(layout);
    await expect(resolveSharedContext(exec, repo, base)).rejects.toThrow();
  });
}

for (const field of ["issue-root", "initiative-root"]) {
  test(`invalid explicit ${field} fails closed`, async () => {
    const { repo, base } = await fixture();
    await fs.writeFile(path.join(repo, "docs/agents/issue-tracker.md"), `---\nbackend: local-markdown\n${field}: ../outside\n---\n`);
    await expect(resolveSharedContext(exec, repo, base)).rejects.toThrow("relative directory");
  });
}

test("configured and subsequently introduced symlink escapes are rejected", async () => {
  const { sandbox, repo, base } = await fixture();
  const outside = path.join(sandbox, "outside");
  await fs.mkdir(outside);
  await fs.symlink(outside, path.join(repo, "docs/sources"));
  await expect(resolveSharedContext(exec, repo, base)).rejects.toThrow("symlink");
  await fs.unlink(path.join(repo, "docs/sources"));
  const context = (await resolveSharedContext(exec, repo, base))!;
  await fs.symlink(path.join(outside, "missing"), path.join(repo, "docs/tracker"));
  await expect(resolveContextRecord(context, { kind: "ticket", id: "TASK-1" })).rejects.toThrow("symlink");
});

test("symlinked configuration never silently falls back", async () => {
  const { repo, base, sandbox } = await fixture();
  await fs.unlink(path.join(repo, "docs/agents/context-layout.toml"));
  await fs.symlink(path.join(sandbox, "missing.toml"), path.join(repo, "docs/agents/context-layout.toml"));
  await expect(resolveSharedContext(exec, repo, base)).rejects.toThrow("symlink");
});

test("mixed routes interpret layout against selected stores and retain configured data through migrations", async () => {
  const { repo, base, shared } = await fixture();
  await fs.writeFile(path.join(repo, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\nissue-root: docs/issues\ninitiative-root: docs/plans\n---\n");
  for (const [relative, content] of [["docs/issues/TASK-1.md", "ticket"], ["docs/plans/launch/index.md", "plan"], ["docs/sources/library/web/page.md", "source"]]) {
    await fs.mkdir(path.dirname(path.join(repo, relative)), { recursive: true });
    await fs.writeFile(path.join(repo, relative), content);
  }
  let context = (await resolveSharedContext(exec, repo, base))!;
  for (const kind of ["tickets", "initiatives", "sources"] as const) {
    await migrateContextRoute(context, kind, "shared");
    context = (await resolveSharedContext(exec, repo, base))!;
  }
  expect(context.alignmentRoot).toBe(repo);
  expect((await resolveContextRecord(context, { kind: "ticket", id: "TASK-1" })).path).toBe(path.join(shared, "docs/issues/TASK-1.md"));
  expect(await fs.readFile(path.join(shared, "docs/issues/TASK-1.md"), "utf8")).toBe("ticket");
  expect(await fs.readFile(path.join(shared, "docs/plans/launch/index.md"), "utf8")).toBe("plan");
  expect(await fs.readFile(path.join(shared, "docs/sources/library/web/page.md"), "utf8")).toBe("source");
  await migrateContextRoute(context, "alignment", "shared");
  context = (await resolveSharedContext(exec, repo, base))!;
  expect(context.alignmentRoot).toBe(shared);
  expect((await resolveContextRecord(context, { kind: "sources" })).path).toBe(path.join(shared, "docs/sources"));
  await fs.writeFile(path.join(repo, "docs/agents/context-layout.toml"), "schema = 999");
  expect((await resolveSharedContext(exec, repo, base))!.layout!.tracker).toBe("docs/tracker");
});

test("initialization carries layout and explicit roots to the new active alignment root", async () => {
  const { repo, base, shared } = await fixture();
  await fs.writeFile(path.join(repo, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\nissue-root: records/issues\n---\n");
  await initializeSharedContext((await resolveSharedContext(exec, repo, base))!);
  const context = (await resolveSharedContext(exec, repo, base))!;
  expect(context.alignmentRoot).toBe(shared);
  expect((await resolveContextRecord(context, { kind: "tickets" })).path).toBe(path.join(shared, "records/issues"));
  expect((await resolveContextRecord(context, { kind: "sources" })).path).toBe(path.join(shared, "docs/sources"));
});

test("linked worktrees share origin routes but load repository layout from their own active root", async () => {
  const { sandbox, repo, base, shared } = await fixture();
  for (const args of [["-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-m", "fixture"],
    ["-C", repo, "worktree", "add", "-b", "linked", path.join(sandbox, "linked")]]) {
    if ((await exec("git", args)).code !== 0) throw new Error("Cannot prepare linked worktree");
  }
  const linked = path.join(sandbox, "linked");
  await fs.mkdir(path.join(linked, "docs/agents"), { recursive: true });
  await fs.writeFile(path.join(linked, "docs/agents/context-layout.toml"), 'schema = 1\n[paths]\ntracker = "linked/tracker"\nsources = "linked/sources"\n');
  await routes(shared, { tickets: "shared", sources: "shared" });
  await fs.writeFile(path.join(repo, "docs/agents/worktree.toml"), "main policy");
  await fs.writeFile(path.join(linked, "docs/agents/worktree.toml"), "linked policy");
  const context = (await resolveSharedContext(exec, linked, base))!;
  expect(context.repositoryRoot).toBe(linked);
  expect(context.candidateSharedRoot).toBe(shared);
  expect((await resolveContextRecord(context, { kind: "tickets" })).path).toBe(path.join(shared, "linked/tracker/tickets"));
  expect((await resolveContextRecord(context, { kind: "initiatives" })).path).toBe(path.join(linked, "linked/tracker/initiatives"));
  const policy = await resolveContextRecord(context, { kind: "worktree-config" });
  expect(policy.path).toBe(path.join(linked, "docs/agents/worktree.toml"));
  const fromOtherCwd: Exec = async (command, args) => {
    const result = Bun.spawnSync([command, ...args], { cwd: repo, stdout: "pipe", stderr: "pipe" });
    return { stdout: Buffer.from(result.stdout).toString(), code: result.exitCode };
  };
  const prepared = (await resolveSharedContext(fromOtherCwd, linked, base))!;
  expect(await resolveContextRecord(prepared, { kind: "worktree-config" })).toEqual(policy);
  expect(await fs.readFile(policy.path!, "utf8")).toBe("linked policy");
});

test("absent layout preserves default collection paths", async () => {
  const { repo, base } = await fixture();
  await fs.unlink(path.join(repo, "docs/agents/context-layout.toml"));
  const context = (await resolveSharedContext(exec, repo, base))!;
  for (const [kind, relative] of [["tracker", "tracker"], ["tickets", "tracker/tickets"], ["initiatives", "tracker/initiatives"], ["sources", "sources"]] as const) {
    expect((await resolveContextRecord(context, { kind })).path).toBe(path.join(repo, relative));
  }
});

test("migration refuses configured destination symlink escapes before copying files", async () => {
  const { sandbox, repo, base, shared } = await fixture();
  await fs.mkdir(path.join(repo, "docs/tracker/tickets"), { recursive: true });
  await fs.writeFile(path.join(repo, "docs/tracker/tickets/TASK-1.md"), "ticket");
  const context = (await resolveSharedContext(exec, repo, base))!;
  await fs.mkdir(path.join(shared, "docs"), { recursive: true });
  const outside = path.join(sandbox, "outside");
  await fs.mkdir(outside);
  await fs.symlink(outside, path.join(shared, "docs/tracker"));
  await expect(migrateContextRoute(context, "tickets", "shared")).rejects.toThrow("symlink");
  expect(await fs.readdir(outside)).toEqual([]);
  await expect(fs.stat(path.join(shared, ".context-routes.toml"))).rejects.toMatchObject({ code: "ENOENT" });
});

test("collection selectors expose typed CLI records without changing machine configuration", async () => {
  const { sandbox, repo, base } = await fixture();
  const home = path.join(sandbox, "home");
  await fs.mkdir(path.join(home, ".config/shared-agent-context"), { recursive: true });
  await fs.writeFile(path.join(home, ".config/shared-agent-context/config.json"), JSON.stringify({ storage_path: base }));
  for (const [kind, relative] of [["tracker", "docs/tracker"], ["tickets", "docs/tracker/tickets"],
    ["initiatives", "docs/tracker/initiatives"], ["sources", "docs/sources"], ["worktree-config", "docs/agents/worktree.toml"]] as const) {
    const result = Bun.spawnSync([process.execPath, path.join(import.meta.dir, "../cli.ts"), "resolve", kind, "--json"], {
      cwd: repo, env: { ...process.env, HOME: home }, stdout: "pipe", stderr: "pipe",
    });
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(Buffer.from(result.stdout).toString())).toMatchObject({
      kind, path: path.join(repo, relative), root: repo, store: "repository", ref: relative,
    });
  }
});

async function snapshot(directory: string): Promise<Array<[string, string]>> {
  const entries = await fs.readdir(directory, { recursive: true, withFileTypes: true });
  return Promise.all(entries.map(async (entry): Promise<[string, string]> => {
    const file = path.join(entry.parentPath, entry.name);
    return [path.relative(directory, file), entry.isDirectory() ? "directory"
      : entry.isSymbolicLink() ? `link:${await fs.readlink(file)}` : (await fs.readFile(file)).toString("base64")];
  })).then((files) => files.sort(([a], [b]) => a.localeCompare(b)));
}

for (const alignment of ["repository", "shared"] as const) {
  for (const other of ["repository", "shared"] as const) {
    test(`worktree policy follows ${alignment} alignment with ${other} independent routes without writes`, async () => {
      const { sandbox, repo, base, shared } = await fixture();
      await routes(shared, { alignment, tickets: other, initiatives: other, sources: other, workflows: other, evidence: other });
      const before = await snapshot(sandbox);
      const context = (await resolveSharedContext(exec, repo, base))!;
      const root = alignment === "repository" ? repo : shared;
      const record = await resolveContextRecord(context, { kind: "worktree-config" });
      expect(record).toEqual({
        schemaVersion: "shared-context-resolution/v1", kind: "worktree-config", adapter: "markdown",
        store: alignment, root, path: path.join(root, "docs/agents/worktree.toml"),
        ref: `${alignment === "shared" ? "shared://" : ""}docs/agents/worktree.toml`,
        publication: alignment === "shared" ? "push-if-remote" : "repository",
      });
      expect(await snapshot(sandbox)).toEqual(before);
      expect(Object.keys(context.routes).sort()).toEqual(["alignment", "evidence", "initiatives", "sources", "tickets", "workflows"]);
    });
  }
}

test("absent shared store remains absent after policy resolution", async () => {
  const { sandbox, repo, base, shared } = await fixture();
  await fs.unlink(path.join(repo, "docs/agents/context-layout.toml"));
  await routes(repo, { alignment: "shared" });
  const before = await snapshot(sandbox);
  const context = (await resolveSharedContext(exec, repo, base))!;
  expect((await resolveContextRecord(context, { kind: "worktree-config" })).path).toBe(path.join(shared, "docs/agents/worktree.toml"));
  expect(await snapshot(sandbox)).toEqual(before);
});

for (const target of ["outside", "dangling", "parent-outside", "parent-dangling"] as const) {
  test(`policy ${target} symlink rejects resolution, init and migration before mutation`, async () => {
    const { sandbox, repo, base, shared } = await fixture();
    const context = (await resolveSharedContext(exec, repo, base))!;
    const outside = path.join(sandbox, "outside");
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, "policy.toml"), "external policy");
    const linkTarget = path.join(outside, target.includes("dangling") ? "missing" : target.startsWith("parent") ? "." : "policy.toml");
    if (target.startsWith("parent")) {
      await fs.rm(path.join(repo, "docs/agents"), { recursive: true });
      await fs.symlink(linkTarget, path.join(repo, "docs/agents"));
    } else await fs.symlink(linkTarget, path.join(repo, "docs/agents/worktree.toml"));
    const before = await snapshot(sandbox);
    await expect(resolveContextRecord(context, { kind: "worktree-config" })).rejects.toThrow("symlink");
    await expect(initializeSharedContext(context)).rejects.toThrow("symlink");
    await expect(migrateContextRoute(context, "alignment", "shared")).rejects.toThrow("symlink");
    expect(await snapshot(sandbox)).toEqual(before);
    await expect(fs.stat(shared)).rejects.toMatchObject({ code: "ENOENT" });
  });
}

test("initialization preserves authored policy in both stores and rejects conflicts before writes", async () => {
  const { sandbox, repo, base, shared } = await fixture();
  const relative = "docs/agents/worktree.toml";
  const authored = "# authored\nunparsed = [\n";
  await fs.writeFile(path.join(repo, relative), authored);
  const context = (await resolveSharedContext(exec, repo, base))!;
  await initializeRepositoryContext(context);
  expect(await fs.readFile(path.join(repo, relative), "utf8")).toBe(authored);
  await fs.mkdir(path.join(shared, "docs/agents"), { recursive: true });
  await fs.writeFile(path.join(shared, relative), "other authored policy");
  const before = await snapshot(sandbox);
  await expect(initializeSharedContext(context)).rejects.toThrow("Initialization target differs");
  expect(await snapshot(sandbox)).toEqual(before);
  await fs.writeFile(path.join(shared, relative), authored);
  await initializeSharedContext(context);
  expect(await fs.readFile(path.join(shared, relative), "utf8")).toBe(authored);
  await initializeSharedContext((await resolveSharedContext(exec, repo, base))!);
  expect(await fs.readFile(path.join(shared, relative), "utf8")).toBe(authored);
});

test("initialization copies authored policy without parsing or changing source", async () => {
  const { repo, base, shared } = await fixture();
  const relative = "docs/agents/worktree.toml";
  const authored = "# keep bytes\nnot policy syntax\n";
  await fs.writeFile(path.join(repo, relative), authored);
  await initializeSharedContext((await resolveSharedContext(exec, repo, base))!);
  expect(await fs.readFile(path.join(repo, relative), "utf8")).toBe(authored);
  expect(await fs.readFile(path.join(shared, relative), "utf8")).toBe(authored);
});

for (const destination of ["conflict", "escape", "dangling"] as const) {
  test(`alignment migration rejects policy destination ${destination} before route or file mutation`, async () => {
    const { sandbox, repo, base, shared } = await fixture();
    await fs.writeFile(path.join(repo, "docs/agents/worktree.toml"), "source policy");
    await routes(shared);
    const context = (await resolveSharedContext(exec, repo, base))!;
    await fs.mkdir(path.join(shared, "docs/agents"), { recursive: true });
    const target = path.join(shared, "docs/agents/worktree.toml");
    if (destination === "conflict") await fs.writeFile(target, "destination policy");
    else {
      const outside = path.join(sandbox, "outside.toml");
      if (destination === "escape") await fs.writeFile(outside, "outside policy");
      await fs.symlink(outside, target);
    }
    const before = await snapshot(sandbox);
    await expect(migrateContextRoute(context, "alignment", "shared")).rejects.toThrow(destination === "conflict" ? "Migration target differs" : "symlink");
    await expect(initializeSharedContext(context)).rejects.toThrow(destination === "conflict" ? "Initialization target differs" : "symlink");
    expect(await snapshot(sandbox)).toEqual(before);
  });
}

test("alignment migration carries policy both ways, including contained policy symlinks", async () => {
  const { repo, base, shared } = await fixture();
  const relative = "docs/agents/worktree.toml";
  await fs.writeFile(path.join(repo, "docs/agents/authored.toml"), "# authored policy\n");
  await fs.symlink("authored.toml", path.join(repo, relative));
  await migrateContextRoute((await resolveSharedContext(exec, repo, base))!, "alignment", "shared");
  let context = (await resolveSharedContext(exec, repo, base))!;
  expect((await resolveContextRecord(context, { kind: "worktree-config" })).store).toBe("shared");
  expect(await fs.readFile(path.join(shared, relative), "utf8")).toBe("# authored policy\n");
  await fs.unlink(path.join(repo, relative));
  await migrateContextRoute(context, "alignment", "repository");
  context = (await resolveSharedContext(exec, repo, base))!;
  expect((await resolveContextRecord(context, { kind: "worktree-config" })).path).toBe(path.join(repo, relative));
  expect(await fs.readFile(path.join(repo, relative), "utf8")).toBe("# authored policy\n");
});
