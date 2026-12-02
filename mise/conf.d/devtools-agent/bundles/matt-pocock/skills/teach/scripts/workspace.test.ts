// Exercise the owning CLI: mixed line endings must not turn learner metadata into prose.
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, symlink, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mq } from "./records.ts";

test("upgrade retains frontmatter meaning with mixed line endings", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "teach-metadata-"));
  try {
    const artifact = join(workspace, "MISSION.md");
    const content = "---\n# Keep the learner choice.\nlearner_choice: no-community\nunknown: {explanation: keep}\n---\n" +
      "# Mission: Rust\r\n\r\n## Why\r\nShip a reviewed command.\r\n\r\n## Success looks like\r\nA teammate uses it.\r\n\r\n## Constraints\r\nNo community meetings.\r\n\r\n## Out of scope\r\nWeb services.\r\n";
    await mq("raw", "raw", ".", content, ["--no-clobber", "-o", artifact]);
    const selected = join(workspace, "selected.json");
    await Bun.write(selected, JSON.stringify(["MISSION.md"]));
    const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), "upgrade", "--workspace", workspace, "--artifacts", selected], { stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
    if (code !== 0) throw new Error(`Owning upgrade failed: ${stdout}\n${stderr}`);
    const persisted = JSON.parse(await mq("null", "json", `read_file(${JSON.stringify(artifact)})`, "", [`--allow-read=${workspace}`]));
    expect(persisted).toBe(content.slice(0, 4) + "schemaVersion: teach-mission/v2\n" + content.slice(4));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}, 120_000);

test("upgrade refuses overlapping legacy detectors without changing bytes", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "teach-ambiguous-"));
  try {
    const artifact = join(workspace, "MISSION.md");
    const content = "# Mission: Rust Resources\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n\n## Knowledge\nTrusted sources.\n\n## Wisdom (Communities)\nNo communities.\n";
    await mq("raw", "raw", ".", content, ["--no-clobber", "-o", artifact]);
    const selected = join(workspace, "selected.json");
    await Bun.write(selected, JSON.stringify(["MISSION.md"]));
    const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), "upgrade", "--workspace", workspace, "--artifacts", selected], { stdout: "pipe", stderr: "pipe" });
    const [, , code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
    expect(code).toBe(1);
    const persisted = JSON.parse(await mq("null", "json", `read_file(${JSON.stringify(artifact)})`, "", [`--allow-read=${workspace}`]));
    expect(persisted).toBe(content);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}, 120_000);

test("workspace writes reject nested owner lookalikes and preserve direct root records", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "teach-selection-"));
  try {
    const contents = {
      "MISSION.md": "# Mission: Rust\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n",
      "RESOURCES.md": "# Rust Resources\n\n## Knowledge\nTrusted sources.\n\n## Wisdom (Communities)\nNo communities.\n",
      "GLOSSARY.md": "# Rust Glossary\n\n## Terms\nBorrow: temporary access.\n",
      "learning-records/0001-borrowing.md": "# Borrowing\n\nI can explain temporary access.\n",
    };
    await mkdir(join(workspace, "other-project", "learning-records"), { recursive: true });
    await mkdir(join(workspace, "learning-records"));
    const selected = join(workspace, "selected.json");
    const request = join(workspace, "request.json");
    await Bun.write(request, JSON.stringify({ text: "Keep this explanation.", confirmed: true }));
    for (const [record, content] of Object.entries(contents)) {
      const nested = `other-project/${record}`;
      const artifact = join(workspace, nested);
      await mq("raw", "raw", ".", content, ["--no-clobber", "-o", artifact]);
      await Bun.write(selected, JSON.stringify([nested]));
      for (const args of [["upgrade", "--artifacts", selected], ["append", "--record", nested, "--request", request]]) {
        const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), ...args, "--workspace", workspace], { stdout: "pipe", stderr: "pipe" });
        const [, , code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
        expect(code).toBe(1);
        expect(await Bun.file(artifact).text()).toBe(content);
      }
      const direct = join(workspace, record);
      await mq("raw", "raw", ".", content, ["--no-clobber", "-o", direct]);
      await Bun.write(selected, JSON.stringify([record]));
      const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), "upgrade", "--artifacts", selected, "--workspace", workspace], { stdout: "pipe", stderr: "pipe" });
      const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
      if (code !== 0) throw new Error(`Direct record rejected: ${stdout}\n${stderr}`);
      expect(await Bun.file(direct).text()).toBe(`---\nschemaVersion: teach-${record === "MISSION.md" ? "mission" : record === "RESOURCES.md" ? "resources" : record === "GLOSSARY.md" ? "glossary" : "learning-record"}/v2\n---\n${content}`);
    }
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}, 240_000);

