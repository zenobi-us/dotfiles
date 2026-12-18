#!/usr/bin/env -S mise exec -- bun run --install=fallback
// Publishes a shared-context questionnaire to Confluence and reads the answers back into responses.md.
// The page rules live in questionnaire-page.ts. The playbook is references/tasks/questionnaire.md.
import { spawnSync } from "node:child_process";
import { promises as fs, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { resolveContextRecord, resolveSharedContext } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { validateStorePath } from "../../../../agent-core/skills/shared-context/scripts/shared-context/layout.ts";
import { nonEmptyString, record } from "./dep-tree-shared.ts";
import { parseFrontmatter } from "./jira-mirror.ts";
import { parseQuestionnaireConfig, TRACKER_DEFINITION, type QuestionnaireConfig } from "./questionnaire-config.ts";
import {
  QUESTIONNAIRE_RECORD_SCHEMA,
  RECORD_FILE,
  RESPONSES_FILE,
  renderPageHtml,
  renderResponses,
  splitMarkdown,
  splitPage,
  type ConfluenceComment,
  type QuestionnaireRecord,
} from "./questionnaire-page.ts";
import { runTwgCli, type RunTwg } from "./twg-jira.ts";

const help = `Usage:
  questionnaire.ts check   --repository <absolute-path> [--shared-context-base <absolute-path>]
  questionnaire.ts publish --repository <absolute-path> --questionnaire <absolute-path> [--dry-run] [--shared-context-base <absolute-path>]
  questionnaire.ts sync    --questionnaire <absolute-path>

--questionnaire is the questionnaire Markdown file, or the folder that holds its index.md.
It must sit under the alignment root of the repository's shared context.

check and publish read the questionnaires block of ${TRACKER_DEFINITION}:

  questionnaires:
    channel: confluence
    confluence:
      site: https://example.atlassian.net      # optional; defaults to the top-level site
      space: "~123456"                         # space key or ID
      parent: "1234567890"                     # page or folder ID to publish under
    link-base: https://example.github.io/ctx/  # URL of the alignment root

publish creates the page and writes ${RECORD_FILE} beside the Markdown file. It refuses to run
when ${RECORD_FILE} exists, because a second publish would overwrite answers typed into the page.
sync rebuilds ${RESPONSES_FILE} beside the Markdown file. Neither command commits.
Run them where twg is available, for example: mise x -- questionnaire.ts sync ...
The output is a JSON summary.
`;

/** Resolves the alignment root of a repository and reads its questionnaire configuration. */
export async function resolveQuestionnaireConfig(repository: string, sharedContextBase?: string): Promise<{ alignmentRoot: string; config: QuestionnaireConfig }> {
  if (!path.isAbsolute(repository)) throw new Error("Pass an explicit absolute --repository path");
  const context = await resolveSharedContext(async (command, args) => {
    const result = spawnSync(command, args, { encoding: "utf8" });
    if (result.error) throw result.error;
    return { stdout: result.stdout ?? "", code: result.status ?? 1 };
  }, repository, sharedContextBase);
  if (!context || context.error) throw new Error(context?.error ?? "The repository needs Git, an origin remote, and a resolvable shared context");
  const alignment = await resolveContextRecord(context, { kind: "alignment" });
  if (!alignment.root) throw new Error("The alignment store has no file root for the tracker definition");
  await validateStorePath(alignment.root, TRACKER_DEFINITION);
  const definitionFile = path.join(alignment.root, TRACKER_DEFINITION);
  const text = await fs.readFile(definitionFile, "utf8").catch(() => undefined);
  if (text === undefined) throw new Error(`Missing tracker definition: ${definitionFile}`);
  return { alignmentRoot: alignment.root, config: parseQuestionnaireConfig(parseFrontmatter(text, TRACKER_DEFINITION)) };
}

/** Accepts the questionnaire Markdown file, or the folder that holds index.md. */
export function locateQuestionnaire(input: string): { folder: string; markdown: string } {
  if (!path.isAbsolute(input)) throw new Error("Pass an explicit absolute --questionnaire path");
  if (statSync(input).isDirectory()) return { folder: input, markdown: path.join(input, "index.md") };
  return { folder: path.dirname(input), markdown: input };
}

export interface PublishOptions {
  alignmentRoot: string;
  config: QuestionnaireConfig;
  questionnaire: string;
  runTwg: RunTwg;
  dryRun?: boolean;
  now?: () => Date;
}

export interface PublishResult {
  operation: "questionnaire-publish";
  dryRun: boolean;
  source: string;
  questions: string[];
  pageId?: string;
  url?: string;
  title?: string;
  record?: string;
  html?: string;
}

export async function publishQuestionnaire(options: PublishOptions): Promise<PublishResult> {
  const { folder, markdown } = locateQuestionnaire(options.questionnaire);
  const source = path.relative(options.alignmentRoot, markdown);
  if (source.startsWith("..") || path.isAbsolute(source)) throw new Error(`${markdown} is not under the alignment root ${options.alignmentRoot}`);
  const recordPath = path.join(folder, RECORD_FILE);
  if (!options.dryRun && (await exists(recordPath))) {
    throw new Error(`${recordPath} exists, so this questionnaire is already published; run sync instead`);
  }

  const split = splitMarkdown(await fs.readFile(markdown, "utf8"), source);
  const sourceUrl = new URL(source.split(path.sep).map(encodeURIComponent).join("/"), options.config.linkBase).href;
  const html = renderPageHtml({ body: split.body, questions: split.questions, sourceUrl });
  const questions = split.questions.map((question) => question.id);
  if (options.dryRun) return { operation: "questionnaire-publish", dryRun: true, source, questions, title: split.title, html };

  const directory = await mkdtemp(path.join(os.tmpdir(), "questionnaire-"));
  let created: Record<string, unknown>;
  try {
    const bodyFile = path.join(directory, "page.html");
    await fs.writeFile(bodyFile, html);
    created = record(await options.runTwg([
      "confluence", "content", "create",
      "--content-type", "page",
      "--space-id", options.config.space,
      "--parent-id", options.config.parent,
      "--title", split.title,
      "--body-file", bodyFile,
      "--format", "html",
      "--ack-body-formats",
      "--yes",
    ]), "twg confluence content create");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  const content = record(record(created.data, "twg create data").content, "twg create content");
  const version = record(content.version, "twg create version");
  const wikiBase = typeof content.baseUrl === "string" ? content.baseUrl.replace(/\/+$/, "") : `${options.config.site}/wiki`;

  // Write the record before anything else can fail. Without it, a second run would publish a duplicate page.
  const questionnaireRecord: QuestionnaireRecord = {
    schema: QUESTIONNAIRE_RECORD_SCHEMA,
    channel: "confluence",
    source,
    pageId: nonEmptyString(String(content.id ?? ""), "twg create content.id"),
    // Confluence renames a page whose title is taken, so keep the title it chose.
    title: nonEmptyString(content.title, "twg create content.title"),
    url: `${wikiBase}${nonEmptyString(content.webUrl, "twg create content.webUrl")}`,
    wikiBase,
    publishedVersion: Number(version.number),
    publishedAt: (options.now ?? (() => new Date()))().toISOString(),
    questions: split.questions,
    baseline: {},
  };
  await writeRecord(recordPath, questionnaireRecord);

  const page = splitPage((await readPage(questionnaireRecord.pageId, options.runTwg)).html);
  for (const key of page.order) questionnaireRecord.baseline[key] = page.sections.get(key)!.paragraphs;
  await writeRecord(recordPath, questionnaireRecord);

  return {
    operation: "questionnaire-publish",
    dryRun: false,
    source,
    questions,
    pageId: questionnaireRecord.pageId,
    url: questionnaireRecord.url,
    title: questionnaireRecord.title,
    record: recordPath,
  };
}

export interface SyncOptions {
  questionnaire: string;
  runTwg: RunTwg;
}

export interface SyncResult {
  operation: "questionnaire-sync";
  pageId: string;
  version: number;
  responses: string;
  changed: boolean;
  answeredPanels: number;
  questions: number;
  comments: number;
}

export async function syncQuestionnaire(options: SyncOptions): Promise<SyncResult> {
  const { folder } = locateQuestionnaire(options.questionnaire);
  const recordPath = path.join(folder, RECORD_FILE);
  const text = await fs.readFile(recordPath, "utf8").catch(() => undefined);
  if (text === undefined) throw new Error(`${folder} has no ${RECORD_FILE}; publish the questionnaire first`);
  const questionnaireRecord = JSON.parse(text) as QuestionnaireRecord;
  if (questionnaireRecord.schema !== QUESTIONNAIRE_RECORD_SCHEMA) throw new Error(`${recordPath} must declare schema ${QUESTIONNAIRE_RECORD_SCHEMA}`);

  const page = await readPage(questionnaireRecord.pageId, options.runTwg);
  const sections = splitPage(page.html);
  const comments = await listComments(questionnaireRecord.pageId, options.runTwg);
  const names = await lookupNames(comments, options.runTwg);
  const markdown = renderResponses({ record: questionnaireRecord, version: page.version, page: sections, comments, names });

  const responsesPath = path.join(folder, RESPONSES_FILE);
  const previous = await fs.readFile(responsesPath, "utf8").catch(() => undefined);
  if (previous !== markdown) await fs.writeFile(responsesPath, markdown);

  return {
    operation: "questionnaire-sync",
    pageId: questionnaireRecord.pageId,
    version: page.version,
    responses: responsesPath,
    changed: previous !== markdown,
    answeredPanels: questionnaireRecord.questions.filter((question) => (sections.sections.get(question.id)?.answers.length ?? 0) > 0).length,
    questions: questionnaireRecord.questions.length,
    comments: comments.length,
  };
}

async function readPage(pageId: string, runTwg: RunTwg): Promise<{ version: number; html: string }> {
  const output = record(await runTwg(["confluence", "content", "get", pageId, "--detail", "full", "--format", "html"]), "twg confluence content get");
  const data = record(output.data, "twg get data");
  const body = record(data.body, "twg get body");
  let html = typeof body.value === "string" ? body.value : undefined;
  if (html === undefined && typeof body.outputFile === "string") html = await fs.readFile(body.outputFile, "utf8");
  if (html === undefined) throw new Error(`twg returned no body for page ${pageId}`);
  const version = record(record(data.metadata, "twg get metadata").version, "twg get version");
  return { version: Number(version.number), html };
}

async function listComments(pageId: string, runTwg: RunTwg): Promise<ConfluenceComment[]> {
  const all: ConfluenceComment[] = [];
  let cursor: string | undefined;
  do {
    const args = ["confluence", "content", "comments", "list", "--id", pageId, "--include-replies", "true", "--limit", "100"];
    if (cursor) args.push("--cursor", cursor);
    const data = record(record(await runTwg(args), "twg comments list").data, "twg comments data");
    if (!Array.isArray(data.comments)) throw new Error("twg comments list returned no comments array");
    all.push(...(data.comments as ConfluenceComment[]));
    cursor = typeof data.nextCursor === "string" && data.nextCursor ? data.nextCursor : undefined;
  } while (cursor);
  return all;
}

async function lookupNames(comments: ConfluenceComment[], runTwg: RunTwg): Promise<Map<string, string>> {
  const ids = new Set<string>();
  const collect = (items: ConfluenceComment[]) => {
    for (const item of items) {
      ids.add(item.authorAccountId);
      collect(item.replies ?? []);
    }
  };
  collect(comments);
  const names = new Map<string, string>();
  if (ids.size === 0) return names;

  const args = ["user", "bulk-lookup"];
  for (const id of [...ids].sort()) args.push("--account-id", id);
  const data = record(record(await runTwg(args), "twg user bulk-lookup").data, "twg bulk-lookup data");
  for (const item of Array.isArray(data.items) ? data.items : []) {
    const entry = record(item, "twg bulk-lookup item");
    if (entry.ok !== true) continue;
    const user = record(entry.data, "twg bulk-lookup user");
    if (typeof user.accountId === "string" && typeof user.displayName === "string") names.set(user.accountId, user.displayName);
  }
  return names;
}

async function writeRecord(file: string, value: QuestionnaireRecord): Promise<void> {
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

async function exists(file: string): Promise<boolean> {
  return fs.access(file).then(() => true, () => false);
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) { console.log(help); return; }
  const [command, ...rest] = argv;
  if (!["check", "publish", "sync"].includes(command!)) throw new Error(`Unknown command "${command}"; use --help`);
  const values: Record<string, string> = {};
  let dryRun = false;
  while (rest.length) {
    const flag = rest.shift()!;
    if (flag === "--dry-run" && command === "publish") { dryRun = true; continue; }
    const key = flag.slice(2);
    if (!flag.startsWith("--") || !["repository", "questionnaire", "shared-context-base"].includes(key) || values[key] !== undefined) {
      throw new Error(`Unknown or repeated argument ${flag}; use --help`);
    }
    const value = rest.shift();
    if (!value || value.startsWith("--")) throw new Error(`${flag} needs a value`);
    values[key] = value;
  }
  if (values["shared-context-base"] && !path.isAbsolute(values["shared-context-base"])) throw new Error("--shared-context-base must be an absolute path");

  if (command === "sync") {
    if (!values.questionnaire) throw new Error("sync needs --questionnaire");
    console.log(JSON.stringify(await syncQuestionnaire({ questionnaire: values.questionnaire, runTwg: runTwgCli }), null, 2));
    return;
  }

  if (!values.repository) throw new Error(`${command} needs --repository`);
  const { alignmentRoot, config } = await resolveQuestionnaireConfig(values.repository, values["shared-context-base"]);
  if (command === "check") {
    console.log(JSON.stringify({ operation: "questionnaire-check", alignmentRoot, config }, null, 2));
    return;
  }
  if (!values.questionnaire) throw new Error("publish needs --questionnaire");
  const result = await publishQuestionnaire({ alignmentRoot, config, questionnaire: values.questionnaire, runTwg: runTwgCli, dryRun });
  console.log(JSON.stringify(result, null, 2));
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`questionnaire: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
