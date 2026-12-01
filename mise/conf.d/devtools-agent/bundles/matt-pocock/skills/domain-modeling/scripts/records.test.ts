// Exercise persisted behavior through the public owner CLI, not helper echoes.
import { test, expect } from "bun:test";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cli = join(import.meta.dir, "records.ts");
const fixtures = [
  ["CONTEXT.md", "domain-glossary", "# Sales\n\n## Language\n\n**Invoice**:\nA request for payment.\n_Avoid_: Bill\n"],
  ["CONTEXT-MAP.md", "domain-navigation", "# Context Map\n\n## Contexts\n\n- [Sales](domains/sales/CONTEXT.md) — owns invoices\n"],
  ["docs/adr/index.md", "domain-navigation", "# Architecture decisions\n\n- [Use a queue](0001-queue.md)\n"],
  ["docs/adr/0001-queue.md", "architecture-decision", "# Use a queue\n\nWe chose a queue because requests must survive restarts. [Details](../design.md).\n"],
] as const;
async function run(root: string, operation: string, path: string, request?: unknown) {
  const args = [process.execPath, "--install=fallback", cli, operation, "--root", root, "--artifact", path];
  if (request !== undefined) { const file = join(root, "request.json"); await writeFile(file, JSON.stringify(request)); args.push("--request", file); }
  const child = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout, stderr, code };
}

for (const [slug, body] of [
  ["language", "# Use Rust\n\n## Language\n\nWe choose Rust because memory safety matters. [Details](../design.md).\n"],
  ["context-map", "# Context map\n\nWe retain this name because users know it. [Details](../design.md).\n"],
] as const) {
  test(`explicit ADR identity overrides ${slug} prose across public operations`, async () => {
    const root = await mkdtemp(join(tmpdir(), "domain-identity-"));
    try {
      await mkdir(join(root, "docs/adr"), { recursive: true });
      const path = `docs/adr/0003-${slug}.md`;
      const original = "---\nschemaVersion: architecture-decision/v2\n# authored comment\nstatus: 'proposed' # retain status comment\ncustom: {note: 'unchanged'}\n---\n\n" + body + "\n<!-- keep decision comment -->\n";
      await writeFile(join(root, path), original);
      const checked = await run(root, "check", path);
      expect(checked.stderr).toBe(""); expect(checked.code).toBe(0);
      expect(JSON.parse(checked.stdout).family).toBe("architecture-decision");
      expect((await run(root, "read", path)).stdout).toBe(original);
      expect(await readFile(join(root, path), "utf8")).toBe(original);
      expect((await run(root, "status", path, { status: "accepted" })).code).toBe(0);
      const accepted = original.replace("'proposed'", "accepted");
      expect(await readFile(join(root, path), "utf8")).toBe(accepted);
      const created = `docs/adr/0004-${slug}.md`;
      expect((await run(root, "create", created, { content: original })).code).toBe(0);
      expect(await readFile(join(root, created), "utf8")).toBe(original);
      expect((await run(root, "create", created, { content: accepted })).code).not.toBe(0);
      expect(await readFile(join(root, created), "utf8")).toBe(original);
      const legacy = original.replace("schemaVersion: architecture-decision/v2\n", "");
      await writeFile(join(root, path), legacy);
      expect((await run(root, "status", path, { status: "accepted" })).code).not.toBe(0);
      expect(await readFile(join(root, path), "utf8")).toBe(legacy);
    } finally { await rm(root, { recursive: true, force: true }); }
  }, 90000);
}

