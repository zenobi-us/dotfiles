// Exercise conversion through public tracker owners, never source-text assertions.
import { afterEach, expect, spyOn, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ideaOperation } from "./ideas.ts";
import { explorationOperation, type Selection } from "./explorations.ts";
import type { Grilling } from "./grilling.ts";
import { coverageOperation } from "./coverage.ts";
import { destinationOperation, markdown, readDestination } from "./destinations.ts";
import { checkRecord, updateRecord } from "./record-migration.ts";
import { parseDocument } from "yaml@^2.8.1";
import type { Correction } from "./corrections.ts";
import type { Coverage } from "./coverage-schema.ts";
import { safeUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";

const roots: string[] = [];
const cli = fileURLToPath(new URL("./records.ts", import.meta.url));
type Fixture = { root: string; repository: string; sharedContextBase: string; ref: string; idea: Idea };
type Idea = { ref: string; path: string; sha256: string; source: string; status: string; counts: { covered: number; total: number }; record: { repository: string; status: string; original: string; suggestions: string[]; conversion?: Coverage; concepts: { id: string; text: string }[] } };
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "coverage-")); roots.push(root);
  const repository = path.join(root, "repository");
  await fs.mkdir(repository);
  execFileSync("git", ["init", "-q", repository]);
  execFileSync("git", ["-C", repository, "remote", "add", "origin", "https://example.invalid/coverage/fixture.git"]);
  await fs.mkdir(path.join(repository, "docs/agents"), { recursive: true });
  markdown(["-I", "raw", "-F", "raw", "-o", path.join(repository, "docs/agents/issue-tracker.md"), 'import "github.com/harehare/okf.mq" | .'], "---\nbackend: local-markdown\nissue-root: tracker/tickets\ninitiative-root: tracker/initiatives\n---\n# Isolated tracker fixture\n");
  await fs.writeFile(path.join(repository, ".context-routes.toml"), 'schemaVersion = "shared-context-routes/v3"\n' + ["alignment", "tickets", "initiatives", "workflows", "evidence", "sources"].map(kind => `[records.${kind}]\nadapter = "markdown"\nstore = "${["tickets", "initiatives"].includes(kind) ? "shared" : "repository"}"`).join("\n"));
  const options = { repository, sharedContextBase: path.join(root, "shared") };
  const result = await ideaOperation(options, "create", "notes", { schemaVersion: "tracker-idea/v1", id: "notes", title: "Notes", original: "  Keep and reopen notes.  ", expansion: "Notes remain available.", concepts: [{ id: "keep", text: "Keep notes", checked: true }, { id: "reopen", text: "Reopen notes" }], suggestions: ["Search notes someday"], relationships: [{ kind: "initiative", name: "Notes", ref: "shared://tracker/initiatives/notes/index.md" }] });
  const idea = (result.ideas as Idea[])[0]!;
  return { ...options, root, ref: idea.ref, idea };
}
function approvedBreakdown(destinations: unknown[]) {
  return { destinations, confirmation: { approved: true, question: "Approve these exact simulated slices and direct blockers?", answer: { text: "Yes, this complete breakdown.", source: "simulated-test-breakdown-approval" } } };
}
async function read(f: Fixture): Promise<Idea> {
  const result = await ideaOperation(f, "read", "notes");
  const ideas = result.ideas as Idea[];
  return ideas[0]!;
}
async function call(f: Fixture, operation: string, input: Record<string, unknown> = {}) {
  const idea = await read(f);
  const request: Record<string, unknown> = { idea_ref: f.ref, invocation: "/to-spec", expected_sha256: idea.sha256, ...input };
  if (operation === "write" && request.invocation === "/to-tickets" && input.destination) {
    Object.assign(request, { breakdown: approvedBreakdown([input.destination]) });
    delete request.destination;
  }
  return coverageOperation(f, operation, request);
}
async function grill(f: Fixture, ids = ["keep", "reopen"], prefix = "grill", resolves: Record<string, { ref: string; exploration_id: string }[]> = {}) {
  const prepared = await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ids });
  let record: Grilling = { schemaVersion: "tracker-exploration/v2", id: `${prefix}-start`, kind: "grilling", title: "Deterministic simulated answers", selection: prepared.selection as Selection, meanings: prepared.meanings as Record<string, string>, status: "running", turns: [], conclusions: [], suggestions: [] };
  let sequence = 0;
  const save = async () => {
    const saved = (await explorationOperation(f, "persist", record)).exploration as { id: string; sha256: string; record: Grilling };
    record = { ...structuredClone(saved.record), id: `${prefix}-${++sequence}`, previous: { id: saved.id, sha256: saved.sha256 } };
    return saved;
  };
  await save();
  for (const id of ids) {
    record.turns.push({ concept_id: id, question: `What does ${id} require?` }); await save();
    record.turns.at(-1)!.answer = { text: "Preserve notes and reopen by canonical reference.", source: `simulated-test-answer:${prefix}:${id}` }; await save();
  }
  record.status = "proposed";
  record.conclusions = ids.map(concept_id => ({ concept_id, text: "The concept is confirmed.", resolves: resolves[concept_id] ?? [] })); await save();
  let saved;
  for (const [index, id] of ids.entries()) {
    record.conclusions[index]!.confirmation = { approved: true, question: "Confirm this simulated conclusion?", answer: { text: "Yes", source: `simulated-test-grilling-confirmation:${prefix}:${id}` } };
    if (index === ids.length - 1) record.status = "confirmed";
    saved = await save();
  }
  await explorationOperation(f, "resolve", { idea_ref: f.ref, id: saved!.id, expected_sha256: saved!.sha256 });
}
function destination(kind: "initiative" | "ticket" = "initiative") {
  return { operation: "create", kind, id: "notes", record: { schemaVersion: `tracker-${kind}/v2`, id: "notes", title: "Notes", ...(kind === "ticket" ? { work_status: "unclaimed", blocked_by: [] } : {}) }, body: "\n## Solution\n\nKeep notes and reopen by canonical reference.\n\n## Out of Scope\n\nSearch is not required.\n\n## Tickets\n\n## Comments\n\nPreserve this discussion.\n" };
}
async function propose(f: Fixture, ids = ["keep", "reopen"], kind: "initiative" | "ticket" = "initiative") {
  const saved = await readDestination(f, kind, "notes");
  return call(f, "propose", { mappings: ids.map(concept_id => ({ concept_id, explanation: `The saved Solution covers ${concept_id}.`, destinations: [{ kind, id: "notes", ref: saved.ref }] })) });
}
function coverageAnswer(proposed: Record<string, unknown>) {
  const proposal = proposed.proposal as { id: string; question: string };
  return { approved: true, question: proposal.question, answer: { text: "Yes, all mappings in this proposal.", source: `simulated-test-coverage-confirmation:${proposal.id}` } };
}
async function confirm(f: Fixture, proposed: Record<string, unknown>) {
  const proposal = proposed.proposal as { id: string };
  return call(f, "confirm", { proposal_id: proposal.id, confirmation: coverageAnswer(proposed) });
}

