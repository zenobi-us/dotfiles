// Static route discovery and content compilation share the same authored guide inventory.
import { readdirSync } from "node:fs";
import { join } from "node:path";

export function guideFiles(directory: string): Array<{ guide: string; key: string; path: string; href: string }> {
  const files: string[] = [];
  collectGuideFiles(directory, "", files);
  return files.toSorted().map((path) => {
    const parts = path.slice(0, -3).split("/");
    const guide = parts.shift()!;
    const key = parts.join("/");
    if (!key) throw new Error("Guide documents must live inside a guide directory: " + path);
    return { guide, key, path, href: "/guides/" + guide + "/" + (key === "index" ? "" : key + "/") };
  });
}

function collectGuideFiles(directory: string, relative: string, files: string[]): void {
  for (const entry of readdirSync(join(directory, relative), { withFileTypes: true })) {
    const path = relative ? relative + "/" + entry.name : entry.name;
    if (entry.isDirectory()) collectGuideFiles(directory, path, files);
    else if (entry.isFile() && entry.name.endsWith(".md")) files.push(path);
  }
}
