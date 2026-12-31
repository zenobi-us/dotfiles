// Pause real writers after lock acquisition; only isolated children patch filesystem calls.
import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml@^2.8.1";
import { ideaOperation } from "./ideas.ts";
import { explorationOperation, type Selection } from "./explorations.ts";
import { markdown } from "./destinations.ts";
import { upgradeRecords } from "./record-migration.ts";
import { safeUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import type { Correction } from "./corrections.ts";

const roots: string[] = [];
const skill = fileURLToPath(new URL("..", import.meta.url));
const owner = "file:scripts/coverage-upgrade.ts";
const modules = {
  ideas: new URL("./ideas.ts", import.meta.url).href,
  explorations: new URL("./explorations.ts", import.meta.url).href,
  upgrades: new URL("../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts", import.meta.url).href,
};
type Idea = { path: string; ref: string; sha256: string; source: string; record: { original: string; concepts: Record<string, unknown>[]; conversion: unknown; corrections: { proposals: Correction[] } } };
type Writer = "correction" | "attachment";
type Fixture = {
  root: string;
  options: { repository: string; sharedContextBase: string };
  idea: Idea;
  request: Record<string, unknown>;
  proposal?: Correction;
  exploration?: { path: string; ref: string; sha256: string };
  alias: string;
};
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

async function fixture(writer: Writer): Promise<Fixture> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "artifact-contention-")); roots.push(root);
  const repository = path.join(root, "repository");
  await fs.mkdir(repository);
  execFileSync("git", ["init", "-q", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", "https://example.invalid/contention/fixture.git"]);
  const options = { repository, sharedContextBase: path.join(root, "shared") };
  await fs.mkdir(path.join(repository, "docs/agents"), { recursive: true });
  markdown(["-I", "raw", "-F", "raw", "-o", path.join(repository, "docs/agents/issue-tracker.md"), 'import "github.com/harehare/okf.mq" | .'], "---\nbackend: local-markdown\nissue-root: tracker/tickets\ninitiative-root: tracker/initiatives\n---\n");
  const created = await ideaOperation(options, "create", "notes", {
    schemaVersion: "tracker-idea/v1", id: "notes", title: "Notes", original: "Keep notes.", expansion: "Keep exact notes.",
    concepts: [{ id: "keep", text: "Keep notes", custom: "retain" }], suggestions: [], relationships: [], custom: { authored: true },
  });
  const idea = (created.ideas as Idea[])[0]!;
  const match = idea.source.match(/^---\n([\s\S]*?)\n---\n/)!;
  const document = parseDocument(match[1]);
  document.set("conversion", { schemaVersion: "tracker-coverage/v1", proposals: [] });
  markdown(["-I", "raw", "-F", "raw", "-o", idea.path, 'import "github.com/harehare/okf.mq" | .'], `---\n${document.toString()}---\nAuthored body.  \n`);
  const read = async () => (await ideaOperation(options, "read", "notes")).ideas as Idea[];
  let request: Record<string, unknown>;
  let exploration: { path: string; ref: string; sha256: string } | undefined;
  let proposal: Correction | undefined;
  if (writer === "correction") {
    const proposed = await ideaOperation(options, "propose-correction", "notes", {
      expected_sha256: (await read())[0]!.sha256,
      analysis: { adjustment: "Keep exact notes", intent_comparison: "Preserve the same note retention intent.", classification: "accuracy" },
      changes: [{ concept_id: "keep", text: "Keep exact notes", meaning_changed: false, coverage_changed: false, explanation: "Accuracy only; retain meaning and coverage." }],
    });
    proposal = proposed.proposal as Correction;
    request = { expected_sha256: (await read())[0]!.sha256, proposal_id: proposal.id,
      confirmation: { approved: true, question: proposal.question, answer: { text: "Approve the exact accuracy correction.", source: "simulated-current-correction-answer" } } };
  } else {
    const prepared = await explorationOperation(options, "prepare", { idea_ref: idea.ref });
    const saved = await explorationOperation(options, "persist", {
      schemaVersion: "tracker-exploration/v1", id: "research", kind: "research", title: "Retention evidence", selection: prepared.selection as Selection,
      status: "completed", findings: [{ concept_id: "keep", summary: "Retain exact notes.", citations: [{ title: "Source", url: "https://example.invalid/retention" }] }], questions: [],
    });
    exploration = saved.exploration as typeof exploration;
    request = { idea_ref: idea.ref, id: "research", expected_sha256: exploration!.sha256 };
  }
  const before = (await read())[0]!;
  const alias = path.join(root, "selected-ideas");
  await fs.symlink(path.dirname(idea.path), alias);
  return { root, options, idea: before, request, proposal, exploration, alias: path.join(alias, "notes.md") };
}
function ownerCall(f: Fixture, writer: Writer): Promise<Record<string, unknown>> {
  return writer === "correction" ? ideaOperation(f.options, "correct", "notes", f.request) : explorationOperation(f.options, "attach", f.request);
}

async function pausedWriter(f: Fixture, writer: Writer | "upgrade", artifact: string) {
  const child = spawn(process.execPath, ["--install=fallback", "-e", `
    import { promises as fs } from "node:fs";
    const open = fs.open.bind(fs);
    fs.open = async (file, ...args) => {
      const handle = await open(file, ...args);
      if (String(file) === ${JSON.stringify(`${f.idea.path}.contract-upgrade.lock`)} && args[0] === "wx") {
        console.log("locked");
        const gate = Promise.withResolvers();
        process.stdin.once("data", gate.resolve);
        await gate.promise;
        process.stdin.pause();
      }
      return handle;
    };
    // Install the child-only barrier before the shared writer binds named fs imports.
    const { ideaOperation } = await import(${JSON.stringify(modules.ideas)});
    const { explorationOperation } = await import(${JSON.stringify(modules.explorations)});
    const { safeUpgrade } = await import(${JSON.stringify(modules.upgrades)});
    const result = ${writer === "upgrade"
      ? `await safeUpgrade(${JSON.stringify({ skill, owner, artifact, operation: "upgrade" })})`
      : writer === "correction"
        ? `await ideaOperation(${JSON.stringify(f.options)}, "correct", "notes", ${JSON.stringify(f.request)})`
        : `await explorationOperation(${JSON.stringify(f.options)}, "attach", ${JSON.stringify(f.request)})`};
    console.log(JSON.stringify(result));
  `], { env: process.env, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += chunk; });
  const completion = Promise.withResolvers<number | null>();
  child.once("exit", completion.resolve); child.once("error", completion.reject);
  const exit = completion.promise;
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const first = await lines.next();
  if (first.value !== "locked") throw new Error(`Writer did not reach its artifact lock: ${first.value}; ${stderr}`);
  return async () => {
    child.stdin.end("release\n");
    const output: string[] = [];
    for await (const line of { [Symbol.asyncIterator]: () => lines }) output.push(line);
    expect(await exit).toBe(0);
    expect(stderr).toBe("");
    return JSON.parse(output.join("\n"));
  };
}

for (const writer of ["correction", "attachment"] as const) for (const alias of [false, true]) for (const first of ["upgrade", "owner"] as const) test(
  `selected coverage upgrades contend with ${writer}: ${first} first, ancestor alias=${alias}`,
  async () => {
    const f = await fixture(writer);
    const artifact = alias ? f.alias : f.idea.path;
    const researchBytes = f.exploration ? await fs.readFile(f.exploration.path, "utf8") : undefined;
    const release = await pausedWriter(f, first === "upgrade" ? "upgrade" : writer, artifact);
    let winner: Record<string, unknown>;
    try {
      if (first === "upgrade") {
        if (writer === "correction") await expect(ownerCall(f, writer)).rejects.toThrow("EEXIST");
        else expect(await ownerCall(f, writer)).toMatchObject({ ok: false, persisted: true, attached: false, exploration: { ref: f.exploration!.ref } });
      } else await expect(safeUpgrade({ skill, owner, artifact, operation: "upgrade" })).rejects.toThrow("EEXIST");
      expect(await fs.readFile(f.idea.path, "utf8")).toBe(f.idea.source);
      if (researchBytes) expect(await fs.readFile(f.exploration!.path, "utf8")).toBe(researchBytes);
    } finally { winner = await release(); }
    let after = (await ideaOperation(f.options, "read", "notes")).ideas as Idea[];
    if (first === "upgrade") {
      expect(winner!).toMatchObject({ status: "completed", changed: true, from: "tracker-coverage/v1", to: "tracker-coverage/v3" });
      expect(after[0]!.source).toBe(f.idea.source.replace("tracker-coverage/v1", "tracker-coverage/v3"));
      expect(after[0]!.record.corrections).toEqual(f.idea.record.corrections);
      expect(after[0]!.record.concepts).toEqual(f.idea.record.concepts);
      if (writer === "attachment") {
        expect(await ownerCall(f, writer)).toMatchObject({ ok: false, persisted: true, attached: false });
        expect(await fs.readFile(f.idea.path, "utf8")).toBe(after[0]!.source);
      }
    } else {
      expect(winner!).toMatchObject({ ok: true, ...(writer === "attachment" ? { persisted: true, attached: true } : {}) });
      const saved = after[0]!;
      if (writer === "correction") {
        expect(saved.record.concepts[0]).toMatchObject({ id: "keep", text: "Keep exact notes", custom: "retain" });
        expect(saved.record.corrections.proposals.at(-1)).toEqual({ ...f.proposal!, confirmation: f.request.confirmation as Correction["confirmation"] });
        expect(winner!.changes).not.toBeNull();
      } else expect(saved.record.concepts[0]!.evidence_links).toEqual([{ label: "CITATION", ref: f.exploration!.ref, exploration_id: "research" }]);
      expect(await safeUpgrade({ skill, owner, artifact, operation: "upgrade" })).toMatchObject({ status: "completed", changed: true });
      after = (await ideaOperation(f.options, "read", "notes")).ideas as Idea[];
      expect(after[0]!.source).toBe(saved.source.replace("tracker-coverage/v1", "tracker-coverage/v3"));
    }
    expect(after[0]!.record.original).toBe(f.idea.record.original);
    expect(after[0]!.source).toEndWith("Authored body.  \n");
    if (researchBytes) expect(await fs.readFile(f.exploration!.path, "utf8")).toBe(researchBytes);
    await expect(fs.access(`${f.idea.path}.lock`)).rejects.toThrow();
    await expect(fs.access(`${f.idea.path}.contract-upgrade.lock`)).rejects.toThrow();
  }, 30_000,
);

for (const writer of ["correction", "attachment"] as const) test(`artifact lock cleanup preserves saved ${writer} outcome and approved provenance`, async () => {
  const f = await fixture(writer);
  const child = spawn(process.execPath, ["--install=fallback", "-e", `
    import { promises as fs } from "node:fs";
    import { ideaOperation } from ${JSON.stringify(modules.ideas)};
    import { explorationOperation } from ${JSON.stringify(modules.explorations)};
    const unlink = fs.unlink.bind(fs), attempts = [];
    fs.unlink = async file => {
      attempts.push(String(file));
      await unlink(file);
      if (String(file) === ${JSON.stringify(`${f.idea.path}.contract-upgrade.lock`)}) throw new Error("simulated artifact cleanup failure after publication");
    };
    const result = ${writer === "correction"
      ? `await ideaOperation(${JSON.stringify(f.options)}, "correct", "notes", ${JSON.stringify(f.request)})`
      : `await explorationOperation(${JSON.stringify(f.options)}, "attach", ${JSON.stringify(f.request)})`};
    console.log(JSON.stringify({ result, attempts }));
  `], { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
  const completion = Promise.withResolvers<number | null>();
  child.once("exit", completion.resolve); child.once("error", completion.reject);
  const exit = completion.promise;
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
  expect(await exit).toBe(0); expect(stderr).toBe("");
  const { result, attempts } = JSON.parse(stdout);
  expect(result).toMatchObject({ ok: false, cleanup_errors: [{ file: `${f.idea.path}.contract-upgrade.lock`, operation: "unlink" }] });
  expect(result.error).toContain("simulated artifact cleanup failure after publication");
  expect(attempts).toEqual([`${f.idea.path}.contract-upgrade.lock`, `${f.idea.path}.lock`]);
  const saved = ((await ideaOperation(f.options, "read", "notes")).ideas as Idea[])[0]!;
  if (writer === "correction") {
    expect(result.changes.fields.concepts[0].text).toBe("Keep exact notes");
    expect(saved.record.corrections.proposals.at(-1)).toEqual({ ...f.proposal!, confirmation: f.request.confirmation as Correction["confirmation"] });
    expect(saved.record.concepts[0]!.text).toBe("Keep exact notes");
  } else {
    expect(result).toMatchObject({ persisted: true, attached: true });
    expect(saved.record.concepts[0]!.evidence_links).toEqual([{ label: "CITATION", ref: f.exploration!.ref, exploration_id: "research" }]);
    expect(await fs.readFile(f.exploration!.path, "utf8")).toContain("Retain exact notes.");
  }
  expect(saved.record.original).toBe(f.idea.record.original);
  expect(saved.record.conversion).toEqual(f.idea.record.conversion);
}, 30_000);

test("generic selected record upgrades refuse ideas before publication", async () => {
  const f = await fixture("correction");
  await expect(upgradeRecords(f.options, [f.idea.path])).rejects.toThrow("canonical ticket files and initiative");
  await expect(safeUpgrade({ skill, owner: "file:scripts/record-upgrade.ts", artifact: f.alias, operation: "upgrade" })).rejects.toThrow();
  expect(await fs.readFile(f.idea.path, "utf8")).toBe(f.idea.source);
  expect(((await ideaOperation(f.options, "read", "notes")).ideas as Idea[])[0]!.record.corrections).toEqual(f.idea.record.corrections);
}, 30_000);