async function correction(f: Fixture, text: string, meaning_changed = true, coverage_changed = false) {
  const current = await read(f);
  return await ideaOperation(f, "propose-correction", "notes", {
    expected_sha256: current.sha256,
    analysis: { adjustment: text, intent_comparison: "Compare the simulated adjustment with Keep and reopen notes and both confirmed concepts.", classification: meaning_changed || coverage_changed ? "changed-meaning" : "accuracy" },
    changes: [{ concept_id: "keep", text, meaning_changed, coverage_changed, explanation: "The simulated user decides the disclosed meaning and coverage consequences." }],
  });
}
async function approveCorrection(f: Fixture, proposed: Record<string, unknown>, source?: string) {
  const proposal = proposed.proposal as Correction;
  return ideaOperation(f, "correct", "notes", {
    expected_sha256: (await read(f)).sha256, proposal_id: proposal.id,
    confirmation: { approved: true, question: proposal.question, answer: { text: "Approve these exact simulated correction consequences.", source: source ?? `simulated-correction-answer:${proposal.id}` } },
  });
}

function plannedTicket(id: string, blocked_by: string[] = [], parent?: string) {
  return { operation: "create", kind: "ticket", id, record: { schemaVersion: "tracker-ticket/v2", id, title: id, work_status: "unclaimed", blocked_by, ...(parent ? { parent } : {}) }, body: "\n## What to build\n\nKeep and reopen notes.\n\n## Acceptance criteria\n\nPersist and reopen by canonical reference.\n\n## Comments\n\nKeep this ticket discussion.\n" };
}

test("mixed ticket breakdown is wholly gated before existing updates or new writes", async () => {
  const f = await fixture();
  await destinationOperation(f, "create", plannedTicket("existing"));
  const before = await readDestination(f, "ticket", "existing");
  const breakdown = approvedBreakdown([{ operation: "update", kind: "ticket", id: "existing", expected_sha256: before.sha256, sections: { "What to build": "Retain every note." } }, plannedTicket("new")]);
  expect(await call(f, "write", { invocation: "/to-tickets", breakdown })).toMatchObject({ ok: false, persisted: false, affected_concepts: ["keep", "reopen"] });
  expect((await readDestination(f, "ticket", "existing")).source).toBe(before.source);
  await expect(readDestination(f, "ticket", "new")).rejects.toThrow();
}, 30_000);

test("ticket breakdown requires its own approval; a coverage answer does not disclose slices", async () => {
  const f = await fixture(); await grill(f);
  const destinations = [plannedTicket("new")];
  for (const confirmation of [{ approved: false }, { approved: true, question: "Approve?", answer: { text: "", source: "simulated" } }]) {
    await expect(call(f, "write", { invocation: "/to-tickets", breakdown: { destinations, confirmation } })).rejects.toThrow();
  }
  await expect(call(f, "write", { invocation: "/to-tickets", confirmation: approvedBreakdown([]).confirmation })).rejects.toThrow();
  await expect(readDestination(f, "ticket", "new")).rejects.toThrow();
}, 30_000);

for (const scenario of ["duplicate", "self", "cycle", "missing", "ambiguous", "outside-cycle"] as const) test(`complete ticket breakdown rejects ${scenario} before any destination write`, async () => {
  const f = await fixture();
  let destinations = [plannedTicket("a"), plannedTicket("b", ["a"])];
  if (scenario === "duplicate") destinations.push(plannedTicket("a"));
  if (scenario === "self") destinations[0] = plannedTicket("a", ["a"]);
  if (scenario === "cycle") destinations[0] = plannedTicket("a", ["b"]);
  if (scenario === "missing") destinations[0] = plannedTicket("a", ["missing"]);
  if (scenario === "outside-cycle") {
    await destinationOperation(f, "create", plannedTicket("outside"));
    await destinationOperation(f, "create", plannedTicket("existing", ["outside"]));
    const outside = await readDestination(f, "ticket", "outside");
    destinations = [plannedTicket("a", ["existing"])];
    const update = { operation: "update", kind: "ticket", id: "outside", expected_sha256: outside.sha256, planning: { blocked_by: ["a"] } };
    await expect(destinationOperation(f, "batch", { destinations: [...destinations, update] })).rejects.toThrow("cycle");
  } else {
    if (scenario === "ambiguous") {
      await destinationOperation(f, "create", plannedTicket("outside"));
      const saved = await readDestination(f, "ticket", "outside");
      markdown(["-I", "raw", "-F", "raw", "-o", path.join(path.dirname(saved.path), "alias.md"), 'import "github.com/harehare/okf.mq" | .'], saved.source);
      destinations[0] = plannedTicket("a", ["outside"]);
    }
    await expect(destinationOperation(f, "batch", { destinations })).rejects.toThrow(/unique|duplicate|cycle|not found|ambiguous/);
  }
  await expect(readDestination(f, "ticket", "a")).rejects.toThrow();
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
}, 30_000);

test("mixed new and existing tickets join an existing initiative without changing work state, specification or siblings", async () => {
  const f = await fixture(); await grill(f);
  const initiative = destination();
  initiative.record = { ...initiative.record, custom: { retained: true } } as typeof initiative.record;
  await destinationOperation(f, "create", initiative);
  await destinationOperation(f, "create", plannedTicket("sibling", [], "notes"));
  await destinationOperation(f, "create", plannedTicket("existing"));
  await updateRecord(f, "ticket", "existing", { fields: { work_status: "claimed" } });
  const before = await readDestination(f, "initiative", "notes");
  const sibling = await readDestination(f, "ticket", "sibling");
  const existing = await readDestination(f, "ticket", "existing");
  const breakdown = approvedBreakdown([
    { operation: "update", kind: "ticket", id: "existing", expected_sha256: existing.sha256, sections: { "What to build": "Retain every note until explicit deletion." }, planning: { parent: "notes", sequence: 9 } },
    { ...plannedTicket("new", ["existing"], "notes"), record: { ...plannedTicket("new", ["existing"], "notes").record, sequence: 1 } },
  ]);
  const result = await call(f, "write", { invocation: "/to-tickets", breakdown });
  expect(result).toMatchObject({ ok: true, persisted: true });
  expect(result.tickets).toEqual(expect.arrayContaining([expect.objectContaining({ id: "existing", state: "claimed", blocked_by: [] }), expect.objectContaining({ id: "new", state: "unclaimed", blocked_by: ["existing"] })]));
  expect((result.tickets as { id: string }[]).filter(ticket => ticket.id === "existing")).toHaveLength(1);
  const after = await readDestination(f, "initiative", "notes");
  expect(after.source).toContain("retained: true");
  expect(after.source).toContain("Keep notes and reopen by canonical reference.");
  expect(after.source).toContain("Search is not required.");
  expect(after.source).toContain("Preserve this discussion.");
  expect((await readDestination(f, "ticket", "sibling")).source).toBe(sibling.source);
  expect(after.source).toContain("- [sibling](../../tickets/sibling.md)");
  expect(after.source).toContain("- [existing](../../tickets/existing.md)");
  expect(after.source).toContain("- [new](../../tickets/new.md)");
  expect(before.source).not.toContain("- [new]");
  expect((await readDestination(f, "ticket", "existing")).source).toContain("Keep this ticket discussion.");
  expect(await checkRecord(f, "initiative", "notes")).toMatchObject({ initiatives: [{ children: expect.arrayContaining([expect.objectContaining({ id: "sibling" }), expect.objectContaining({ id: "existing" }), expect.objectContaining({ id: "new" })]) }] });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
}, 30_000);

