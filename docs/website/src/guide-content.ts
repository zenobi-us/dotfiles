import { allGuidePages } from "../.content-collections/generated";
import type { GuideDocument } from "./lib/guide-document";
import { guideDocumentLinks } from "./lib/guide-links";

const documents = import.meta.glob<{ default: GuideDocument }>("../.content-collections/guide-documents/**/*.json");
export const guidePages = allGuidePages.toSorted((a, b) => a.order - b.order || a.key.localeCompare(b.key));

export async function guideOf(guide: string) {
  const pages = guidePages.filter((candidate) => candidate.guide === guide);
  const page = pages.find((candidate) => candidate.key === "index");
  if (!page) return undefined;
  const chapters = await Promise.all(
    pages.map(async (chapter) => {
      const load = documents["../.content-collections/guide-documents/" + guide + "/" + chapter.key + ".json"];
      if (!load) throw new Error("Guide document is missing from the build: " + guide + "/" + chapter.key);
      const document = (await load()).default;
      return { page: chapter, document: { ...document, html: guideDocumentLinks(document.html, pages) } };
    }),
  );
  return { page, chapters };
}
