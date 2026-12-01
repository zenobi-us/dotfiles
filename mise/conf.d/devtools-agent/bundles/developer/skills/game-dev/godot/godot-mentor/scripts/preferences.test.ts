// Exercise persisted state through the owner command, not adapter mock calls.
import { test, expect } from "bun:test";
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

async function fixture(run: (f: { project: string; home: string; file: string; command: (...args: string[]) => Promise<{ code: number; out: string }> }) => Promise<void>): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "godot-preference-test-"));
  const project = join(root, "game"), home = join(root, "home");
  const directory = join(home, ".godot-prompter/state");
  await mkdir(project, { recursive: true });
  await mkdir(directory, { recursive: true });
  const file = join(directory, createHash("sha256").update(project).digest("hex").slice(0, 16) + ".json");
  async function command(...args: string[]): Promise<{ code: number; out: string }> {
    const child = Bun.spawn([process.execPath, resolve(import.meta.dir, "preferences.ts"), ...args], { cwd: project, env: { ...process.env, HOME: home }, stdout: "pipe", stderr: "pipe" });
    const [code, out] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()]);
    return { code, out };
  }
  try { await run({ project, home, file, command }); } finally { await rm(root, { recursive: true, force: true }); }
}

test("new refusal remains personal and later activation preserves it", async () => fixture(async ({ project, file, command }) => {
  expect(await command("read", project)).toEqual({ code: 0, out: "null\n" });
  expect((await command("merge", project, '{"section_offer":"declined"}')).code).toBe(0);
  expect((await command("merge", project + "/./", '{"mode":"mentor","level":"intermediate","language":"csharp"}')).code).toBe(0);
  expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ schemaVersion: "godot-project-preferences/v1", project, section_offer: "declined", mode: "mentor", level: "intermediate", language: "csharp" });
}));

for (const preferences of [{ mode: "mentor", level: "beginner", language: "gdscript" }, { section_offer: "declined" }]) {
  test(`legacy ${Object.keys(preferences).join("/")} reads unchanged and upgrades only on merge`, async () => fixture(async ({ project, file, command }) => {
    const original = JSON.stringify({ project, ...preferences, extra: { tags: ["keep", 42], text: "authored" } });
    await writeFile(file, original);
    expect((await command("read", project)).code).toBe(0);
    expect(await readFile(file, "utf8")).toBe(original);
    expect((await command("merge", project, '{"mode":"normal"}')).code).toBe(0);
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ project, ...preferences, extra: { tags: ["keep", 42], text: "authored" }, schemaVersion: "godot-project-preferences/v1", mode: "normal" });
  }));
}

test("current merge preserves nested metadata and refusal", async () => fixture(async ({ project, file, command }) => {
  await writeFile(file, JSON.stringify({ schemaVersion: "godot-project-preferences/v1", project, mode: "mentor", section_offer: "declined", extra: { nested: [true, null, "notes"] } }));
  expect((await command("merge", project, '{"language":"csharp"}')).code).toBe(0);
  expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ schemaVersion: "godot-project-preferences/v1", project, mode: "mentor", section_offer: "declined", extra: { nested: [true, null, "notes"] }, language: "csharp" });
}));

test("explicit legacy tags reject reads and authorized merges without changing bytes", async () => fixture(async ({ project, file, command }) => {
  const original = JSON.stringify({ schemaVersion: "godot-project-preferences-legacy/v1", project, mode: "mentor", extra: { authored: ["keep", 42] } }, null, 2) + "\n";
  await writeFile(file, original);
  expect((await command("read", project)).code).toBe(1);
  expect(await readFile(file, "utf8")).toBe(original);
  expect((await command("merge", project, '{"mode":"normal"}')).code).toBe(1);
  expect(await readFile(file, "utf8")).toBe(original);
}));

test("unknown identities, collisions, invalid fields and unsafe metadata preserve bytes", async () => fixture(async ({ project, file, command }) => {
  for (const value of [
    { schemaVersion: "godot-project-preferences/v99", project, mode: "mentor" },
    { schemaVersion: null, project, mode: "mentor" },
    { project: project + "-other", mode: "mentor" },
    { mode: "mentor" },
    { project, mode: "expert" },
    { project, mode: "mentor", immutable: true },
  ]) {
    const bytes = JSON.stringify(value);
    await writeFile(file, bytes);
    expect((await command("merge", project, '{"mode":"normal"}')).code).toBe(1);
    expect(await readFile(file, "utf8")).toBe(bytes);
    if (!("immutable" in value)) expect((await command("read", project)).code).toBe(1);
  }
  const bytes = `{"project":${JSON.stringify(project)},"mode":"mentor","large":9007199254740993}`;
  await writeFile(file, bytes);
  expect((await command("merge", project, '{"mode":"normal"}')).code).toBe(1);
  expect(await readFile(file, "utf8")).toBe(bytes);
  const valid = JSON.stringify({ project, mode: "mentor" });
  await writeFile(file, valid);
  expect((await command("merge", project, '{"project":"/different"}')).code).toBe(1);
  expect(await readFile(file, "utf8")).toBe(valid);
}));