test("inconsistent or missing optional membership rejects the whole mixed plan", async () => {
  const f = await fixture();
  await destinationOperation(f, "create", destination());
  const parent = await readDestination(f, "initiative", "notes");
  markdown(["-I", "raw", "-F", "raw", "-o", parent.path, 'import "github.com/harehare/okf.mq" | .'], parent.source.replace("## Tickets\n", "## Tickets\n\n- [Missing](../../tickets/missing.md)\n"));
  const corrupted = await fs.readFile(parent.path, "utf8");
  for (const id of ["notes", "absent"]) {
    await expect(destinationOperation(f, "batch", { destinations: [plannedTicket("new", [], id), plannedTicket("independent")] })).rejects.toThrow();
    await expect(readDestination(f, "ticket", "independent")).rejects.toThrow();
  }
  expect(await fs.readFile(parent.path, "utf8")).toBe(corrupted);
}, 30_000);

test("partial membership write failure reports exactly persisted tickets and cannot complete coverage", async () => {
  const f = await fixture(); await grill(f);
  await destinationOperation(f, "create", destination());
  const parent = await readDestination(f, "initiative", "notes");
  const rename = fs.rename.bind(fs);
  const failure = spyOn(fs, "rename").mockImplementation(async (from, to) => {
    if (to === parent.path) throw new Error("simulated membership persistence failure");
    await rename(from, to);
  });
  let result: Record<string, unknown>;
  try {
    result = await call(f, "write", { invocation: "/to-tickets", breakdown: approvedBreakdown([plannedTicket("new", [], "notes")]) });
  } finally { failure.mockRestore(); }
  expect(result!).toMatchObject({ ok: false, persisted: true, persisted_records: [{ id: "new" }], validation: { status: "failed" } });
  expect(result!.references).toEqual([(result!.persisted_records as { ref: string }[])[0]!.ref]);
  expect(await fs.readFile(parent.path, "utf8")).toBe(parent.source);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  await expect(call(f, "propose", { mappings: [{ concept_id: "keep", explanation: "Cannot cover invalid membership.", destinations: [{ kind: "ticket", id: "new", ref: (result!.references as string[])[0] }] }] })).rejects.toThrow();
}, 30_000);

for (const split of [false, true]) test(`ticket coverage requires published membership on both sides${split ? " across stores" : ""}`, async () => {
  const f = await fixture(); await grill(f);
  if (split) {
    const routes = path.join(f.repository, ".context-routes.toml");
    await fs.writeFile(routes, (await fs.readFile(routes, "utf8")).replace('[records.tickets]\nadapter = "markdown"\nstore = "shared"', '[records.tickets]\nadapter = "markdown"\nstore = "repository"'));
  }
  await destinationOperation(f, "create", destination());
  await destinationOperation(f, "create", plannedTicket("member", [], "notes"));
  const parent = await readDestination(f, "initiative", "notes");
  const child = await readDestination(f, "ticket", "member");
  const git = (root: string, ...args: string[]) => execFileSync("git", ["-C", root, ...args], { stdio: "pipe" });
  for (const root of new Set([parent.root, child.root])) {
    git(root, "init", "-q"); git(root, "config", "user.email", "fixture@example.invalid"); git(root, "config", "user.name", "Fixture");
  }
  git(child.root, "add", path.relative(child.root, child.path)); git(child.root, "commit", "-qm", "publish ticket only");
  const mappings = ["keep", "reopen"].map(concept_id => ({ concept_id, explanation: "The member ticket covers this concept.", destinations: [{ kind: "ticket", id: "member", ref: child.ref }] }));
  expect((await readDestination(f, "ticket", "member")).publication).toMatchObject({ status: "required", membership: [{ status: "required" }] });
  expect(await call(f, "propose", { invocation: "/to-tickets", mappings })).toMatchObject({ ok: false, persisted: false, publication: { status: "required" } });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  git(parent.root, "add", path.relative(parent.root, parent.path)); git(parent.root, "commit", "-qm", "publish initiative membership");
  const proposed = await call(f, "propose", { invocation: "/to-tickets", mappings });
  expect(proposed).toMatchObject({ ok: true });
  await confirm(f, proposed);
  git(parent.root, "add", "."); git(parent.root, "commit", "-qm", "publish confirmed idea");
  expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2 } });
  const current = await readDestination(f, "initiative", "notes");
  await destinationOperation(f, "update", { kind: "initiative", id: "notes", expected_sha256: current.sha256, sections: { Solution: "Retain and reopen notes with the same child membership." } });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  git(parent.root, "add", path.relative(parent.root, parent.path)); git(parent.root, "commit", "-qm", "publish updated parent");
  expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2 } });
}, 30_000);

test("published cross-store membership rejects unresolvable repository links", async () => {
  for (const split of [false, true]) {
    const f = await fixture(); await grill(f);
    if (split) {
      const routes = path.join(f.repository, ".context-routes.toml");
      await fs.writeFile(routes, (await fs.readFile(routes, "utf8")).replace('[records.tickets]\nadapter = "markdown"\nstore = "shared"', '[records.tickets]\nadapter = "markdown"\nstore = "repository"'));
    }
    await destinationOperation(f, "create", destination());
    await destinationOperation(f, "create", plannedTicket("member", [], "notes"));
    const parent = await readDestination(f, "initiative", "notes");
    const child = await readDestination(f, "ticket", "member");
    const git = (root: string, ...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/usr/bin/false", SSH_ASKPASS: "/usr/bin/false", GCM_INTERACTIVE: "never" }, stdio: "pipe" });
    const stores = [...new Set([parent.root, child.root])];
    for (const root of stores) {
      git(root, "init", "-q");
      git(root, "config", "user.email", "fixture@example.invalid");
      git(root, "config", "user.name", "Fixture");
      git(root, "add", ".");
      git(root, "commit", "-qm", "local membership");
    }
    const mappings = ["keep", "reopen"].map(concept_id => ({ concept_id, explanation: "The saved member covers this concept.", destinations: [{ kind: "ticket", id: "member", ref: child.ref }] }));
    await confirm(f, await call(f, "propose", { invocation: "/to-tickets", mappings }));
    const pending = await call(f, "propose", { invocation: "/to-tickets", mappings });
    git(parent.root, "add", "."); git(parent.root, "commit", "-qm", "local confirmed coverage");
    expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2 } });
    expect((await readDestination(f, "ticket", "member")).publication.status).toBe("local-only");
    for (const [index, root] of stores.entries()) {
      const remote = path.join(f.root, `publication-${index}.git`);
      execFileSync("git", ["init", "--bare", "-q", remote]);
      git(root, "remote", "add", "publish", remote);
      git(root, "push", "-qu", "publish", "HEAD:main");
    }
    if (!split) {
      expect((await readDestination(f, "ticket", "member")).publication.status).toBe("published");
      expect(await checkRecord(f, "initiative", "notes")).toMatchObject({ ok: true, initiatives: [{ children: [{ id: "member" }] }] });
      expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2 } });
      expect(await destinationOperation(f, "create", plannedTicket("later", [], "notes"))).toMatchObject({ ok: true, persisted: true });
      continue;
    }
    for (const [kind, id] of [["ticket", "member"], ["initiative", "notes"]] as const) {
      await expect(readDestination(f, kind, id)).rejects.toThrow(/publication destination/);
      await expect(checkRecord(f, kind, id)).rejects.toThrow(/publication destination/);
    }
    expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
    await expect(call(f, "propose", { invocation: "/to-tickets", mappings })).rejects.toThrow(/publication destination/);
    await expect(confirm(f, pending)).rejects.toThrow(/publication destination/);
    await expect(destinationOperation(f, "create", plannedTicket("later", [], "notes"))).rejects.toThrow(/publication destination/);
    await expect(fs.access(path.join(path.dirname(child.path), "later.md"))).rejects.toThrow();
    expect(await fs.readFile(parent.path, "utf8")).toBe(parent.source);
    const request = path.join(f.root, "read-member.json");
    await fs.writeFile(request, JSON.stringify({ kind: "ticket", id: "member" }));
    const result = spawnSync(cli, ["destination", "read", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({ operation: "destination read", ok: false, validation: { status: "failed" }, error: expect.stringContaining("publication destination") });
  }
}, 30_000);