test("explicit identity rejects unknown, mixed, invalid declared structure and incompatible paths unchanged", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-identity-"));
  try {
    await mkdir(join(root, "docs/adr"), { recursive: true });
    const path = "docs/adr/0003-language.md";
    const body = "# Use Rust\n\n## Language\n\nWe choose Rust.\n";
    for (const [target, identity] of [
      [path, "schemaVersion: architecture-decision/v99\n"],
      [path, "schemaVersion: architecture-decision/v2\nschema: architecture-decision/v1\n"],
      [path, "schemaVersion: domain-glossary/v2\n"],
      ["CONTEXT.md", "schemaVersion: architecture-decision/v2\n"],
      [path, "schemaVersion: domain-navigation/v2\n"],
    ]) {
      const original = `---\n${identity}---\n\n${body}`;
      await writeFile(join(root, target), original);
      for (const [operation, request] of [["check", undefined], ["read", undefined], ["status", { status: "accepted" }], ["create", { content: original }]] as const) {
        expect((await run(root, operation, target, request)).code).not.toBe(0);
        expect(await readFile(join(root, target), "utf8")).toBe(original);
      }
    }
    const mismatch = "---\nschemaVersion: domain-navigation/v2\n---\n\n# Context map\n\n- [Details](../design.md)\n";
    await writeFile(join(root, path), mismatch);
    expect((await run(root, "check", path)).code).not.toBe(0);
    expect((await run(root, "status", path, { status: "accepted" })).code).not.toBe(0);
    expect(await readFile(join(root, path), "utf8")).toBe(mismatch);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 90000);

test("all historical and current families preserve authored bytes through reads, conversion and append", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-records-"));
  try {
    await mkdir(join(root, "docs/adr"), { recursive: true });
    for (const [path, family, body] of fixtures) {
      const original = "---\n# authored comment\ntitle: 'Keep this title'\ncustom: {ticket: 42, note: 'original'}\n---\n\n" + body;
      await writeFile(join(root, path), original);
      expect((await run(root, "read", path)).stdout).toBe(original);
      expect((await run(root, "check", path)).code).toBe(0);
      expect(await readFile(join(root, path), "utf8")).toBe(original);
      const upgraded = await run(root, "upgrade", path);
      expect(upgraded.stderr).toBe(""); expect(upgraded.code).toBe(0);
      const current = original.slice(0, 4) + `schemaVersion: ${family}/v2\n` + original.slice(4);
      expect(await readFile(join(root, path), "utf8")).toBe(current);
      expect((await run(root, "read", path)).stdout).toBe(current);
      expect((await run(root, "upgrade", path)).code).toBe(0);
      expect(await readFile(join(root, path), "utf8")).toBe(current);
      const addition = family === "domain-glossary" ? "**Credit**:\nA reduction to an invoice.\n" : "A later explanation retains the original decision.\n";
      expect((await run(root, "append", path, { text: addition })).code).toBe(0);
      expect(await readFile(join(root, path), "utf8")).toBe(current + "\n" + addition);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 180000);

test("creation is exclusive; legacy status upgrades without changing comments, decisions or links", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-records-"));
  try {
    await mkdir(join(root, "docs/adr"), { recursive: true });
    const path = "docs/adr/0001-queue.md";
    const original = "---\nstatus: 'proposed' # keep comment\ncustom: authored\n---\n\n" + fixtures[3][2];
    await writeFile(join(root, path), original);
    const result = await run(root, "status", path, { status: "superseded by ADR-0002" });
    expect(result.stderr).toBe(""); expect(result.code).toBe(0);
    const expected = original.replace("---\n", "---\nschemaVersion: architecture-decision/v2\n").replace("'proposed'", "superseded by ADR-0002");
    expect(await readFile(join(root, path), "utf8")).toBe(expected);
    expect((await run(root, "create", "CONTEXT.md", { content: fixtures[0][2] })).code).toBe(0);
    const created = await readFile(join(root, "CONTEXT.md"), "utf8");
    expect(created).toBe("---\nschemaVersion: domain-glossary/v2\n---\n\n" + fixtures[0][2]);
    expect((await run(root, "create", "CONTEXT.md", { content: fixtures[0][2] })).code).not.toBe(0);
    expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(created);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 90000);

test("unsafe input and invalid mutations leave exact source bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-records-"));
  try {
    const invalid = [
      "schemaVersion: domain-glossary/v99\n", "schemaVersion: null\n", "schema: domain-glossary/v1\n",
      "schemaVersion: domain-glossary/v2\nschema: domain-glossary/v1\n", "title: one\ntitle: two\n",
      "custom: &ref value\nother: *ref\n", "custom: !!str value\n", "custom: -.inf\n",
      "immutable: true\n",
    ];
    for (const yaml of invalid) {
      const original = `---\n${yaml}---\n\n${fixtures[0][2]}`;
      await writeFile(join(root, "CONTEXT.md"), original);
      expect((await run(root, "append", "CONTEXT.md", { text: "**Credit**:\nA reduction.\n" })).code).not.toBe(0);
      expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(original);
    }
    await writeFile(join(root, "CONTEXT.md"), fixtures[0][2]);
    for (const [operation, request] of [["append", { text: "**Invoice**:\nDuplicate.\n" }], ["append", { text: "safe", extra: true }], ["status", { status: "accepted" }]] as const) {
      expect((await run(root, operation, "CONTEXT.md", request)).code).not.toBe(0);
      expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(fixtures[0][2]);
    }
    await mkdir(join(root, "workflows/history"), { recursive: true });
    const historical = join(root, "workflows/history/CONTEXT.md");
    await writeFile(historical, fixtures[0][2]);
    expect((await run(root, "upgrade", historical)).code).not.toBe(0);
    expect(await readFile(historical, "utf8")).toBe(fixtures[0][2]);
    await rm(join(root, "CONTEXT.md"));
    await symlink(historical, join(root, "CONTEXT.md"));
    expect((await run(root, "upgrade", "CONTEXT.md")).code).not.toBe(0);
    expect(await readFile(historical, "utf8")).toBe(fixtures[0][2]);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 180000);

test("bulk reports actual partial persistence and preserves rejected bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-records-"));
  try {
    await mkdir(join(root, "docs/adr"), { recursive: true });
    await writeFile(join(root, "CONTEXT.md"), fixtures[0][2]);
    const bad = "---\nschemaVersion: architecture-decision/v99\n---\n" + fixtures[3][2];
    await writeFile(join(root, "docs/adr/0001-queue.md"), bad);
    const list = join(root, "selection.json");
    await writeFile(list, JSON.stringify(["CONTEXT.md", "docs/adr/0001-queue.md"]));
    const child = Bun.spawn([process.execPath, "--install=fallback", cli, "bulk-upgrade", "--root", root, "--artifacts", list], { stdout: "pipe", stderr: "pipe" });
    const stdout = await new Response(child.stdout).text();
    expect(await child.exited).toBe(1);
    const result = JSON.parse(stdout);
    expect(result.status).toBe("partial"); expect(result.results[0].changed).toBe(true); expect(result.results[1].status).toBe("failed");
    expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe("---\nschemaVersion: domain-glossary/v2\n---\n\n" + fixtures[0][2]);
    expect(await readFile(join(root, "docs/adr/0001-queue.md"), "utf8")).toBe(bad);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 90000);

test("all current producers read their minimal outputs; absent status insertion preserves decision bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-records-"));
  try {
    await mkdir(join(root, "docs/adr"), { recursive: true });
    for (const [path, family, body] of fixtures) {
      const result = await run(root, "create", path, { content: body });
      expect(result.stderr).toBe(""); expect(result.code).toBe(0);
      const expected = `---\nschemaVersion: ${family}/v2\n---\n\n${body}`;
      expect((await run(root, "read", path)).stdout).toBe(expected);
      expect((await run(root, "check", path)).code).toBe(0);
      expect(await readFile(join(root, path), "utf8")).toBe(expected);
    }
    const path = "docs/adr/0001-queue.md";
    const before = await readFile(join(root, path), "utf8");
    expect((await run(root, "status", path, { status: "accepted" })).code).toBe(0);
    expect(await readFile(join(root, path), "utf8")).toBe(before.slice(0, 4) + "status: accepted\n" + before.slice(4));
    const current = await readFile(join(root, path), "utf8");
    expect((await run(root, "status", path, { status: "unknown" })).code).not.toBe(0);
    expect(await readFile(join(root, path), "utf8")).toBe(current);
    const unsafe = "---\ncustom: -0\n---\n\n" + fixtures[0][2];
    await writeFile(join(root, "CONTEXT.md"), unsafe);
    expect((await run(root, "upgrade", "CONTEXT.md")).code).not.toBe(0);
    expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(unsafe);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 90000);

test("block status changes preserve indicators, comments, final boundaries and decision bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-scalars-"));
  try {
    await mkdir(join(root, "docs/adr"), { recursive: true });
    const path = "docs/adr/0002-scalar.md";
    for (const identity of ["", "schemaVersion: architecture-decision/v2\n"]) {
      for (const indicator of [">-", "|-", ">- # keep indicator", "|- # keep indicator"]) {
        for (const following of ["", "custom: authored\n"]) {
          const original = `---\n${identity}status: ${indicator}\n  proposed\n${following}---\n\n${fixtures[3][2]}`;
          await writeFile(join(root, path), original);
          const result = await run(root, "status", path, { status: "accepted" });
          expect(result.stderr).toBe(""); expect(result.code).toBe(0);
          const current = identity ? original : original.replace("---\n", "---\nschemaVersion: architecture-decision/v2\n");
          expect(await readFile(join(root, path), "utf8")).toBe(current.replace("  proposed\n", "  accepted\n"));
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 180000);

test("canonical labels exclude inline emphasis and sections outside Language", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-labels-"));
  try {
    for (const identity of ["", "---\nschemaVersion: domain-glossary/v2\n---\n\n"]) {
      const original = identity + "# Sales\n\n## Language\n\n### Documents\n\n**Invoice**:\nA **required** payment request.\n\n**Credit**:\nA **required** reduction.\n\n## Notes\n\n**Invoice**:\nNot a glossary entry.\n";
      await writeFile(join(root, "CONTEXT.md"), original);
      expect((await run(root, "check", "CONTEXT.md")).code).toBe(0);
      expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(original);
      const duplicate = original.replace("**Credit**:", "**Invoice**:");
      await writeFile(join(root, "CONTEXT.md"), duplicate);
      expect((await run(root, "check", "CONTEXT.md")).code).not.toBe(0);
      expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(duplicate);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 90000);

test("approved glossary corrections upgrade first and preserve unrelated authored content", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-corrections-"));
  try {
    for (const identity of ["", "schemaVersion: domain-glossary/v2\n"]) {
      const original = `---\n${identity}# metadata comment\ncustom: 'keep'\n---\n\n# Sales\n\n## Language\n\n**Invoice**:\nA café payment request. [Details](invoice.md).\n<!-- keep entry comment -->\n_Avoid_: Bill\n\n**Credit**:\nA payment request reduction.\n\n## Notes\n\nKeep authored prose.\n`;
      await writeFile(join(root, "CONTEXT.md"), original);
      const result = await run(root, "correct", "CONTEXT.md", { term: "Invoice", from: "payment request", to: "request for payment" });
      expect(result.stderr).toBe(""); expect(result.code).toBe(0);
      const current = identity ? original : original.replace("---\n", "---\nschemaVersion: domain-glossary/v2\n");
      expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(current.replace("café payment request", "café request for payment"));
      for (const request of [
        { term: "Missing", from: "payment request", to: "correction" },
        { term: "Invoice", from: "absent", to: "correction" },
        { term: "Invoice", from: "Details", to: "replacement" },
        { term: "Invoice", from: "keep entry comment", to: "replacement" },
        { term: "Invoice", from: "payment request", to: "" },
        { term: "Invoice", from: "payment request", to: "correction", extra: true },
      ]) {
        await writeFile(join(root, "CONTEXT.md"), original);
        expect((await run(root, "correct", "CONTEXT.md", request)).code).not.toBe(0);
        expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(original);
      }
      const ambiguous = original.replace("café payment request", "café payment request and payment request");
      await writeFile(join(root, "CONTEXT.md"), ambiguous);
      expect((await run(root, "correct", "CONTEXT.md", { term: "Invoice", from: "payment request", to: "correction" })).code).not.toBe(0);
      expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(ambiguous);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 180000);

test("glossary append inserts addressable terms before same or higher trailing headings", async () => {
  const root = await mkdtemp(join(tmpdir(), "domain-insertion-"));
  try {
    for (const identity of ["", "schemaVersion: domain-glossary/v2\n"]) {
      for (const higher of [false, true]) {
        const prefix = `---\n${identity}# metadata comment\ncustom: 'keep spelling'\n---\n\n${higher ? "" : "# Sales\n\n"}## Language\n\n### Documents\n\n**Invoice**:\nA café payment request. [Details](invoice.md).\n<!-- keep entry comment -->\n_Avoid_: Bill\n\n`;
        const suffix = `${higher ? "#" : "##"} Notes\n\nKeep this note. [Link](notes.md).\n<!-- trailing comment -->\n`;
        const original = prefix + suffix;
        await writeFile(join(root, "CONTEXT.md"), original);
        const duplicate = await run(root, "append", "CONTEXT.md", { text: "**Invoice**:\nDuplicate.\n" });
        expect(duplicate.code).not.toBe(0);
        expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(original);
        const addition = "**Credit**:\nA reduction.\n";
        const appended = await run(root, "append", "CONTEXT.md", { text: addition });
        expect(appended.stderr).toBe(""); expect(appended.code).toBe(0);
        const currentPrefix = identity ? prefix : prefix.replace("---\n", "---\nschemaVersion: domain-glossary/v2\n");
        const expected = currentPrefix + "\n" + addition + "\n" + suffix;
        expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(expected);
        const corrected = await run(root, "correct", "CONTEXT.md", { term: "Credit", from: "reduction", to: "adjustment" });
        expect(corrected.stderr).toBe(""); expect(corrected.code).toBe(0);
        expect(await readFile(join(root, "CONTEXT.md"), "utf8")).toBe(expected.replace("A reduction.", "A adjustment."));
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 180000);
