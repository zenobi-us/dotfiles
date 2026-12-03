// Exercise actual setup/reopen boundaries with isolated workspaces and byte snapshots.
import { test, expect } from "bun:test";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const router = new URL("router.ts", import.meta.url).pathname;

async function snapshot(root: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      result[entry.name + "/"] = "directory";
      for (const [key, value] of Object.entries(await snapshot(path))) result[entry.name + "/" + key] = value;
    }
    else result[entry.name] = (await readFile(path)).toString("base64");
  }
  return result;
}
function run(command: string, root: string, extra: string[] = []) {
  return Bun.spawnSync(["mise", "exec", "--", "bun", router, command, root, root, ...extra], { stdout: "pipe", stderr: "pipe" });
}
const common = "id: place.harbor\ntype: place\nname: Harbor\nstatus: active\ncanon: original\nera: red\nextension: 999999999999999999999999999999\n";

test("setup creates anchors; reopen and repeated setup preserve authored bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "narrative-workspace-"));
  try {
    expect(run("setup", root).exitCode).toBe(0);
    await writeFile(join(root, "docs/agents/narrative-domain.md"), "Authored domain\r\nUnknown metadata stays here.\r\n");
    await writeFile(join(root, "docs/agents/narrative-workflow.md"), "Authored workflow\n");
    await writeFile(join(root, "AGENTS.md"), "Custom instructions\n");
    await writeFile(join(root, "world/places/harbor.md"), `---\n${common}---\n# Harbor\n`);
    const before = await snapshot(root);
    expect(run("reopen", root).exitCode).toBe(0);
    expect(await snapshot(root)).toEqual(before);
    expect(run("setup", root).exitCode).toBe(0);
    expect(await snapshot(root)).toEqual(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("current common and every accepted specialist historical/current reader preserve bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "narrative-readers-"));
  try {
    await mkdir(join(root, "world/places"), { recursive: true });
    await writeFile(join(root, "world/places/common.md"), `---\nschemaVersion: narrative-facet/v1\n${common}---\nBody\n`);
    for (const owner of ["character", "faction"]) {
      await mkdir(join(root, owner === "character" ? "characters" : "world/factions"), { recursive: true });
      for (const version of [1, 2]) {
        const identity = version === 2 ? `schemaVersion: ${owner}-record/v2\n` : "";
        await writeFile(join(root, owner === "character" ? "characters" : "world/factions", `${version}.md`), `---\n${identity}id: ${owner}.example-${version}\nkind: ${owner}\nname: Example\nstatus: draft\ncanon: original\nera: red\nextension: 999999999999999999999999999999\n---\nAuthored body\n`);
      }
    }
    const before = await snapshot(root);
    const result = run("reopen", root);
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout.toString()).facets.map((facet: { contract: string }) => facet.contract).sort()).toEqual(["character-record/v1", "character-record/v2", "faction-record/v1", "faction-record/v2", "narrative-facet/v1"]);
    expect(await snapshot(root)).toEqual(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("unknown identity, conflicting identity, malformed metadata and unsafe conversion refuse before setup writes", async () => {
  const root = await mkdtemp(join(tmpdir(), "narrative-refusal-"));
  try {
    await mkdir(join(root, "world/places"), { recursive: true });
    for (const metadata of ["schemaVersion: narrative-facet/v99\n" + common, "contract: narrative-facet/v1\n" + common, "schemaVersion: null\n" + common, common + "id: place.duplicate\n", common.replace("type: place", "type: event"), "id: place.harbor\ntype: place\n"]) {
      await writeFile(join(root, "world/places/bad.md"), `---\n${metadata}---\nUntouched body\n`);
      const before = await snapshot(root);
      expect(run("setup", root).exitCode).toBe(1);
      expect(await snapshot(root)).toEqual(before);
      expect(run("reopen", root).exitCode).toBe(1);
      expect(await snapshot(root)).toEqual(before);
    }
    expect(run("upgrade", root).exitCode).toBe(1);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("explicit existing layout preserves authored anchors and avoids duplicate default locations", async () => {
  const root = await mkdtemp(join(tmpdir(), "narrative-layout-"));
  try {
    await mkdir(join(root, "cast"));
    await writeFile(join(root, "layout.json"), JSON.stringify({ characters: "cast", "docs/agents/narrative-domain.md": "domain.md" }));
    await writeFile(join(root, "domain.md"), "Authored domain at a custom path\n");
    expect(run("setup", root, [join(root, "layout.json")]).exitCode).toBe(0);
    expect(await readFile(join(root, "domain.md"), "utf8")).toBe("Authored domain at a custom path\n");
    expect(await snapshot(root)).not.toHaveProperty("docs/agents/narrative-domain.md");
    expect((await readdir(root)).includes("characters")).toBe(false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("conflicting destination roles refuse setup and reopen without changing either root", async () => {
  const fixture = await mkdtemp(join(tmpdir(), "narrative-plan-"));
  try {
    for (const separate of [false, true]) {
      const root = join(fixture, separate ? "separate" : "same");
      const alignment = separate ? join(root, "alignment") : root;
      await mkdir(alignment, { recursive: true });
      const layouts = [
        { characters: "CONTEXT.md/nested" },
        { characters: "docs/agents/narrative-domain.md/characters" },
        { "CONTEXT.md": "new/anchor", "docs/agents/narrative-domain.md": "new/anchor/domain.md" },
        { "CONTEXT.md": "same.md", "docs/agents/narrative-domain.md": "same.md" },
        { "CONTEXT.md": "docs/adr" },
        { characters: "AGENTS.md/nested" },
        { "CONTEXT.md": separate ? "context.md" : "CLAUDE.md" },
      ];
      if (separate) layouts.pop();
      // The first two collisions cross roots only when alignment is nested here.
      if (separate) {
        layouts[0] = { characters: "alignment/CONTEXT.md/nested" };
        layouts[1] = { characters: "alignment/docs/agents/narrative-domain.md/characters" };
      }
      for (const layout of layouts) {
        const layoutPath = join(fixture, "layout.json");
        await writeFile(layoutPath, JSON.stringify(layout));
        const before = await snapshot(root);
        for (const command of ["setup", "reopen"]) {
          const result = Bun.spawnSync(["mise", "exec", "--", "bun", router, command, root, alignment, layoutPath], { stdout: "pipe", stderr: "pipe" });
          expect(result.exitCode).toBe(1);
          expect(await snapshot(root)).toEqual(before);
        }
      }
    }
  } finally { await rm(fixture, { recursive: true, force: true }); }
}, 30000);

test("shared and nested facet directories read each record once", async () => {
  const root = await mkdtemp(join(tmpdir(), "narrative-sharing-"));
  try {
    await mkdir(join(root, "cast/places"), { recursive: true });
    await writeFile(join(root, "cast/places/harbor.md"), `---\n${common}---\nHarbor\n`);
    const layout = join(root, "layout.json");
    await writeFile(layout, JSON.stringify({ characters: "cast", stories: "cast", "world/places": "cast/places" }));
    const result = run("setup", root, [layout]);
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout.toString()).facets).toEqual([{ path: join(root, "cast/places/harbor.md"), contract: "narrative-facet/v1" }]);
    const before = await snapshot(root);
    expect(run("reopen", root, [layout]).exitCode).toBe(0);
    expect(await snapshot(root)).toEqual(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("ordinary prose with empty, scalar, sequence or unrelated metadata stays exempt", async () => {
  const root = await mkdtemp(join(tmpdir(), "narrative-prose-"));
  try {
    await mkdir(join(root, "stories"));
    await writeFile(join(root, "stories/empty.md"), "---\n---\n# Notes\n");
    for (const [index, metadata] of ["", "\n", "Notes", "false", "42", "- note\n- another", "title: Notes\ntags: [draft]"].entries()) {
      await writeFile(join(root, "stories", `${index}.md`), `---\n${metadata}\n---\n# Notes\n`);
    }
    const before = await snapshot(root);
    expect(run("reopen", root).exitCode).toBe(0);
    expect(await snapshot(root)).toEqual(before);
    expect(run("setup", root).exitCode).toBe(0);
    const after = await snapshot(root);
    for (const [path, bytes] of Object.entries(before)) expect(after[path]).toBe(bytes);
    expect(run("reopen", root).exitCode).toBe(0);
    expect(await snapshot(root)).toEqual(after);
  } finally { await rm(root, { recursive: true, force: true }); }
});
