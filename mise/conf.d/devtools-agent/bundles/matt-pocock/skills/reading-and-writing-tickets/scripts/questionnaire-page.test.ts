import { describe, expect, test } from "bun:test";
import {
  addedParagraphs,
  placeComment,
  questionIdFor,
  renderPageHtml,
  splitMarkdown,
  splitPage,
  UNMATCHED,
  type ConfluenceComment,
} from "./questionnaire-page.ts";

const QUESTIONNAIRE = `# Bike shed questionnaire

See the [sibling page](../other/index.md) and [Jira](https://example.atlassian.net/browse/X-1).

## Theme

### Q1. Which colour is the bike shed?

- **A:** red

>

### Q1b. Which shade?

>

## Anything else?

>
`;

function comment(overrides: Partial<ConfluenceComment>): ConfluenceComment {
  return { id: "1", commentType: "footer", authorAccountId: "a", createdAt: "2026-12-17T00:00:00Z", webUrl: "/x", body: { value: "" }, ...overrides };
}

describe("questionIdFor", () => {
  test("takes a short prefix before a full stop, colon or bracket", () => {
    expect(questionIdFor("G1. Can the backend tell?")).toBe("G1");
    expect(questionIdFor("G1b: Does the bug change it?")).toBe("G1b");
    expect(questionIdFor("Q12) Last one")).toBe("Q12");
  });

  test("slugs a heading with no prefix", () => {
    expect(questionIdFor("Anything else?")).toBe("anything-else");
  });
});

describe("splitMarkdown", () => {
  test("takes the title and one question per answer stub", () => {
    const split = splitMarkdown(QUESTIONNAIRE, "q.md");
    expect(split.title).toBe("Bike shed questionnaire");
    expect(split.questions.map((question) => question.id)).toEqual(["Q1", "Q1b", "anything-else"]);
    expect(split.body).not.toContain("# Bike shed questionnaire");
  });

  test("refuses a file with no answer stubs", () => {
    expect(() => splitMarkdown("# Title\n\n## One\n\ntext\n", "q.md")).toThrow("no answer stubs");
  });

  test("refuses two stubs under one heading", () => {
    expect(() => splitMarkdown("# Title\n\n## One\n\n>\n\n>\n", "q.md")).toThrow("two answer stubs");
  });
});

describe("renderPageHtml", () => {
  const split = splitMarkdown(QUESTIONNAIRE, "q.md");
  const html = renderPageHtml({ body: split.body, questions: split.questions, sourceUrl: "https://context.example.com/ctx/work/q/index.md" });

  test("turns each stub into a labelled answer panel", () => {
    expect(html).toContain(`<div data-type="panel-note"><p><strong>Your answer to Q1:</strong> </p></div>`);
    expect(html).toContain(`<strong>Your answer to Q1b:</strong>`);
    expect(html).toContain(`<strong>Your answer to this question:</strong>`);
    expect(html).not.toContain("QUESTIONNAIRE-STUB");
  });

  test("resolves relative links against the source file and keeps absolute ones", () => {
    expect(html).toContain(`href="https://context.example.com/ctx/work/other/index.md"`);
    expect(html).toContain(`href="https://example.atlassian.net/browse/X-1"`);
  });

  test("opens with the three ways to answer, using a real question ID as the example", () => {
    expect(html.startsWith(`<div data-type="panel-info">`)).toBe(true);
    expect(html).toContain(`for example "Q1:"`);
  });

  test("the page it renders splits back into the same questions", () => {
    const page = splitPage(html);
    for (const id of ["Q1", "Q1b", "anything-else"]) expect(page.sections.get(id)?.answers).toEqual([]);
  });
});

test("renderPageHtml moves a table out of a list item and keeps the reading order", () => {
  const body = "## Who\n\n1. First\n2. Table below:\n\n   | A | B |\n   |---|---|\n   | 1 | 2 |\n\n3. Last\n\nQUESTIONNAIRE-STUB-Q1\n";
  const html = renderPageHtml({ body, questions: [{ id: "Q1", heading: "Q1. Who?" }], sourceUrl: "https://context.example.com/q/index.md" });
  expect(html).not.toMatch(/<li>(?:(?!<\/li>)[\s\S])*<table/);
  const order = ["First", "Table below:", "<table>", "Last"].map((text) => html.indexOf(text));
  expect(order.every((position) => position >= 0)).toBe(true);
  expect([...order].sort((left, right) => left - right)).toEqual(order);
  expect(html).toContain(`<ol start="3">`);
});

describe("splitPage", () => {
  const html = [
    `<p>intro</p>`,
    `<h3>Q1. Colour?</h3>`,
    `<p>Pick <span class="annotation" data-annotation-id="m1">one</span>.</p>`,
    `<div data-type="panel-note"><p><strong>Your answer to Q1:</strong> Blue.</p><p>Second line.</p></div>`,
    `<div data-type="panel-info"><p>An ordinary panel.</p></div>`,
    `<h3>Q2. Wheels?</h3>`,
    `<div data-type="panel-note"><p><strong>Your answer to Q2:</strong> </p></div>`,
  ].join("\n");
  const page = splitPage(html);

  test("reads typed answers and ignores empty answer panels", () => {
    expect(page.sections.get("Q1")!.answers).toEqual(["Blue.\n\nSecond line."]);
    expect(page.sections.get("Q2")!.answers).toEqual([]);
  });

  test("keeps ordinary panels and paragraphs as section text", () => {
    expect(page.sections.get("Q1")!.paragraphs).toEqual(["Pick one.", "An ordinary panel."]);
    expect(page.sections.get("_intro")!.paragraphs).toEqual(["intro"]);
  });

  test("maps inline comment markers to their section", () => {
    expect(page.annotationSection.get("m1")).toBe("Q1");
  });

  test("maps a marker inside a heading to the section that heading opens", () => {
    const withHeadingComment = splitPage(`<p>intro</p><h3>Q9. <span data-annotation-id="h1">Size?</span></h3><p>x</p>`);
    expect(withHeadingComment.annotationSection.get("h1")).toBe("Q9");
  });
});

describe("placeComment", () => {
  const page = splitPage(`<h3>Q1. Colour?</h3><p>Pick <span data-annotation-id="m1">one</span>.</p><h3>Q12. Size?</h3><p>Big or small.</p>`);
  const questions = [{ id: "Q1", heading: "Q1. Colour?" }, { id: "Q12", heading: "Q12. Size?" }];

  test("places an inline comment by its marker", () => {
    expect(placeComment(comment({ commentType: "inline", inlineMarkerRef: "m1" }), page, questions)).toBe("Q1");
  });

  test("falls back to the selection text when the marker is gone", () => {
    expect(placeComment(comment({ commentType: "inline", inlineMarkerRef: "gone", inlineOriginalSelection: "Big or small" }), page, questions)).toBe("Q12");
  });

  test("places a footer comment by its leading question ID, preferring the longest match", () => {
    expect(placeComment(comment({ body: { value: "**Q12:** small" } }), page, questions)).toBe("Q12");
    expect(placeComment(comment({ body: { value: "q1 - blue" } }), page, questions)).toBe("Q1");
  });

  test("leaves a footer comment with no question ID unmatched", () => {
    expect(placeComment(comment({ body: { value: "General note" } }), page, questions)).toBe(UNMATCHED);
    expect(placeComment(comment({ body: { value: "Q123 is not a question" } }), page, questions)).toBe(UNMATCHED);
  });
});

test("addedParagraphs reports each extra copy once", () => {
  expect(addedParagraphs(["a", "b"], ["a", "b", "c", "a"])).toEqual(["c", "a"]);
});
