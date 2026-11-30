import { expect, test } from "bun:test";
import { guideDocumentLinks } from "./guide-links";

const chapters = [
  { key: "index", href: "/guides/engineering-skills/" },
  { key: "how-to/setup", href: "/guides/engineering-skills/how-to/setup/" },
];

test("chapter links become same-document sections while disclosure fragments retain their target", () => {
  const html = guideDocumentLinks(
    '<a href="/guides/engineering-skills/how-to/setup/">Setup</a><a href="/guides/engineering-skills/how-to/setup/#tracker-jira">Jira</a><a href="/guides/engineering-skills">Overview</a>',
    chapters,
  );
  expect(html).toBe(
    '<a href="#guide-how-to-setup">Setup</a><a href="#tracker-jira">Jira</a><a href="#guide-index">Overview</a>',
  );
});

test("website links keep the host base boundary and offline links use the published website", () => {
  const html =
    '<a href="/bundles/developer/skill/worktree/">Worktree</a><a href="https://example.com/source">Source</a><a href="//example.com/help">Help</a>';
  expect(guideDocumentLinks(html, chapters)).toBe(html);
  expect(guideDocumentLinks(html, chapters, "https://zenobi-us.github.io/dotfiles")).toBe(
    '<a href="https://zenobi-us.github.io/dotfiles/bundles/developer/skill/worktree/">Worktree</a><a href="https://example.com/source">Source</a><a href="//example.com/help">Help</a>',
  );
});
