import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { slugifyGitRemote } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { markdownGraph } from "./dep-tree-markdown.ts";

const temporaryDirectories: string[] = [];
const origin = "https://github.com/graph-tests/configured-layout.git";

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.rm(directory, { recursive: true, force: true })));
});

async function fixture(options: { docs?: boolean; mixed?: boolean; customRoots?: boolean } = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "dep-tree-markdown-"));
  temporaryDirectories.push(directory);
  const repositoryRoot = path.join(directory, "repository");
  const sharedBase = path.join(directory, "shared");
  const sharedRoot = path.join(sharedBase, slugifyGitRemote(origin));
  await fs.mkdir(repositoryRoot, { recursive: true });
  await fs.mkdir(sharedRoot, { recursive: true });
  execFileSync("git", ["init", "--quiet", repositoryRoot]);
  execFileSync("git", ["-C", repositoryRoot, "remote", "add", "origin", origin]);
  const tracker = options.docs ? "docs/tracker" : "tracker";
  const ticketsRelative = options.customRoots ? "docs/issues" : `${tracker}/tickets`;
  const initiativesRelative = options.customRoots ? "docs/efforts" : `${tracker}/initiatives`;
  await fs.mkdir(path.join(repositoryRoot, "docs/agents"), { recursive: true });
  await fs.writeFile(path.join(repositoryRoot, "docs/agents/issue-tracker.md"), [
    "---", "backend: local-markdown",
    ...(options.customRoots ? [`issue-root: ${ticketsRelative}`, `initiative-root: ${initiativesRelative}`] : []),
    "---", "", "# Tracker", "",
  ].join("\n"));
  if (options.docs) {
    await fs.writeFile(path.join(repositoryRoot, "docs/agents/context-layout.toml"), 'schema = 1\n[paths]\ntracker = "docs/tracker"\nsources = "docs/sources"\n');
  }
  if (options.mixed) {
    await fs.writeFile(path.join(sharedRoot, ".context-routes.toml"), [
      "schema = 2", "", '[records.alignment]', 'adapter = "markdown"', 'store = "repository"', "",
      '[records.tickets]', 'adapter = "local-markdown"', 'store = "repository"', "",
      '[records.initiatives]', 'adapter = "markdown"', 'store = "shared"', "",
      '[records.workflows]', 'adapter = "files"', 'store = "repository"', "",
      '[records.evidence]', 'adapter = "files"', 'store = "inherit:workflows"', "",
      '[records.sources]', 'adapter = "files"', 'store = "inherit:alignment"', "",
    ].join("\n"));
  }
  const ticketsRoot = path.join(repositoryRoot, ticketsRelative);
  const initiativeRoot = path.join(options.mixed ? sharedRoot : repositoryRoot, initiativesRelative, "release");
  await fs.mkdir(ticketsRoot, { recursive: true });
  await fs.mkdir(initiativeRoot, { recursive: true });
  await fs.writeFile(path.join(ticketsRoot, "T-1.md"), '---\nid: T-1\ntitle: First task\ntype: task\nwork_status: claimed\nblocked_by: [T-2]\n---\n');
  await fs.writeFile(path.join(ticketsRoot, "T-2.md"), '---\nid: T-2\ntitle: Prerequisite\ntype: research\nwork_status: completed\nblocked_by: []\n---\n');
  const link = path.relative(initiativeRoot, path.join(ticketsRoot, "T-1.md"));
  await fs.writeFile(path.join(initiativeRoot, "index.md"), `# Release\n\n- [First task](${link}#acceptance)\n`);
  return { repositoryRoot, sharedBase, ticketsRoot, initiativeRoot };
}

const expected = "```worktree-task-dep\n# worktree-task-dep/v1\n# roots: T-1\n# initiative: release\nT-1 | task | First task | IN PROGRESS | blocked-by: T-2\n  T-2 | research | Prerequisite | COMPLETED\n```";