for (const scenario of ["unlink", "close", "both", "partial", "idea-unlink", "primary", "acquire"] as const) test(
  `lock cleanup failure preserves exact persisted ticket results${scenario === "unlink" ? "" : `: ${scenario}`}`,
  async () => {
    const f = await fixture(); await grill(f);
    const idea = await read(f);
    const multiple = ["close", "both", "partial", "acquire"].includes(scenario);
    const destinations = [plannedTicket("first"), ...(multiple ? [plannedTicket("second", ["first"])] : [])];
    const request = path.join(f.root, "cleanup-request.json");
    await fs.writeFile(request, JSON.stringify({ idea_ref: f.ref, invocation: "/to-tickets", expected_sha256: scenario === "primary" ? "stale" : idea.sha256, breakdown: approvedBreakdown(destinations) }));
    const preload = path.join(f.root, "cleanup-preload.ts");
    const audit = path.join(f.root, "cleanup-audit.json");
    // Only the child process patches fs. Other tests keep their original module cache.
    await fs.writeFile(preload, `
      import { promises as fs, writeFileSync } from "node:fs";
      const scenario = ${JSON.stringify(scenario)};
      const ideaLock = ${JSON.stringify(`${idea.path}.lock`)};
      const acquired = [], attempts = [];
      const open = fs.open.bind(fs), unlink = fs.unlink.bind(fs), link = fs.link.bind(fs);
      fs.open = async (file, ...args) => {
        if (scenario === "acquire" && String(file).endsWith("/second.md.lock")) throw new Error("simulated lock acquisition failure");
        const handle = await open(file, ...args);
        if (String(file).endsWith(".lock")) {
          acquired.push(String(file));
          const close = handle.close.bind(handle);
          handle.close = async () => {
            attempts.push({ file: String(file), operation: "close" });
            await close();
            if (["close", "both"].includes(scenario) && String(file).endsWith("/second.md.lock")) throw new Error("simulated close failure");
          };
        }
        return handle;
      };
      fs.unlink = async file => {
        if (String(file).endsWith(".lock")) {
          attempts.push({ file: String(file), operation: "unlink" });
          const target = ["idea-unlink", "primary"].includes(scenario) ? file === ideaLock
            : String(file).endsWith(scenario === "partial" || scenario === "both" ? "/second.md.lock" : "/first.md.lock");
          if (scenario !== "close" && target) throw new Error("simulated unlink failure");
        }
        return unlink(file);
      };
      fs.link = async (from, to) => {
        if (scenario === "partial" && String(to).endsWith("/second.md")) throw new Error("simulated second persistence failure");
        return link(from, to);
      };
      process.on("exit", () => writeFileSync(${JSON.stringify(audit)}, JSON.stringify({ acquired, attempts })));
    `);
    const result = spawnSync(process.execPath, ["--preload", preload, cli, "coverage", "write", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
    expect(result.status).toBe(1);
    const output = JSON.parse(result.stdout);
    expect(output).toMatchObject({ schemaVersion: "tracker-result/v2", operation: "coverage write", ok: false, validation: { status: "failed" } });
    expect(result.stderr).not.toContain("Recovery JSON");
    const saved = ["primary", "acquire"].includes(scenario) ? [] : multiple && scenario !== "partial" ? ["first", "second"] : ["first"];
    expect(output.persisted).toBe(saved.length > 0);
    if (saved.length) {
      const persisted = await Promise.all(saved.map(async id => {
        const ticket = await readDestination(f, "ticket", id);
        return { kind: "ticket", id, ref: ticket.ref, sha256: ticket.sha256 };
      }));
      expect(output.persisted_records).toEqual(persisted);
      expect(Object.keys(output.changes.fields)).toEqual(persisted.map(item => item.ref));
      for (const item of persisted) expect(output.changes.fields[item.ref]).toEqual({ operation: "create", before_sha256: null, after_sha256: item.sha256 });
      expect(output.changes.dependency_edges_added).toEqual(saved.includes("second") ? [{ from: "second", to: "first" }] : []);
      expect(output.changes.dependency_edges_removed).toEqual([]);
      if (scenario === "partial") expect(output.references).toEqual(persisted.map(item => item.ref));
    } else {
      expect(output.changes).toBeNull();
      await expect(readDestination(f, "ticket", "first")).rejects.toThrow();
    }
    if (scenario === "partial") {
      expect(output.error).toContain("simulated second persistence failure");
      await expect(readDestination(f, "ticket", "second")).rejects.toThrow();
    }
    if (scenario === "primary") expect(output.error).toContain("Idea changed");
    if (scenario === "acquire") expect(output.error).toContain("simulated lock acquisition failure");
    const operations = output.cleanup_errors.map((item: { operation: string }) => item.operation);
    expect(operations).toEqual(scenario === "both" ? ["close", "unlink"] : [scenario === "close" ? "close" : "unlink"]);
    for (const operation of operations) expect(output.error).toContain(`simulated ${operation} failure`);
    const released = JSON.parse(await fs.readFile(audit, "utf8"));
    expect(released.attempts).toEqual(released.acquired.reverse().flatMap((file: string) => [{ file, operation: "close" }, { file, operation: "unlink" }]));
    expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  }, 30_000,
);

test("adding a missing specification section preserves frontmatter, existing intent and discussion", async () => {
  const f = await fixture();
  const ticket = plannedTicket("existing");
  ticket.body = "\n## What to build\nKeep the existing fixture intent.\n\n## Comments\nKeep the existing discussion.\n";
  await destinationOperation(f, "create", ticket);
  const before = await readDestination(f, "ticket", "existing");
  const result = await destinationOperation(f, "update", { kind: "ticket", id: "existing", expected_sha256: before.sha256, sections: { "Acceptance criteria": "Reopen the retained canonical record." } });
  expect(result).toMatchObject({ ok: true, tickets: [{ id: "existing", state: "unclaimed" }] });
  const saved = await readDestination(f, "ticket", "existing");
  expect(saved.source).toContain(before.source);
  expect(saved.source).toContain("## Acceptance criteria\n\nReopen the retained canonical record.");
}, 30_000);

test("public ticket batch CLI preserves operation identity, parentless status and fresh discovery", async () => {
  const f = await fixture();
  const request = path.join(f.root, "batch.json");
  await fs.writeFile(request, JSON.stringify({ destinations: [plannedTicket("first"), plannedTicket("second", ["first"])] }));
  const result = spawnSync(cli, ["destination", "batch", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toMatchObject({ operation: "destination batch", ok: true, tickets: [{ id: "first", state: "unclaimed" }, { id: "second", state: "unclaimed", blocked_by: ["first"] }], initiatives: [] });
  expect((await readDestination(f, "ticket", "first")).source).not.toContain("parent:");
  expect((await checkRecord(f, "ticket", "second")).graph).toContain("first");
}, 30_000);

for (const kind of ["initiative", "ticket"] as const) test(`all-concept gate blocks ${kind} writes and partial selections without destination mutation`, async () => {
  const f = await fixture();
  const input = destination(kind);
  expect(await call(f, "write", { invocation: kind === "ticket" ? "/to-tickets" : "/to-spec", destination: input })).toMatchObject({ ok: false, persisted: false, affected_concepts: ["keep", "reopen"] });
  await expect(readDestination(f, kind, "notes")).rejects.toThrow();
  await grill(f, ["keep"]);
  expect(await call(f, "write", { invocation: kind === "ticket" ? "/to-tickets" : "/to-spec", destination: input })).toMatchObject({ ok: false, affected_concepts: ["reopen"] });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
  await expect(readDestination(f, kind, "notes")).rejects.toThrow();
}, 30_000);

test("unresolved research still blocks writes after all grilling; no automatic interview or partial initiative", async () => {
  const f = await fixture(); await grill(f);
  const selection = (await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ["keep"] })).selection;
  const saved = (await explorationOperation(f, "persist", { schemaVersion: "tracker-exploration/v1", id: "question", kind: "research", title: "Clarify retention", selection, status: "completed", findings: [], questions: [{ concept_id: "keep", question: "Who deletes notes?" }] })).exploration as { sha256: string };
  await explorationOperation(f, "attach", { idea_ref: f.ref, id: "question", expected_sha256: saved.sha256 });
  const before = await read(f);
  expect(await call(f, "write", { destination: destination() })).toMatchObject({ ok: false, affected_concepts: ["keep"] });
  expect((await read(f)).source).toBe(before.source);
  await expect(readDestination(f, "initiative", "notes")).rejects.toThrow();
}, 30_000);

for (const kind of ["initiative", "ticket"] as const) test(`${kind}-only confirmation completes conversion; partial coverage and later CLI reads stay authoritative`, async () => {
  const f = await fixture(); await grill(f);
  expect(await call(f, "write", { invocation: kind === "ticket" ? "/to-tickets" : "/to-spec", destination: destination(kind) })).toMatchObject({ ok: true, persisted: true });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
  const partial = await propose(f, ["keep"], kind);
  expect(await confirm(f, partial)).toMatchObject({ ok: true, coverage: { status: "open", counts: { covered: 1, total: 2 } } });
  expect((await ideaOperation(f, "list")).ideas).toHaveLength(1);
  const full = await propose(f, ["reopen"], kind);
  expect(await confirm(f, full)).toMatchObject({ ok: true, coverage: { status: "done", counts: { covered: 2, total: 2 } } });
  const idea = await read(f);
  expect(idea.record).toMatchObject({ original: f.idea.record.original, suggestions: ["Search notes someday"], status: "done" });
  expect((await ideaOperation(f, "list")).ideas).toEqual([]);
  expect((await ideaOperation(f, "list", undefined, { status: "done" })).ideas).toHaveLength(1);
  const reopened = spawnSync(cli, ["read", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--idea", "notes"], { encoding: "utf8" });
  expect(reopened.status).toBe(0);
  expect(JSON.parse(reopened.stdout).ideas[0]).toMatchObject({ status: "done", counts: { covered: 2, total: 2 } });
}, 30_000);

test("related links, unapproved checkboxes, missing consent and stale destination proof cannot establish coverage", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  expect((await call(f, "status")).coverage).toMatchObject({ status: "open", counts: { covered: 0 }, concepts: [{ checked: false }, { checked: false }] });
  await expect(call(f, "write", { invocation: "Ask Matt", destination: destination() })).rejects.toThrow("explicit");
  const proposal = await propose(f);
  await expect(call(f, "confirm", { proposal_id: (proposal.proposal as { id: string }).id, confirmation: { approved: false } })).rejects.toThrow("explicit positive");
  const before = await readDestination(f, "initiative", "notes");
  await destinationOperation(f, "update", { kind: "initiative", id: "notes", expected_sha256: before.sha256, sections: { Solution: "Changed destination scope." } });
  await expect(confirm(f, proposal)).rejects.toThrow("Destination changed");
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
}, 30_000);

test("meaning changes and wording round trips invalidate only affected confirmations", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  await confirm(f, await propose(f));
  await approveCorrection(f, await correction(f, "Keep notes forever"));
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1, total: 2 } });
  await approveCorrection(f, await correction(f, "Keep notes"));
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
}, 30_000);

