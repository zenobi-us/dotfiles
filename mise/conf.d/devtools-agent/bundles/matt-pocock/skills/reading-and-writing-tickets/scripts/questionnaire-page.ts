// Pure functions for questionnaires published to Confluence. No I/O: questionnaire.ts reads and writes files and runs twg.
//
// A questionnaire is a Markdown file. Every line holding only ">" is an answer stub for the nearest heading above it.
// publish turns each stub into an answer panel labelled "Your answer to <ID>:". sync reads three kinds of answer back:
//
//   answer panel    found by its label, placed by the heading above it
//   inline comment  placed by the section that holds its marker in the page body
//   footer comment  placed by a question ID at its start, such as "G3:"
import { parse, type HTMLElement, type Node } from "node-html-parser@^7.0.1";

export const QUESTIONNAIRE_RECORD_SCHEMA = "questionnaire-record/v1";
export const RECORD_FILE = "questionnaire.json";
export const RESPONSES_FILE = "responses.md";
export const ANSWER_LABEL = "Your answer to";

export interface Question {
  id: string;
  heading: string;
}

/** The file that links a questionnaire folder to its published page. Schema: references/contracts/questionnaire-record-v1.json. */
export interface QuestionnaireRecord {
  schema: typeof QUESTIONNAIRE_RECORD_SCHEMA;
  channel: "confluence";
  /** The questionnaire Markdown file, relative to the alignment root. */
  source: string;
  pageId: string;
  title: string;
  url: string;
  /** Confluence wiki base, for example https://example.atlassian.net/wiki. Comment links are relative to it. */
  wikiBase: string;
  publishedVersion: number;
  publishedAt: string;
  questions: Question[];
  /**
   * Paragraph text of each page section as Confluence stored it on publish. sync compares against this, because
   * Confluence normalises the HTML it is given and a comparison with the Markdown source would report every paragraph.
   */
  baseline: Record<string, string[]>;
}

export interface ConfluenceComment {
  id: string;
  commentType: "inline" | "footer";
  authorAccountId: string;
  createdAt: string;
  webUrl: string;
  resolutionStatus?: string;
  inlineMarkerRef?: string;
  inlineOriginalSelection?: string;
  body: { value: string };
  replies?: ConfluenceComment[];
}

/** "G1. Can the backend..." gives "G1". A heading with no such prefix gives a slug: "Anything else?" gives "anything-else". */
export function questionIdFor(heading: string): string {
  const prefixed = heading.match(/^([A-Za-z]{1,4}\d+[a-z]?)[.:)]\s/);
  if (prefixed) return prefixed[1]!;
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function normaliseText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

const STUB_PREFIX = "QUESTIONNAIRE-STUB-";