describe("Markdown dependency graphs", () => {
  test("retains default layout and ticket-to-initiative discovery", async () => {
    const { repositoryRoot, sharedBase } = await fixture();
    expect(await markdownGraph(repositoryRoot, "T-1", undefined, sharedBase)).toBe(expected);
  });

  test("uses docs roots from layout when tracker frontmatter omits roots", async () => {
    const { repositoryRoot, sharedBase } = await fixture({ docs: true });
    expect(await markdownGraph(repositoryRoot, undefined, "release", sharedBase)).toBe(expected);
  });

  test("uses exact configured collections across repository and shared stores", async () => {
    const { repositoryRoot, sharedBase } = await fixture({ docs: true, mixed: true, customRoots: true });
    expect(await markdownGraph(repositoryRoot, "T-1", undefined, sharedBase)).toBe(expected);
  });

  test("reports missing blockers instead of returning a partial graph", async () => {
    const { repositoryRoot, sharedBase, ticketsRoot } = await fixture({ docs: true });
    await fs.rm(path.join(ticketsRoot, "T-2.md"));
    await expect(markdownGraph(repositoryRoot, undefined, "release", sharedBase)).rejects.toThrow("references ticket T-2");
  });

  test("shows WAITING only while a blocker is not completed", async () => {
    const { repositoryRoot, sharedBase, ticketsRoot } = await fixture();
    await fs.writeFile(path.join(ticketsRoot, "T-2.md"), '---\nid: T-2\ntitle: Prerequisite\ntype: research\nwork_status: claimed\nblocked_by: []\n---\n');
    expect(await markdownGraph(repositoryRoot, "T-1", undefined, sharedBase)).toBe("```worktree-task-dep\n# worktree-task-dep/v1\n# roots: T-1\n# initiative: release\nT-1 | task | First task | WAITING | blocked-by: T-2\n  T-2 | research | Prerequisite | IN PROGRESS\n```");
  });

  test("rejects invalid layout rather than reading default collections", async () => {
    const { repositoryRoot, sharedBase } = await fixture();
    await fs.writeFile(path.join(repositoryRoot, "docs/agents/context-layout.toml"), 'schema = 1\n[paths]\ntracker = "../outside"\n');
    await expect(markdownGraph(repositoryRoot, "T-1", undefined, sharedBase)).rejects.toThrow();
  });

  test.each([
    ["schema", "v1"],
    ["schemaVersion", "v2"],
  ])("reads %s %s records and ignores specification reference links outside Tickets", async (field, version) => {
    const { repositoryRoot, sharedBase, ticketsRoot, initiativeRoot } = await fixture();
    const ticketPath = path.join(ticketsRoot, "T-1.md");
    const ticketSource = `---\n${field}: tracker-ticket/${version}\nid: T-1\ntitle: First task\ntype: task\nwork_status: claimed\nblocked_by: [T-2]\nparent: release\nsequence: 1\ncustom: retained\n---\n`;
    await fs.writeFile(ticketPath, ticketSource);
    const link = path.relative(initiativeRoot, path.join(ticketsRoot, "T-1.md"));
    const reference = path.relative(initiativeRoot, path.join(ticketsRoot, "missing.md"));
    const indexPath = path.join(initiativeRoot, "index.md");
    const indexSource = `---\n${field}: tracker-initiative/${version}\nid: release\ntitle: Release\n---\n\n## Specification\n\n[Reference](${reference})\n\n## Tickets\n\n- [First](${link})\n`;
    await fs.writeFile(indexPath, indexSource);
    expect(await markdownGraph(repositoryRoot, "T-1", undefined, sharedBase)).toBe(expected);
    expect(await fs.readFile(ticketPath, "utf8")).toBe(ticketSource);
    expect(await fs.readFile(indexPath, "utf8")).toBe(indexSource);
  });

  test("rejects future versions, malformed ticket fields, and record identity mismatches", async () => {
    const { repositoryRoot, sharedBase, ticketsRoot } = await fixture();
    for (const fields of ["schemaVersion: tracker-ticket/v99\nid: T-1\ntitle: Future", "schema: tracker-ticket/v1\nschemaVersion: tracker-ticket/v2\nid: T-1\ntitle: Dual\nwork_status: claimed\nblocked_by: []", "schema: tracker-ticket/v1\nid: T-1\ntitle: Invalid\nwork_status: open\nblocked_by: []", "schemaVersion: tracker-ticket/v2\nid: other\ntitle: Wrong identity\nwork_status: claimed\nblocked_by: []"]) {
      await fs.writeFile(path.join(ticketsRoot, "T-1.md"), `---\n${fields}\n---\n`);
      await expect(markdownGraph(repositoryRoot, undefined, "release", sharedBase)).rejects.toThrow("Invalid ticket record");
    }
  });

  test("rejects versioned initiative schemas, identity, execution fields, and inconsistent membership", async () => {
    const { repositoryRoot, sharedBase, initiativeRoot, ticketsRoot } = await fixture();
    const link = path.relative(initiativeRoot, path.join(ticketsRoot, "T-1.md"));
    for (const fields of ["schemaVersion: tracker-initiative/v99\nid: release\ntitle: Release", "schema: tracker-initiative/v1\nschemaVersion: tracker-initiative/v2\nid: release\ntitle: Dual", "schema: tracker-initiative/v1\nid: wrong\ntitle: Release", "schemaVersion: tracker-initiative/v2\nid: release\ntitle: Release\nwork_status: claimed", "schema: tracker-initiative/v1\nid: release\ntitle: Release", "schemaVersion: tracker-initiative/v2\nid: release\ntitle: Release"]) {
      await fs.writeFile(path.join(initiativeRoot, "index.md"), `---\n${fields}\n---\n\n## Tickets\n\n[First](${link})\n`);
      await expect(markdownGraph(repositoryRoot, undefined, "release", sharedBase)).rejects.toThrow();
    }
    await fs.writeFile(path.join(ticketsRoot, "T-1.md"), "---\nid: T-1\ntitle: First\nparent: release\nblocked_by: []\n---\n");
    await fs.writeFile(path.join(initiativeRoot, "index.md"), "---\nschemaVersion: tracker-initiative/v2\nid: release\ntitle: Release\n---\n\n## Tickets\n");
    await expect(markdownGraph(repositoryRoot, undefined, "release", sharedBase)).rejects.toThrow("missing ticket T-1");
  });
});