test("resume accepts historical learning titles and current equivalents without rewriting history", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "teach-titles-"));
  try {
    const mission = "# Mission: Rust\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n";
    await mq("raw", "raw", ".", mission, ["--no-clobber", "-o", join(workspace, "MISSION.md")]);
    await mkdir(join(workspace, "learning-records"));
    const records = new Map<string, string>([["MISSION.md", mission]]);
    for (const [index, title] of ["Managing Resources", "My Glossary", "Mission: understanding ownership"].entries()) {
      for (const current of [false, true]) {
        const record = `learning-records/${String(index * 2 + (current ? 2 : 1)).padStart(4, "0")}-ownership.md`;
        const content = `---\n${current ? "schemaVersion: teach-learning-record/v2\n" : ""}learner_choice: no-community\nunknown: {explanation: keep}\n---\n# ${title}\n\nI can explain how closing file handles releases ownership.\n`;
        records.set(record, content);
        await mq("raw", "raw", ".", content, ["--no-clobber", "-o", join(workspace, record)]);
      }
    }
    const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), "resume", "--workspace", workspace], { stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
    if (code !== 0) throw new Error(`Historical title refused: ${stdout}\n${stderr}`);
    for (const [record, content] of records) {
      expect(stdout).toContain(content);
      expect(await Bun.file(join(workspace, record)).text()).toBe(content);
    }
    const ambiguous = "# Mission: Rust Resources\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n\n## Knowledge\nTrusted sources.\n\n## Wisdom (Communities)\nNo communities.\n";
    const record = join(workspace, "learning-records/0007-ambiguous.md");
    await mq("raw", "raw", ".", ambiguous, ["--no-clobber", "-o", record]);
    const refused = Bun.spawn([join(import.meta.dir, "workspace.ts"), "resume", "--workspace", workspace], { stdout: "pipe", stderr: "pipe" });
    const [, , refusedCode] = await Promise.all([new Response(refused.stdout).text(), new Response(refused.stderr).text(), refused.exited]);
    expect(refusedCode).toBe(1);
    expect(await Bun.file(record).text()).toBe(ambiguous);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}, 240_000);

test("resume and refused conversion neither use nor change caller lock state", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "teach-lock-workspace-"));
  const caller = await mkdtemp(join(tmpdir(), "teach-lock-caller-"));
  try {
    const mission = "# Mission: Rust\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n";
    const artifact = join(workspace, "MISSION.md");
    await mq("raw", "raw", ".", mission, ["--no-clobber", "-o", artifact]);
    const selected = join(workspace, "selected.json");
    await Bun.write(selected, JSON.stringify(["MISSION.md"]));
    for (const lock of [undefined, "Unrelated caller lock; not a teach dependency.\n"]) {
      if (lock !== undefined) await Bun.write(join(caller, "mq.lock"), lock);
      const before = await readdir(caller);
      const resumed = Bun.spawn([join(import.meta.dir, "workspace.ts"), "resume", "--workspace", workspace], { cwd: caller, stdout: "pipe", stderr: "pipe" });
      const [stdout, stderr, code] = await Promise.all([new Response(resumed.stdout).text(), new Response(resumed.stderr).text(), resumed.exited]);
      if (code !== 0) throw new Error(`Caller lock affected resume: ${stdout}\n${stderr}`);
      expect(stdout).toContain(mission);
      expect(await Bun.file(artifact).text()).toBe(mission);
      expect(await readdir(caller)).toEqual(before);
      const unsupported = "---\nschemaVersion: teach-mission/v999\n---\n" + mission;
      await mq("raw", "raw", ".", unsupported, ["-o", artifact]);
      const refused = Bun.spawn([join(import.meta.dir, "workspace.ts"), "upgrade", "--workspace", workspace, "--artifacts", selected], { cwd: caller, stdout: "pipe", stderr: "pipe" });
      const [, , refusedCode] = await Promise.all([new Response(refused.stdout).text(), new Response(refused.stderr).text(), refused.exited]);
      expect(refusedCode).toBe(1);
      expect(await Bun.file(artifact).text()).toBe(unsupported);
      expect(await readdir(caller)).toEqual(before);
      if (lock !== undefined) expect(await Bun.file(join(caller, "mq.lock")).text()).toBe(lock);
      await mq("raw", "raw", ".", mission, ["-o", artifact]);
    }
  } finally {
    await rm(workspace, { recursive: true, force: true });
    await rm(caller, { recursive: true, force: true });
  }
}, 240_000);

