// Export compiled guide documents, never a second hand-authored copy of the narrative.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { allGuidePages } from "../.content-collections/generated";
import type { GuideDocument } from "../src/lib/guide-document";
import { guideDocumentLinks, guideSectionId } from "../src/lib/guide-links";
import { renderCopyableHtml } from "../src/lib/copyable-prose";

const website = resolve(import.meta.dirname, "..");
const pages = allGuidePages.filter((page) => page.guide === "engineering-skills").toSorted((a, b) => a.order - b.order);
if (!pages.some((page) => page.key === "index")) throw new Error("Engineering skills guide has no overview");
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const sections = await Promise.all(
  pages.map(async (page) => {
    const document: GuideDocument = JSON.parse(
      await readFile(resolve(website, ".content-collections/guide-documents", page.guide, page.key + ".json"), "utf8"),
    );
    return (
      '<section id="' +
      guideSectionId(page.key) +
      '"><p class="section-label">' +
      escape(page.kind) +
      "</p><h2>" +
      escape(page.title) +
      '</h2><div class="guide-prose">' +
      renderToStaticMarkup(
        createElement(
          Fragment,
          null,
          renderCopyableHtml(guideDocumentLinks(document.html, pages, "https://zenobi-us.github.io/dotfiles")),
        ),
      ) +
      '</div><p class="source"><a href="' +
      document.source +
      '">View canonical Markdown source</a></p></section>'
    );
  }),
);
const build = await Bun.build({
  entrypoints: [resolve(website, "src/lib/standalone-guide.ts")],
  target: "browser",
  format: "iife",
  minify: true,
});
if (!build.success) throw new AggregateError(build.logs, "Offline guide script failed to bundle");
const script = (await build.outputs[0].text()).replaceAll("</script", "<\\/script");
const css =
  (await readFile(resolve(website, "src/styles/guide-standalone.css"), "utf8")) +
  "\n" +
  (await readFile(resolve(website, "src/styles/guides.css"), "utf8"));
const links = pages
  .map((page) => '<a href="#' + guideSectionId(page.key) + '">' + escape(page.title) + "</a>")
  .join("");
const html =
  '<!doctype html>\n<!-- Generated from docs/website/content/guides/engineering-skills/. Do not edit this output. -->\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Start using engineering skills · Dotfiles</title><style>' +
  css +
  '</style></head><body><a class="skip" href="#main">Skip to guide</a><div class="layout"><aside><a class="brand" href="#guide-index">DOTFILES / ENGINEERING SKILLS</a><nav aria-label="Guide chapters">' +
  links +
  '</nav><div class="toolbar"><button type="button" id="expand">Expand all details</button><button type="button" id="collapse">Collapse all details</button><button type="button" id="print">Print guide</button></div><p class="aside-note">Offline document. Copied prompts are never executed.</p></aside><main id="main"><header><p class="eyebrow">Engineering skills / getting started</p><h1>From an idea to<br>verified delivery.</h1><p class="lede">Shared-context, tickets, worktree delivery, and the Matt Pocock planning skills.</p><p class="meta">For contributors using OMP · Updated ' +
  escape(pages[0].updated) +
  "</p></header>" +
  sections.join("\n") +
  "</main></div><script>" +
  script +
  "</script></body></html>";
const destinations = [
  resolve(website, "../../artifacts/skills-getting-started.html"),
  resolve(website, "public/downloads/engineering-skills.html"),
  resolve(website, "dist/client/downloads/engineering-skills.html"),
];
await Promise.all(
  destinations.map(async (destination) => {
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, html);
  }),
);
console.log("Exported " + pages.length + " canonical guide pages to " + destinations[0]);
