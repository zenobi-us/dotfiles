// Temporary folders and recorded `twg` output. These tests never call real `twg` or Confluence.
// The fixtures were recorded on 2026-12-17 from a test page; names, IDs and hosts are replaced.
import { afterEach, describe, expect, test } from "bun:test";
import Ajv from "ajv@^8.17.1";
import { promises as fs, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { RECORD_FILE, RESPONSES_FILE, type QuestionnaireRecord } from "./questionnaire-page.ts";
import { parseQuestionnaireConfig, parseQuestionnairesSetting, type QuestionnaireConfig } from "./questionnaire-config.ts";
import { publishQuestionnaire, syncQuestionnaire } from "./questionnaire.ts";
import type { RunTwg } from "./twg-jira.ts";

const temporary: string[] = [];
afterEach(async () => { await Promise.all(temporary.splice(0).map((directory) => fs.rm(directory, { recursive: true, force: true }))); });

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(path.join(import.meta.dir, "fixtures/twg", name), "utf8"));
}

function fixtureContract(): object {
  return JSON.parse(readFileSync(path.join(import.meta.dir, "../references/contracts/questionnaire-record-v1.json"), "utf8"));
}

// The questionnaire the recorded page was published from.
const QUESTIONNAIRE = `# TEST questionnaire sync (archive me)

**Purpose:** test the questionnaire publish and sync tasks.

## Context

See the [sibling page](../other/index.md) for nothing.

## How to answer

Answer under each question.

## Theme

### Q1. Which colour is the bike shed?

**Options:**

- **A:** red
- **B:** blue

>

### Q2. How many wheels does a bike have?

_Why this matters: it decides the shed size._

>

## Anything else?

Tell us more.

>
`;

const CONFIG: QuestionnaireConfig = {
  channel: "confluence",
  site: "https://example.atlassian.net",
  space: "~test",
  parent: "1234567890",
  linkBase: "https://context.example.com/ctx/",
};

async function alignmentWithQuestionnaire(): Promise<{ root: string; folder: string }> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "questionnaire-test-"));
  temporary.push(root);
  const folder = path.join(root, "workflows/X-1/artifacts/reports/q");
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, "index.md"), QUESTIONNAIRE);
  return { root, folder };
}

/** Answers like twg: the page is at version 1 until `answered` is set, then at version 2 with answers and comments. */
function fakeTwg(state: { answered: boolean; calls: string[][]; createdBody?: string }): RunTwg {
  return async (args) => {
    state.calls.push(args);
    const command = args.slice(0, 3).join(" ");
    if (command === "confluence content create") {
      state.createdBody = await fs.readFile(args[args.indexOf("--body-file") + 1]!, "utf8");
      return fixture("confluence-create.json");
    }
    if (command === "confluence content get") return fixture(state.answered ? "confluence-page-v2.json" : "confluence-page-v1.json");
    if (command === "confluence content comments") return state.answered ? fixture("confluence-comments.json") : { data: { ok: true, comments: [] } };
    if (args[0] === "user") return fixture("confluence-users.json");
    throw new Error(`unexpected twg call: ${args.join(" ")}`);
  };
}

describe("parseQuestionnaireConfig", () => {
  test("reads the block and falls back to the top-level site", () => {
    const config = parseQuestionnaireConfig({
      site: "https://example.atlassian.net/",
      questionnaires: { channel: "confluence", confluence: { space: "~test", parent: 42 }, "link-base": "https://context.example.com/ctx" },
    });
    expect(config).toEqual({ channel: "confluence", site: "https://example.atlassian.net", space: "~test", parent: "42", linkBase: "https://context.example.com/ctx/" });
  });

  test("names the missing block", () => {
    expect(() => parseQuestionnaireConfig({ backend: "jira" })).toThrow("has no questionnaires block");
  });

  test("refuses an unknown channel", () => {
    expect(() => parseQuestionnaireConfig({ questionnaires: { channel: "github-discussions" } })).toThrow("channel must be confluence");
  });

  test("a standalone setting must name its own site, and comes back normalised", () => {
    const block = { channel: "confluence", confluence: { space: "~test", parent: 42 }, "link-base": "https://context.example.com/ctx" };
    expect(() => parseQuestionnairesSetting(block)).toThrow("confluence.site");
    expect(parseQuestionnairesSetting({ ...block, confluence: { ...block.confluence, site: "https://example.atlassian.net/" } })).toEqual({
      channel: "confluence",
      confluence: { site: "https://example.atlassian.net", space: "~test", parent: "42" },
      "link-base": "https://context.example.com/ctx/",
    });
  });
});