test("public correction CLI preserves operation identity and does not capture recommended new intent", async () => {
  const f = await fixture();
  const before = await read(f);
  const request = path.join(f.root, "correction.json");
  await fs.writeFile(request, JSON.stringify({ expected_sha256: before.sha256, analysis: { adjustment: "Search all notes", intent_comparison: "Searching is new intent beyond keeping and reopening.", classification: "new-intent" } }));
  const args = ["--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--idea", "notes", "--request", request];
  const proposed = spawnSync(cli, ["correction", "propose", ...args], { encoding: "utf8" });
  expect(proposed.status).toBe(0);
  expect(JSON.parse(proposed.stdout)).toMatchObject({ schemaVersion: "tracker-result/v2", operation: "correction propose", recommendation: "new-idea", persisted: false, changes: null });
  expect((await read(f)).source).toBe(before.source);
  const rejected = spawnSync(cli, ["correction", "apply", ...args], { encoding: "utf8" });
  expect(rejected.status).toBe(1);
  expect(JSON.parse(rejected.stdout)).toMatchObject({ operation: "correction apply", ok: false });
  expect((await read(f)).source).toBe(before.source);
}, 30_000);

test("new intent recommends capture without writing; correction proposals cannot approve themselves or reuse stale consent", async () => {
  const f = await fixture();
  const before = await read(f);
  expect(await ideaOperation(f, "propose-correction", "notes", {
    expected_sha256: before.sha256, analysis: { adjustment: "Send reminders", intent_comparison: "Reminders add an outcome beyond saving and reopening notes.", classification: "new-intent" },
  })).toMatchObject({ recommendation: "new-idea", persisted: false, changes: null });
  expect((await read(f)).source).toBe(before.source);
  expect((await ideaOperation(f, "list")).ideas).toHaveLength(1);
  const validChange = { concept_id: "keep", text: "Retain notes", meaning_changed: false, coverage_changed: false, explanation: "Equivalent wording." };
  for (const changes of [
    [{ ...validChange, concept_id: "missing" }],
    [validChange, validChange],
    [{ ...validChange, coverage_changed: true }],
    [{ concept_id: "keep", text: "Retain notes", explanation: "Missing impact decisions." }],
  ]) {
    await expect(ideaOperation(f, "propose-correction", "notes", {
      expected_sha256: before.sha256, analysis: { adjustment: "Retain notes", intent_comparison: "Accuracy within original intent.", classification: "accuracy" }, changes,
    })).rejects.toThrow();
    expect((await read(f)).source).toBe(before.source);
  }
  const proposed = await correction(f, "Retain notes", false);
  const proposal = proposed.proposal as Correction;
  const pending = await read(f);
  expect(pending.record.concepts).toEqual(before.record.concepts);
  for (const confirmation of [
    { approved: true },
    { approved: false, question: proposal.question, answer: { text: "No", source: "simulated-negative-answer" } },
    { approved: true, question: "Old interview consent?", answer: { text: "Yes", source: "simulated-unrelated-answer" } },
  ]) {
    await expect(ideaOperation(f, "correct", "notes", { expected_sha256: pending.sha256, proposal_id: proposal.id, confirmation })).rejects.toThrow();
    expect((await read(f)).source).toBe(pending.source);
  }
  await expect(ideaOperation(f, "correct", "notes", { expected_sha256: before.sha256, proposal_id: proposal.id, confirmation: { approved: true } })).rejects.toThrow("Idea changed");
  await ideaOperation(f, "update", "notes", { approved: true, expected_sha256: pending.sha256, fields: { title: "Changed after disclosure" } });
  await expect(approveCorrection(f, proposed)).rejects.toThrow("proposal is stale");
  expect((await read(f)).record.concepts).toEqual(before.record.concepts);
}, 30_000);

