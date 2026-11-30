// Authored chapter URLs become local sections without changing the Markdown sources.
export function guideSectionId(key: string): string {
  return "guide-" + key.replaceAll("/", "-");
}

export function guideDocumentLinks(
  html: string,
  chapters: ReadonlyArray<{ key: string; href: string }>,
  externalSiteRoot?: string,
): string {
  const targets = new Map(chapters.map((chapter) => [chapter.href.replace(/\/$/, ""), guideSectionId(chapter.key)]));
  return html.replace(/href="([^"]+)"/g, (attribute, href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return attribute;
    const url = new URL(href, "https://zenobi-us.github.io");
    const section = targets.get(url.pathname.replace(/\/$/, ""));
    if (section) return 'href="' + (url.hash || "#" + section) + '"';
    return externalSiteRoot ? 'href="' + externalSiteRoot + href + '"' : attribute;
  });
}