describe("publish and sync", () => {
  test("publish creates the page, records it, and refuses a second run", async () => {
    const { root, folder } = await alignmentWithQuestionnaire();
    const state = { answered: false, calls: [] as string[][], createdBody: undefined as string | undefined };
    const result = await publishQuestionnaire({ alignmentRoot: root, config: CONFIG, questionnaire: folder, runTwg: fakeTwg(state), now: () => new Date("2026-12-17T06:03:56Z") });

    expect(result).toMatchObject({ pageId: "1000000001", questions: ["Q1", "Q2", "anything-else"], source: "workflows/X-1/artifacts/reports/q/index.md" });
    const create = state.calls.find((call) => call[2] === "create")!;
    expect(create).toEqual(expect.arrayContaining(["--space-id", "~test", "--parent-id", "1234567890", "--title", "TEST questionnaire sync (archive me)"]));
    expect(state.createdBody).toContain(`href="https://context.example.com/ctx/workflows/X-1/artifacts/reports/other/index.md"`);
    expect(state.createdBody).toContain("Your answer to Q2:");

    const saved = JSON.parse(await fs.readFile(path.join(folder, RECORD_FILE), "utf8")) as QuestionnaireRecord;
    expect(saved).toMatchObject({ schema: "questionnaire-record/v1", wikiBase: "https://example.atlassian.net/wiki", publishedVersion: 1 });
    expect(saved.baseline.Q2).toEqual(["Why this matters: it decides the shed size."]);
    const validate = new Ajv({ allErrors: true, validateFormats: false }).compile(fixtureContract());
    expect(validate(saved) ? [] : validate.errors).toEqual([]);

    await expect(publishQuestionnaire({ alignmentRoot: root, config: CONFIG, questionnaire: folder, runTwg: fakeTwg(state) })).rejects.toThrow("already published");
  });

  test("publish refuses a questionnaire outside the alignment root", async () => {
    const { folder } = await alignmentWithQuestionnaire();
    const other = await fs.mkdtemp(path.join(os.tmpdir(), "questionnaire-other-"));
    temporary.push(other);
    await expect(publishQuestionnaire({ alignmentRoot: other, config: CONFIG, questionnaire: folder, runTwg: fakeTwg({ answered: false, calls: [] }) })).rejects.toThrow("not under the alignment root");
  });

  test("a dry run renders the page and calls nothing", async () => {
    const { root, folder } = await alignmentWithQuestionnaire();
    const state = { answered: false, calls: [] as string[][] };
    const result = await publishQuestionnaire({ alignmentRoot: root, config: CONFIG, questionnaire: folder, runTwg: fakeTwg(state), dryRun: true });
    expect(result.html).toContain("Your answer to Q1:");
    expect(state.calls).toEqual([]);
    await expect(fs.access(path.join(folder, RECORD_FILE))).rejects.toThrow();
  });

  test("sync places all three kinds of answer and is idempotent", async () => {
    const { root, folder } = await alignmentWithQuestionnaire();
    const state = { answered: false, calls: [] as string[][] };
    await publishQuestionnaire({ alignmentRoot: root, config: CONFIG, questionnaire: folder, runTwg: fakeTwg(state) });
    state.answered = true;

    const first = await syncQuestionnaire({ questionnaire: folder, runTwg: fakeTwg(state) });
    expect(first).toMatchObject({ version: 2, changed: true, answeredPanels: 1, questions: 3, comments: 3 });

    const responses = await fs.readFile(path.join(folder, RESPONSES_FILE), "utf8");
    const section = (heading: string) => responses.split("\n## ").find((part) => part.startsWith(heading)) ?? "";
    expect(section("Q1.")).toContain("> B, blue. The red paint ran out.");
    expect(section("Q1.")).toContain("> Q1: blue, please.");
    expect(section("Q1.")).toContain("**Test User**, 2026-12-17, reply");
    expect(section("Q2.")).toContain(`inline comment on "it decides the shed size"`);
    expect(section("Q2.")).toContain("> Added by an editor: the shed holds 4 bikes.");
    expect(section("Anything else?")).toContain("_No answer yet._");
    expect(section("Unmatched comments")).toContain("> General note with no question number.");
    expect(responses).toContain("(https://example.atlassian.net/wiki/spaces/~test/pages/1000000001/Bike+shed+questionnaire?focusedCommentId=");

    const second = await syncQuestionnaire({ questionnaire: folder, runTwg: fakeTwg(state) });
    expect(second.changed).toBe(false);
  });

  test("sync names the missing record", async () => {
    const { folder } = await alignmentWithQuestionnaire();
    await expect(syncQuestionnaire({ questionnaire: folder, runTwg: fakeTwg({ answered: true, calls: [] }) })).rejects.toThrow("publish the questionnaire first");
  });
});