/** Takes the first "# " line as the title and replaces every answer stub with a placeholder paragraph. */
export function splitMarkdown(source: string, label: string): { title: string; body: string; questions: Question[] } {
  const lines = source.split("\n");
  const titleIndex = lines.findIndex((line) => /^# /.test(line));
  if (titleIndex === -1) throw new Error(`${label} has no "# " title line`);
  const title = lines[titleIndex]!.slice(2).trim();
  lines.splice(titleIndex, 1);

  const questions: Question[] = [];
  let heading = "";
  const body = lines.map((line) => {
    const headingMatch = line.match(/^#{2,3}\s+(.*)$/);
    if (headingMatch) heading = headingMatch[1]!.trim();
    if (line.trim() !== ">") return line;
    if (heading === "") throw new Error(`${label} has an answer stub before any heading`);

    const id = questionIdFor(heading);
    if (questions.some((question) => question.id === id)) throw new Error(`${label}: two answer stubs belong to the question "${heading}"`);
    questions.push({ id, heading });
    return `\n${STUB_PREFIX}${id}\n`;
  }).join("\n");

  if (questions.length === 0) throw new Error(`${label} has no answer stubs: add a line holding only ">" under each question`);
  return { title, body, questions };
}

export interface PageHtmlOptions {
  body: string;
  questions: Question[];
  /** URL of the questionnaire Markdown file, for the intro panel and for resolving relative links. */
  sourceUrl: string;
}

/** Renders the page body in the HTML that twg accepts: plain HTML, with panels as `<div data-type="panel-...">`. */
export function renderPageHtml(options: PageHtmlOptions): string {
  const root = parse(Bun.markdown.html(options.body));
  hoistBlocksOutOfListItems(root);

  for (const element of root.querySelectorAll("a[href], img[src]")) {
    const attribute = element.tagName === "IMG" ? "src" : "href";
    const value = element.getAttribute(attribute)!;
    if (/^([a-z][a-z0-9+.-]*:|#)/i.test(value)) continue;
    element.setAttribute(attribute, new URL(value, options.sourceUrl).href);
  }

  for (const question of options.questions) {
    const stub = root.querySelectorAll("p").find((paragraph) => paragraph.text.trim() === `${STUB_PREFIX}${question.id}`);
    if (!stub) throw new Error(`The rendered page lost the answer stub for ${question.id}`);
    const name = question.heading.startsWith(question.id) ? question.id : "this question";
    stub.replaceWith(`<div data-type="panel-note"><p><strong>${ANSWER_LABEL} ${escapeHtml(name)}:</strong> </p></div>`);
  }

  const example = options.questions.find((question) => question.heading.startsWith(question.id))?.id ?? "Q1";
  const intro = [
    `<div data-type="panel-info">`,
    `<p>This page is a copy of <a href="${escapeHtml(options.sourceUrl)}">the questionnaire in shared context</a>. You can answer in one of three ways:</p>`,
    `<ul>`,
    `<li><p>Edit this page and type in the <strong>${ANSWER_LABEL}</strong> box under a question.</p></li>`,
    `<li><p>Highlight text in a question and add a comment.</p></li>`,
    `<li><p>Add a comment at the bottom of the page. Start it with the question number, for example "${escapeHtml(example)}:".</p></li>`,
    `</ul>`,
    `</div>`,
  ].join("\n");
  return `${intro}\n${root.toString()}`;
}

/**
 * A Confluence list item holds only paragraphs, lists and code blocks, and twg rejects the whole page when one holds
 * anything else, such as a table under a bullet in Markdown. This moves each such block out of its list. The list is
 * split at that item, so the block sits between the item it came from and the items after it, and the reading order
 * stays the same.
 */
function hoistBlocksOutOfListItems(root: HTMLElement): void {
  for (;;) {
    const item = root.querySelectorAll("li").find((candidate) => candidate.childNodes.some(isMisplacedBlock));
    if (!item) return;
    const list = item.parentNode;
    const items = list.childNodes.filter((node): node is HTMLElement => node.nodeType === 1 && (node as HTMLElement).tagName === "LI");
    const index = items.indexOf(item);
    const blocks = item.childNodes.filter(isMisplacedBlock);
    const after = items.slice(index + 1);

    let tail = "";
    if (after.length > 0) {
      const tag = list.tagName.toLowerCase();
      const start = tag === "ol" ? ` start="${Number(list.getAttribute("start") ?? 1) + index + 1}"` : "";
      tail = `<${tag}${start}>${after.map((node) => node.toString()).join("")}</${tag}>`;
    }
    const moved = blocks.map((node) => node.toString()).join("\n");
    for (const node of [...blocks, ...after]) node.remove();
    list.insertAdjacentHTML("afterend", `\n${moved}\n${tail}`);
  }
}

function isMisplacedBlock(node: Node): boolean {
  if (node.nodeType !== 1) return false;
  const tag = (node as HTMLElement).tagName;
  return /^(TABLE|BLOCKQUOTE|H[1-6]|HR|DIV|DETAILS)$/.test(tag);
}

export interface Section {
  key: string;
  heading: string;
  answers: string[];
  paragraphs: string[];
  text: string;
}

export interface PageSections {
  order: string[];
  sections: Map<string, Section>;
  /** Inline comment marker ID to the key of the section that holds it. */
  annotationSection: Map<string, string>;
}

/**
 * Walks the page in document order. Each h1 to h3 starts a section, keyed by questionIdFor(heading). Inside a section
 * it collects answer panels, plain paragraphs, and the section of each inline comment marker.
 */
export function splitPage(html: string): PageSections {
  const sections = new Map<string, Section>();
  const order: string[] = [];
  const annotationSection = new Map<string, string>();

  const openSection = (key: string, heading: string): Section => {
    let unique = key;
    for (let n = 2; sections.has(unique); n++) unique = `${key}-${n}`;
    const section: Section = { key: unique, heading, answers: [], paragraphs: [], text: "" };
    sections.set(unique, section);
    order.push(unique);
    return section;
  };
  let current = openSection("_intro", "");

  const visit = (node: Node): void => {
    if (node.nodeType !== 1) return;
    const element = node as HTMLElement;
    const tag = element.tagName.toLowerCase();

    if (/^h[1-3]$/.test(tag)) {
      const heading = normaliseText(element.text);
      current = openSection(questionIdFor(heading), heading);
      // A comment on the heading text belongs to the section the heading opens.
      for (const marked of element.querySelectorAll("[data-annotation-id]")) {
        annotationSection.set(marked.getAttribute("data-annotation-id")!, current.key);
      }
      return;
    }

    const annotation = element.getAttribute("data-annotation-id");
    if (annotation) annotationSection.set(annotation, current.key);

    if ((element.getAttribute("data-type") ?? "").startsWith("panel-")) {
      const answer = panelAnswer(element);
      if (answer !== null) {
        if (answer !== "") current.answers.push(answer);
        for (const marked of element.querySelectorAll("[data-annotation-id]")) {
          annotationSection.set(marked.getAttribute("data-annotation-id")!, current.key);
        }
        return;
      }
    }

    if (tag === "p" || tag === "pre") {
      const text = normaliseText(element.text);
      if (text !== "") {
        current.paragraphs.push(text);
        current.text += ` ${text}`;
      }
    }
    for (const child of element.childNodes) visit(child);
  };

  for (const child of parse(html).childNodes) visit(child);
  return { order, sections, annotationSection };
}

/** The text typed after the answer label, "" for an empty answer panel, or null for a panel that is not an answer panel. */
function panelAnswer(panel: HTMLElement): string | null {
  const blocks = panel.querySelectorAll("p, pre").map((block) => normaliseText(block.text)).filter((text) => text !== "");
  if (blocks.length === 0 || !blocks[0]!.startsWith(ANSWER_LABEL)) return null;
  blocks[0] = blocks[0]!.replace(/^Your answer to [^:]*:\s*/, "");
  return blocks.filter((text) => text !== "").join("\n\n");
}

export const UNMATCHED = "_unmatched";

/** Returns the section key a top-level comment belongs to, or UNMATCHED. */
export function placeComment(comment: ConfluenceComment, page: PageSections, questions: Question[]): string {
  if (comment.commentType === "inline") {
    const marker = comment.inlineMarkerRef ? page.annotationSection.get(comment.inlineMarkerRef) : undefined;
    if (marker) return marker;

    // The marker is gone when someone deletes the highlighted text. The selection text can still name the section.
    const selection = comment.inlineOriginalSelection?.trim();
    if (selection) {
      for (const key of page.order) {
        const section = page.sections.get(key)!;
        if (section.heading.includes(selection) || section.text.includes(selection)) return key;
      }
    }
    return UNMATCHED;
  }

  const start = comment.body.value.replace(/^[\s*_>#]+/, "");
  const ids = questions.map((question) => question.id).sort((left, right) => right.length - left.length);
  for (const id of ids) {
    if (new RegExp(`^${escapeRegExp(id)}(?![A-Za-z0-9])`, "i").test(start)) return id;
  }
  return UNMATCHED;
}

/** Paragraphs present now that were not there on publish, counted as a multiset. */
export function addedParagraphs(baseline: string[], current: string[]): string[] {
  const remaining = new Map<string, number>();
  for (const text of baseline) remaining.set(text, (remaining.get(text) ?? 0) + 1);
  const added: string[] = [];
  for (const text of current) {
    const count = remaining.get(text) ?? 0;
    if (count > 0) remaining.set(text, count - 1);
    else added.push(text);
  }
  return added;
}

export interface ResponsesInput {
  record: QuestionnaireRecord;
  version: number;
  page: PageSections;
  comments: ConfluenceComment[];
  names: Map<string, string>;
}

/**
 * Renders responses.md. It holds no sync time, so a sync that finds nothing new produces the same bytes.
 * Comments are ordered by creation time.
 */
export function renderResponses(input: ResponsesInput): string {
  const { record, version, page, names } = input;
  const placed = new Map<string, ConfluenceComment[]>();
  for (const comment of [...input.comments].sort((left, right) => left.createdAt.localeCompare(right.createdAt))) {
    const key = placeComment(comment, page, record.questions);
    placed.set(key, [...(placed.get(key) ?? []), comment]);
  }
  const renderComment = (comment: ConfluenceComment, indent: string, isReply: boolean): string[] => {
    const name = names.get(comment.authorAccountId) ?? comment.authorAccountId;
    const kind = isReply
      ? "reply"
      : comment.commentType === "inline" && comment.inlineOriginalSelection
        ? `inline comment on "${shorten(comment.inlineOriginalSelection)}"`
        : `${comment.commentType} comment`;
    const resolved = comment.resolutionStatus === "resolved" ? ", resolved" : "";
    const lines = [`${indent}- **${name}**, ${comment.createdAt.slice(0, 10)}, ${kind}${resolved} ([open](${record.wikiBase}${comment.webUrl}))`, ""];
    lines.push(quote(comment.body.value.trim(), `${indent}  `), "");
    for (const reply of comment.replies ?? []) lines.push(...renderComment(reply, `${indent}  `, true));
    return lines;
  };

  const out: string[] = [
    `# Responses: ${record.title}`,
    "",
    `- **Confluence page:** [${record.title}](${record.url}), version ${version}`,
    `- **Questionnaire:** \`${record.source}\``,
    "",
    "The `reading-and-writing-tickets` questionnaire sync writes this file. Do not edit it by hand.",
    "",
  ];

  for (const question of record.questions) {
    out.push(`## ${question.heading}`, "");
    const section = page.sections.get(question.id);
    const answers = section?.answers ?? [];
    const comments = placed.get(question.id) ?? [];
    const edits = section ? addedParagraphs(record.baseline[question.id] ?? [], section.paragraphs) : [];

    if (!section) out.push("_The page no longer has this heading. Its answers may be under Unmatched comments._", "");
    if (answers.length === 0 && comments.length === 0 && edits.length === 0) {
      out.push("_No answer yet._", "");
      continue;
    }
    if (answers.length > 0) {
      out.push("### Answer on the page", "");
      for (const answer of answers) out.push(quote(answer), "");
    }
    if (comments.length > 0) {
      out.push("### Comments", "");
      for (const comment of comments) out.push(...renderComment(comment, "", false));
    }
    if (edits.length > 0) {
      out.push("### Other text added to this section", "");
      for (const edit of edits) out.push(quote(edit), "");
    }
  }

  const questionIds = new Set(record.questions.map((question) => question.id));
  for (const key of page.order) {
    if (questionIds.has(key) || !placed.has(key)) continue;
    out.push(`## Comments on "${page.sections.get(key)!.heading || "Page introduction"}"`, "");
    for (const comment of placed.get(key)!) out.push(...renderComment(comment, "", false));
  }

  const unmatched = placed.get(UNMATCHED) ?? [];
  if (unmatched.length > 0) {
    out.push("## Unmatched comments", "", "These comments name no question. Sort them by hand.", "");
    for (const comment of unmatched) out.push(...renderComment(comment, "", false));
  }
  return `${out.join("\n").trimEnd()}\n`;
}

function quote(text: string, indent = ""): string {
  return text.split("\n").map((line) => `${indent}>${line === "" ? "" : ` ${line}`}`).join("\n");
}

function shorten(text: string): string {
  const flat = normaliseText(text);
  return flat.length > 80 ? `${flat.slice(0, 77)}...` : flat;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