test("approved accuracy preserves done, current grilling, research, stable identities and authored content across fresh reads and reordering", async () => {
  const f = await fixture();
  const initial = await read(f);
  markdown(["-I", "raw", "-F", "raw", "-o", initial.path, 'import "github.com/harehare/okf.mq" | .'], initial.source.replace("concepts:", "# authored checklist comment\nconcepts:") + "\nKeep this authored body.  \n");
  const selection = (await explorationOperation(f, "prepare", { idea_ref: f.ref, concept_ids: ["keep"] })).selection;
  const research = (await explorationOperation(f, "persist", { schemaVersion: "tracker-exploration/v1", id: "retention", kind: "research", title: "Simulated retention evidence", selection, status: "completed", findings: [], questions: [{ concept_id: "keep", question: "How long?" }] })).exploration as { ref: string; sha256: string; path: string };
  await explorationOperation(f, "attach", { idea_ref: f.ref, id: "retention", expected_sha256: research.sha256 });
  await grill(f, ["keep", "reopen"], "before", { keep: [{ ref: research.ref, exploration_id: "retention" }] });
  await call(f, "write", { destination: destination() }); await confirm(f, await propose(f));
  const before = await read(f);
  const status = await explorationOperation(f, "status", { idea_ref: f.ref });
  const proposed = await correction(f, "Retain notes", false);
  expect((await read(f)).record.concepts).toEqual(before.record.concepts);
  await expect(approveCorrection(f, proposed, "simulated-test-grilling-confirmation:before:keep")).rejects.toThrow("reused grilling");
  await expect(approveCorrection(f, proposed, before.record.conversion!.proposals[0]!.confirmation!.answer.source)).rejects.toThrow("prior correction or coverage");
  await expect(ideaOperation(f, "update", "notes", { approved: true, expected_sha256: (await read(f)).sha256, fields: { concepts: [{ id: "keep", text: "Retain notes" }, { id: "reopen", text: "Reopen notes" }] } })).rejects.toThrow();
  await approveCorrection(f, proposed);
  const after = await read(f);
  expect(after).toMatchObject({ status: "done", counts: { covered: 2, total: 2 }, record: { original: before.record.original } });
  expect(after.record.concepts[1]).toEqual(before.record.concepts[1]);
  const { text: _oldText, ...oldKeep } = before.record.concepts[0]!;
  const { text: _newText, ...newKeep } = after.record.concepts[0]!;
  expect(newKeep).toEqual(oldKeep);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toEqual(status);
  expect(after.source).toContain("# authored checklist comment");
  expect(after.source).toEndWith("Keep this authored body.  \n");
  expect(await fs.readFile(research.path, "utf8")).toContain("How long?");
  await expect(approveCorrection(f, proposed)).rejects.toThrow("unapproved correction proposal");
  const fields = { concepts: [...after.record.concepts].reverse() };
  await ideaOperation(f, "update", "notes", { approved: true, expected_sha256: after.sha256, fields,
    confirmation: { approved: true, question: `Approve checklist update at ${after.sha256}: ${JSON.stringify(fields)}?`, answer: { text: "Reorder only.", source: "simulated-reorder-answer" } } });
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ grilling_ready: true, concepts: [{ id: "reopen", completed_grilling: true }, { id: "keep", completed_grilling: true }] });
  const reopened = spawnSync(cli, ["read", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--idea", "notes"], { encoding: "utf8" });
  expect(reopened.status).toBe(0);
  expect(JSON.parse(reopened.stdout).ideas[0]).toMatchObject({ status: "done", counts: { covered: 2, total: 2 } });
  expect((await ideaOperation(f, "list")).ideas).toEqual([]);
  expect((await ideaOperation(f, "list", undefined, { status: "done" })).ideas).toHaveLength(1);
}, 30_000);

test("questioned coverage with identical wording rejects original consent after current grilling and a fresh proposal", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  const originalProposal = await propose(f);
  const originalConfirmation = coverageAnswer(originalProposal);
  const original = originalProposal.proposal as { id: string };
  await call(f, "confirm", { proposal_id: original.id, confirmation: originalConfirmation });
  const pending = await propose(f, ["keep"]);
  const before = await read(f);
  const oldInterview = (await explorationOperation(f, "read", { idea_ref: f.ref, id: "grill-7" })).exploration as { id: string; sha256: string };
  await approveCorrection(f, await correction(f, "Keep notes", false, true));
  const after = await read(f);
  expect(after).toMatchObject({ status: "open", counts: { covered: 1, total: 2 } });
  expect(after.record.concepts[1]).toEqual(before.record.concepts[1]);
  expect(after.source).toContain(before.record.original);
  expect(await explorationOperation(f, "status", { idea_ref: f.ref })).toMatchObject({ grilling_ready: false, concepts: [{ id: "keep", completed_grilling: false }, { id: "reopen", completed_grilling: true }] });
  expect(await explorationOperation(f, "resolve", { idea_ref: f.ref, id: oldInterview.id, expected_sha256: oldInterview.sha256 })).toMatchObject({ ok: false, attached: false });
  const target = { ...destination(), id: "premature", record: { ...destination().record, id: "premature" } };
  expect(await call(f, "write", { destination: target })).toMatchObject({ ok: false, persisted: false, affected_concepts: ["keep"] });
  expect(await propose(f, ["reopen"])).toMatchObject({ ok: false, affected_concepts: ["keep"] });
  await expect(readDestination(f, "initiative", "premature")).rejects.toThrow();
  await grill(f, ["keep"], "again");
  await expect(confirm(f, pending)).rejects.toThrow("stale");
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  const currentProposal = await propose(f, ["keep"]);
  const current = currentProposal.proposal as { id: string; question: string };
  const unconfirmed = await read(f);
  const savedDestination = await readDestination(f, "initiative", "notes");
  for (const confirmation of [
    originalConfirmation,
    { ...originalConfirmation, question: current.question },
    { ...coverageAnswer(currentProposal), question: originalConfirmation.question },
  ]) {
    await expect(call(f, "confirm", { proposal_id: current.id, confirmation })).rejects.toThrow(/exact current proposal question|reuse prior coverage/);
    expect((await read(f)).source).toBe(unconfirmed.source);
    expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
    expect((await readDestination(f, "initiative", "notes")).source).toBe(savedDestination.source);
  }
  await confirm(f, currentProposal);
  const restored = await read(f);
  expect(restored).toMatchObject({ status: "done", counts: { covered: 2, total: 2 } });
  expect(restored.record.concepts[1]).toEqual(before.record.concepts[1]);
  expect(restored.record.conversion!.proposals[0]).toEqual(before.record.conversion!.proposals[0]);
}, 30_000);