test("native and Git Bash spellings share keys; relative and UNC paths fail", async () => fixture(async ({ command }) => {
  const native = await command("path", "c:\\Users\\you\\game\\..\\game\\");
  expect(native.code).toBe(0);
  expect(await command("path", "/c/Users/you/./game/")).toEqual(native);
  expect((await command("path", "game")).code).toBe(1);
  expect((await command("path", "\\\\server\\game")).code).toBe(1);
}));

test("parent segments exposing a drive prefix create readable canonical state", async () => fixture(async ({ home, command }) => {
  for (const [input, canonical] of [
    ["/tmp/../c/game", "C:/game"],
    ["/var/../d/other/./game/", "D:/other/game"],
    ["/tmp/../c/", "C:/"],
    ["/tmp/../projects/game", "/projects/game"],
  ]) {
    const key = createHash("sha256").update(canonical).digest("hex").slice(0, 16);
    const file = join(home, ".godot-prompter/state", key + ".json");
    expect(await command("path", input)).toEqual(await command("path", canonical));
    expect((await command("merge", input, '{"mode":"mentor"}')).code).toBe(0);
    const expected = { schemaVersion: "godot-project-preferences/v1", project: canonical, mode: "mentor" };
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(expected);
    for (const spelling of [input, canonical]) {
      const result = await command("read", spelling);
      expect(result.code).toBe(0);
      expect(JSON.parse(result.out)).toEqual(expected);
    }
  }
}));

test("symlink state cannot overwrite another file", async () => fixture(async ({ project, file, command }) => {
  const target = file + ".other";
  await writeFile(target, JSON.stringify({ project, mode: "mentor" }));
  await symlink(target, file);
  const original = await readFile(target, "utf8");
  expect((await command("merge", project, '{"mode":"normal"}')).code).toBe(1);
  expect(await readFile(target, "utf8")).toBe(original);
}));

test("nested Godot projects reject repository storage and retain external personal state", async () => {
  const root = await mkdtemp(join(tmpdir(), "godot-repository-storage-"));
  const repository = join(root, "game"), project = join(repository, "source");
  const externalHome = join(root, "home");
  const key = createHash("sha256").update(project).digest("hex").slice(0, 16) + ".json";
  const owner = resolve(import.meta.dir, "preferences.ts");
  try {
    await mkdir(project, { recursive: true });
    await writeFile(join(project, "project.godot"), 'config_version=5\n');
    expect(Bun.spawnSync(["git", "init", repository]).exitCode).toBe(0);
    const directHome = join(repository, "personal");
    const linkedState = join(repository, "linked-state");
    await mkdir(join(externalHome, ".godot-prompter"), { recursive: true });
    await mkdir(linkedState);
    await symlink(linkedState, join(externalHome, ".godot-prompter/state"));
    for (const home of [directHome, externalHome, project]) {
      const result = Bun.spawnSync([process.execPath, owner, "merge", project, '{"mode":"mentor"}'], { cwd: root, env: { ...process.env, HOME: home } });
      expect(result.exitCode).toBe(1);
    }
    expect(await Bun.file(join(directHome, ".godot-prompter/state", key)).exists()).toBe(false);
    expect(await readFile(join(directHome, ".godot-prompter")).catch(error => error.code)).toBe("ENOENT");
    expect(await Bun.file(join(linkedState, key)).exists()).toBe(false);
    expect(await Bun.file(join(project, ".godot-prompter/state", key)).exists()).toBe(false);
    await rm(join(externalHome, ".godot-prompter/state"));
    const merged = Bun.spawnSync([process.execPath, owner, "merge", project, '{"mode":"mentor","language":"gdscript"}'], { cwd: root, env: { ...process.env, HOME: externalHome } });
    expect(merged.exitCode).toBe(0);
    const file = join(externalHome, ".godot-prompter/state", key);
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ schemaVersion: "godot-project-preferences/v1", project, mode: "mentor", language: "gdscript" });
    const value = { schemaVersion: "godot-project-preferences/v1", project, mode: "mentor", language: "gdscript", extra: { tags: ["keep", 42] } };
    await writeFile(file, JSON.stringify(value));
    const updated = Bun.spawnSync([process.execPath, owner, "merge", project, '{"mode":"normal"}'], { cwd: root, env: { ...process.env, HOME: externalHome } });
    expect(updated.exitCode).toBe(0);
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({ ...value, mode: "normal" });
  } finally { await rm(root, { recursive: true, force: true }); }
});