test("discovery ignores nested learning records before validation and numbering", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "teach-discovery-"));
  try {
    await mkdir(join(workspace, "learning-records", "other-project"), { recursive: true });
    const contents = {
      "MISSION.md": "# Mission: Rust\n\n## Why\nShip a command.\n\n## Success looks like\nA teammate uses it.\n\n## Constraints\nNo meetings.\n\n## Out of scope\nWeb services.\n",
      "learning-records/0001-owned.md": "# Owned explanation\n\nI can explain borrowing.\n",
      "learning-records/other-project/0001-note.md": "# Nested explanation\n\nAnother project owns this note.\n",
      "learning-records/other-project/999999-other.md": "# Nested high number\n\nThis must not allocate our next number.\n",
      "learning-records/other-project/not-numbered.md": "Unrelated malformed lookalike.\n",
    };
    for (const [record, content] of Object.entries(contents)) await mq("raw", "raw", ".", content, ["--no-clobber", "-o", join(workspace, record)]);
    const resumed = Bun.spawn([join(import.meta.dir, "workspace.ts"), "resume", "--workspace", workspace], { stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(resumed.stdout).text(), new Response(resumed.stderr).text(), resumed.exited]);
    if (code !== 0) throw new Error(`Nested content affected resume: ${stdout}\n${stderr}`);
    expect(stdout).toContain("learning-records/0001-owned.md");
    expect(stdout).not.toContain("other-project");
    const created = Bun.spawn([join(import.meta.dir, "workspace.ts"), "create", "learning-record", "--workspace", workspace, "--from", join(workspace, "learning-records/0001-owned.md"), "--slug", "next"], { stdout: "pipe", stderr: "pipe" });
    const [createdOut, createdErr, createdCode] = await Promise.all([new Response(created.stdout).text(), new Response(created.stderr).text(), created.exited]);
    if (createdCode !== 0) throw new Error(`Nested content affected numbering: ${createdOut}\n${createdErr}`);
    expect(await Bun.file(join(workspace, "learning-records/0002-next.md")).text()).toBe("---\nschemaVersion: teach-learning-record/v2\n---\n" + contents["learning-records/0001-owned.md"]);
    for (const [record, content] of Object.entries(contents)) expect(await Bun.file(join(workspace, record)).text()).toBe(content);
    const malformed = join(workspace, "learning-records/not-numbered.md");
    await mq("raw", "raw", ".", "# Invalid direct path\n\nAn explanation.\n", ["--no-clobber", "-o", malformed]);
    const refused = Bun.spawn([join(import.meta.dir, "workspace.ts"), "resume", "--workspace", workspace], { stdout: "pipe", stderr: "pipe" });
    const [, refusedErr, refusedCode] = await Promise.all([new Response(refused.stdout).text(), new Response(refused.stderr).text(), refused.exited]);
    expect(refusedCode).toBe(1);
    expect(refusedErr).toContain("Learning record filenames");
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}, 240_000);

test("workspace writes reject aliased record parents but normalize the workspace root", async () => {
  const fixture = await mkdtemp(join(tmpdir(), "teach-parent-"));
  const workspace = join(fixture, "workspace");
  const caller = join(fixture, "caller");
  const record = "learning-records/0001-note.md";
  const content = "---\nlearner_choice: no-community\nunknown: {explanation: keep}\n---\n# Borrowing\n\nI can explain temporary access.\n";
  try {
    await mkdir(workspace);
    await mkdir(caller);
    const selected = join(caller, "selected.json");
    const request = join(caller, "request.json");
    const lock = "Unrelated caller lock; not a teach dependency.\n";
    await Bun.write(selected, JSON.stringify([record]));
    await Bun.write(request, JSON.stringify({ text: "Status: superseded by LR-0002." }));
    await Bun.write(join(caller, "mq.lock"), lock);
    const callerFiles = await readdir(caller);
    for (const target of [join(workspace, "other-project", "learning-records"), join(fixture, "outside", "learning-records")]) {
      await mkdir(target, { recursive: true });
      const artifact = join(target, "0001-note.md");
      await mq("raw", "raw", ".", content, ["--no-clobber", "-o", artifact]);
      await symlink(target, join(workspace, "learning-records"));
      for (const args of [["upgrade", "--artifacts", selected], ["append", "--record", record, "--request", request], ["create", "learning-record", "--from", artifact, "--slug", "next"]]) {
        const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), ...args, "--workspace", workspace], { cwd: caller, stdout: "pipe", stderr: "pipe" });
        const [, , code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
        expect(code).toBe(1);
        expect(await Bun.file(artifact).text()).toBe(content);
        expect(await readdir(target)).toEqual(["0001-note.md"]);
        expect(await readdir(caller)).toEqual(callerFiles);
        expect(await Bun.file(join(caller, "mq.lock")).text()).toBe(lock);
      }
      expect(await readdir(workspace)).not.toContain(".teach-create.lock");
      await unlink(join(workspace, "learning-records"));
    }
    await mkdir(join(workspace, "learning-records"));
    const artifact = join(workspace, record);
    await mq("raw", "raw", ".", content, ["--no-clobber", "-o", artifact]);
    const workspaceAlias = join(fixture, "workspace-alias");
    await symlink(workspace, workspaceAlias);
    const current = content.slice(0, 4) + "schemaVersion: teach-learning-record/v2\n" + content.slice(4);
    for (const [args, expected] of [
      [["upgrade", "--artifacts", selected], current],
      [["append", "--record", record, "--request", request], current + "\nStatus: superseded by LR-0002."],
    ] as const) {
      const process = Bun.spawn([join(import.meta.dir, "workspace.ts"), ...args, "--workspace", workspaceAlias], { cwd: caller, stdout: "pipe", stderr: "pipe" });
      const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
      if (code !== 0) throw new Error(`Direct record through workspace alias rejected: ${stdout}\n${stderr}`);
      expect(await Bun.file(artifact).text()).toBe(expected);
      expect(await readdir(caller)).toEqual(callerFiles);
      expect(await Bun.file(join(caller, "mq.lock")).text()).toBe(lock);
    }
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
}, 240_000);