test("destination work_status alone preserves coverage and pending approval; changed requirements still invalidate proof", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { invocation: "/to-tickets", destination: destination("ticket") });
  await confirm(f, await propose(f, ["keep", "reopen"], "ticket"));
  const pending = await propose(f, ["keep"], "ticket");
  const before = await readDestination(f, "ticket", "notes");
  expect(await updateRecord(f, "ticket", "notes", { fields: { work_status: "completed" } })).toMatchObject({ ok: true });
  expect((await readDestination(f, "ticket", "notes")).sha256).not.toBe(before.sha256);
  expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2, total: 2 } });
  await confirm(f, pending);
  const changed = await readDestination(f, "ticket", "notes");
  const stale = await propose(f, ["keep"], "ticket");
  await destinationOperation(f, "update", { kind: "ticket", id: "notes", expected_sha256: changed.sha256, sections: { "Acceptance criteria": "Delete notes after one day." } });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
  await expect(confirm(f, stale)).rejects.toThrow("Destination changed");
}, 30_000);

test("selected coverage upgrades retain saved ordinary coverage after shared lock cleanup failure", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  await propose(f);
  const before = await read(f);
  const saved = await readDestination(f, "initiative", "notes");
  const request = path.join(f.root, "coverage-cleanup-request.json");
  await fs.writeFile(request, JSON.stringify({
    idea_ref: f.ref, invocation: "/to-spec", expected_sha256: before.sha256,
    mappings: [{ concept_id: "keep", explanation: "The saved Solution covers retention.", destinations: [{ kind: "initiative", id: "notes", ref: saved.ref }] }],
  }));
  const preload = path.join(f.root, "coverage-cleanup-preload.ts");
  await fs.writeFile(preload, `
    import { promises as fs } from "node:fs";
    const unlink = fs.unlink.bind(fs);
    fs.unlink = async file => {
      await unlink(file);
      if (String(file) === ${JSON.stringify(`${before.path}.contract-upgrade.lock`)}) throw new Error("simulated shared cleanup failure");
    };
  `);
  const result = spawnSync(process.execPath, ["--install=fallback", "--preload", preload, cli, "coverage", "propose", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
  expect(result.status).toBe(1);
  const output = JSON.parse(result.stdout);
  expect(output).toMatchObject({ ok: false, persisted: true, upgrade: { status: "failed", changed: true } });
  const after = await read(f);
  expect(after.record.conversion!.proposals.slice(0, -1)).toEqual(before.record.conversion!.proposals);
  expect(after.record.conversion!.proposals.at(-1)!.mappings[0]!.concept_id).toBe("keep");
  expect(output.changes.fields.conversion).toEqual(after.record.conversion);
  expect(after.record.concepts).toEqual(before.record.concepts);
  expect((await readDestination(f, "initiative", "notes")).source).toBe(saved.source);
}, 30_000);

test("selected coverage upgrades reject immutable evidence and ancestor aliases without changing bytes", async () => {
  const f = await fixture();
  const match = f.idea.source.match(/^---\n([\s\S]*?)\n---\n/)!;
  for (const scenario of ["events", "reviews", "artifacts", "immutable", "alias"]) {
    const document = parseDocument(match[1]);
    document.set("conversion", { schemaVersion: "tracker-coverage/v1", proposals: [] });
    if (scenario === "immutable") document.set("immutable", true);
    const directory = path.join(f.root, scenario === "alias" ? "artifacts" : scenario, "ideas");
    await fs.mkdir(directory, { recursive: true });
    const filename = path.join(directory, "notes.md");
    const source = `---\n${document.toString()}---\nAuthored immutable evidence.\n`;
    markdown(["-I", "raw", "-F", "raw", "-o", filename, 'import "github.com/harehare/okf.mq" | .'], source);
    let selected = filename;
    if (scenario === "alias") {
      const alias = path.join(f.root, "selected-ideas");
      await fs.symlink(directory, alias);
      selected = path.join(alias, "notes.md");
    }
    await expect(safeUpgrade({
      skill: fileURLToPath(new URL("..", import.meta.url)), owner: "file:scripts/coverage-upgrade.ts",
      artifact: selected, operation: "upgrade",
    })).rejects.toThrow("Immutable artifact");
    expect(await fs.readFile(filename, "utf8")).toBe(source);
  }
}, 30_000);

for (const version of ["tracker-coverage/v1", "tracker-coverage/v2"] as const) test(`historical coverage reads ${version} without rewriting and selected upgrade retains proof and publication gates`, async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { invocation: "/to-tickets", destination: destination("ticket") });
  await confirm(f, await propose(f, ["keep", "reopen"], "ticket"));
  const historicalPending = await propose(f, ["keep"], "ticket");
  const idea = await read(f);
  const match = idea.source.match(/^---\n([\s\S]*?)\n---\n/)!;
  const document = parseDocument(match[1]);
  const legacy = document.toJS().conversion;
  legacy.schemaVersion = version;
  for (const proposal of legacy.proposals) {
    delete proposal.question;
    if (version === "tracker-coverage/v1") for (const mapping of proposal.mappings) for (const proof of mapping.destinations) delete proof.content_sha256;
  }
  document.set("conversion", legacy);
  markdown(["-I", "raw", "-F", "raw", "-o", idea.path, 'import "github.com/harehare/okf.mq" | .'], `---\n${document.toString()}---\n${idea.source.slice(match[0].length)}`);
  const saved = await readDestination(f, "ticket", "notes");
  const git = (...args: string[]) => execFileSync("git", ["-C", saved.root, ...args], { encoding: "utf8" });
  git("init", "-q");
  git("add", ".");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Simulated legacy coverage");
  const legacySource = (await read(f)).source;
  expect(await read(f)).toMatchObject({ status: "done" });
  expect((await read(f)).source).toBe(legacySource);
  await updateRecord(f, "ticket", "notes", { fields: { work_status: "completed" } });
  expect(await read(f)).toMatchObject({ status: "open" });
  git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Simulated implementation progress only");
  expect(await read(f)).toMatchObject({ status: version === "tracker-coverage/v1" ? "open" : "done", counts: { covered: version === "tracker-coverage/v1" ? 0 : 2, total: 2 } });
  expect((await read(f)).source).toBe(legacySource);
  const selected = await safeUpgrade({
    skill: fileURLToPath(new URL("..", import.meta.url)), owner: "file:scripts/coverage-upgrade.ts",
    artifact: idea.path, operation: "upgrade",
  });
  expect(selected).toMatchObject({ status: "completed", from: version, to: "tracker-coverage/v3" });
  const upgraded = await read(f);
  expect(upgraded.record.conversion!.proposals).toEqual(legacy.proposals);
  await expect(confirm(f, historicalPending)).rejects.toThrow("historical pending proposals");
  expect((await read(f)).source).toBe(upgraded.source);
  expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2, total: 2 } });
  await updateRecord(f, "ticket", "notes", { fields: { work_status: "claimed" } });
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Publish selected upgrade and current progress");
  expect(await read(f)).toMatchObject({ status: "done" });
  const proposed = await propose(f, ["keep"], "ticket");
  const current = await readDestination(f, "ticket", "notes");
  await destinationOperation(f, "update", { kind: "ticket", id: "notes", expected_sha256: current.sha256, sections: { "Acceptance criteria": "Delete notes after one day." } });
  git("add", "."); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Publish meaningfully different requirements");
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  await expect(confirm(f, proposed)).rejects.toThrow("Destination changed");
}, 30_000);

test("normal initiative update preserves unrelated sections, authored metadata, discussion and discovered children", async () => {
  const f = await fixture(); await grill(f); await call(f, "write", { destination: destination() });
  let saved = await readDestination(f, "initiative", "notes");
  const child = path.resolve(path.dirname(saved.path), "../../tickets/child.md"); await fs.mkdir(path.dirname(child), { recursive: true });
  markdown(["-I", "raw", "-F", "raw", "-o", child, 'import "github.com/harehare/okf.mq" | .'], "---\nschemaVersion: tracker-ticket/v2\nid: child\ntitle: Child\nparent: notes\nwork_status: unclaimed\nblocked_by: []\n---\nKeep this child.\n");
  markdown(["-I", "raw", "-F", "raw", "-o", saved.path, 'import "github.com/harehare/okf.mq" | .'], saved.source.replace("title: Notes", "title: Notes # authored title\ncustom: retain").replace("## Tickets\n", "## Tickets\n\n- [Child](../../tickets/child.md)\n"));
  saved = await readDestination(f, "initiative", "notes");
  const result = await call(f, "write", { destination: { operation: "update", kind: "initiative", id: "notes", expected_sha256: saved.sha256, sections: { Solution: "Keep every note until explicit deletion. Reopen by canonical reference." } } });
  expect(result).toMatchObject({ ok: true, initiatives: [{ children: [{ id: "child" }] }] });
  const after = await readDestination(f, "initiative", "notes");
  for (const text of ["custom: retain", "# authored title", "## Out of Scope\n\nSearch is not required.", "- [Child](../../tickets/child.md)", "Preserve this discussion."]) expect(after.source).toContain(text);
  expect(after.source).toContain("Keep every note until explicit deletion.");
}, 30_000);

test("public write results retain the selected conversion operation identity", async () => {
  const f = await fixture();
  await grill(f);
  const idea = await read(f);
  const request = path.join(f.root, "conversion-request.json");
  await fs.writeFile(request, JSON.stringify({ idea_ref: f.ref, invocation: "/to-spec", expected_sha256: idea.sha256, destination: destination() }));
  const written = spawnSync(cli, ["coverage", "write", "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
  expect(written.status).toBe(0);
  expect(JSON.parse(written.stdout)).toMatchObject({ schemaVersion: "tracker-result/v2", operation: "coverage write", ok: true, persisted: true, initiatives: [{ id: "notes" }] });
}, 30_000);

test("failed public conversion commands retain their full selected operation identity", async () => {
  const f = await fixture();
  const request = path.join(f.root, "invalid-request.json");
  await fs.writeFile(request, "{}");
  for (const operation of ["coverage confirm", "destination update"]) {
    const result = spawnSync(cli, [...operation.split(" "), "--repository", f.repository, "--shared-context-base", f.sharedContextBase, "--request", request], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({ schemaVersion: "tracker-result/v2", operation, ok: false, validation: { status: "failed" } });
  }
}, 30_000);

test("candidate membership failure leaves destinations unchanged before persistence", async () => {
  const f = await fixture();
  await grill(f);
  const input = destination();
  input.body = input.body.replace("## Tickets\n", "## Tickets\n\n- [Missing](../../tickets/missing.md)\n");
  const before = await read(f);
  await expect(call(f, "write", { destination: input })).rejects.toThrow();
  await expect(readDestination(f, "initiative", "notes")).rejects.toThrow();
  expect((await read(f)).source).toBe(before.source);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
}, 30_000);

for (const blockers of [["notes"], ["missing"]]) test(`candidate ticket dependencies ${blockers.join(",")} reject before persistence`, async () => {
  const f = await fixture();
  await grill(f);
  const original = destination("ticket");
  const input = { ...original, record: { ...original.record, blocked_by: blockers } };
  const before = await read(f);
  await expect(call(f, "write", { invocation: "/to-tickets", destination: input })).rejects.toThrow(/dependency cycle|not found/);
  await expect(readDestination(f, "ticket", "notes")).rejects.toThrow();
  expect((await read(f)).source).toBe(before.source);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0, total: 2 } });
}, 30_000);

test("required publication through a shared-store alias preserves pending state and prior coverage after a failed push", async () => {
  const original = await fixture();
  const alias = path.join(original.root, "shared-alias");
  await fs.symlink(original.sharedContextBase, alias, "dir");
  const f = { ...original, sharedContextBase: alias };
  await grill(f);
  await call(f, "write", { destination: destination() });
  const saved = await readDestination(f, "initiative", "notes");
  const remote = path.join(f.root, "publication.git"); execFileSync("git", ["init", "--bare", "-q", remote]);
  const git = (...args: string[]) => execFileSync("git", ["-C", saved.root, ...args], { env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "/usr/bin/false", SSH_ASKPASS: "/usr/bin/false", GCM_INTERACTIVE: "never" }, stdio: "pipe" });
  git("init", "-q"); git("config", "user.email", "fixture@example.invalid"); git("config", "user.name", "Fixture");
  git("add", "."); git("commit", "-qm", "fixture before coverage"); git("remote", "add", "publish", remote); git("push", "-qu", "publish", "HEAD:main");
  const partial = await propose(f, ["keep"]); await confirm(f, partial);
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 0 } });
  git("add", "."); git("commit", "-qm", "publish partial confirmation"); git("push", "-q", "publish", "HEAD:main");
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  await confirm(f, await propose(f, ["reopen"]));
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  await fs.writeFile(path.join(remote, "hooks/pre-receive"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  git("add", "."); git("commit", "-qm", "pending full confirmation");
  expect(() => git("push", "-q", "publish", "HEAD:main")).toThrow();
  expect(await read(f)).toMatchObject({ status: "open", counts: { covered: 1 } });
  await fs.rm(path.join(remote, "hooks/pre-receive")); git("push", "-q", "publish", "HEAD:main");
  expect(await read(f)).toMatchObject({ status: "done", counts: { covered: 2 } });
}, 30_000);
