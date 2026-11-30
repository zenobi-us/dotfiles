#!/usr/bin/env -S mise x -- bun --install=fallback
/**
 * Validate a report written from the writing-reports template.
 *
 *     validate-report.ts <path-to-index.html>
 *
 * Prints one line per violation and exits 1. Prints "report validation: ok"
 * and exits 0 when the page is clean.
 */
import { existsSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { dirname, join, resolve, relative, isAbsolute } from "node:path";
import { decodeHTMLAttribute } from "entities@6.0.1";

import { sizeOf } from "./imgsize.ts";

const REQUIRED_ASSETS = [
  "assets/theme/v1/tokens.css",
  "assets/theme/v1/base.css",
  "assets/report/v1/report.css",
  "assets/lightbox/v1/lightbox.js",
];

const PLACEHOLDERS = [
  "TICKET &mdash; report title",
  "short claim",
  "Plain description of the screenshot",
];

function attrsOf(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/(\w+)\s*=\s*"([^"]*)"/g)) out[m[1]] = decodeHTMLAttribute(m[2]);
  return out;
}

// HTMLRewriter returns encoded source values, not browser DOM attribute values.
function attribute(element: { getAttribute(name: string): string | null }, name: string): string | null {
  const value = element.getAttribute(name);
  return value === null ? null : decodeHTMLAttribute(value);
}

async function validate(page: string): Promise<string[]> {
  const root = dirname(resolve(page));
  const raw = await Bun.file(page).text();

  // Parse metadata as HTML so comments, quoted prose and attribute order cannot
  // select a reader. Unknown explicit versions never fall back to legacy input.
  const versions: (string | null)[] = [];
  let headVersions = 0;
  let reportRoots = 0;
  const links: string[] = [];
  const localReferences: string[] = [];
  let hasBase = false;
  let unsupportedResource = false;
  await new HTMLRewriter()
    .on("meta", { element(element) {
      if (attribute(element, "name")?.toLowerCase() === "schemaversion") {
        versions.push(attribute(element, "content"));
      }
    } })
    .on("head meta", { element(element) {
      if (attribute(element, "name")?.toLowerCase() === "schemaversion") headVersions++;
    } })
    .on("*", { element(element) {
      if (attribute(element, "class")?.split(/[\t\n\f\r ]+/).includes("report")) reportRoots++;
    } })
    .on("base", { element() { hasBase = true; } })
    // Only href/src have portable-file readers. Reject alternate selection and
    // embedded documents rather than guess at URL lists or nested resources.
    .on("[srcset], [imagesrcset], [poster], [data], [srcdoc], [background], [ping], [action], [formaction], [xlink\\:href], object, embed, iframe, frame, applet", {
      element() { unsupportedResource = true; },
    })
    .on("meta[http-equiv]", { element(element) {
      if (attribute(element, "http-equiv")?.toLowerCase() === "refresh") unsupportedResource = true;
    } })
    .on("link, script", { element(element) {
      const path = attribute(element, element.tagName === "script" ? "src" : "href");
      if (path !== null) links.push(path);
    } })
    .on("[href], [src]", { element(element) {
      for (const attributeName of ["href", "src"]) {
        const value = attribute(element, attributeName);
        if (value !== null && !value.startsWith("#") &&
            !(attributeName === "href" && element.tagName === "a" && /^https?:\/\//i.test(value))) {
          localReferences.push(value);
        }
      }
    } })
    .transform(new Response(raw)).text();
  if (headVersions !== versions.length || versions.length > 1 ||
      (versions.length === 1 && versions[0] !== "html-evidence-report/v1")) {
    return ["unsupported or duplicate schemaVersion metadata; expected html-evidence-report/v1. No conversion was performed."];
  }
  if (reportRoots !== 1 || links.join("|") !== REQUIRED_ASSETS.join("|")) {
    return ["not a supported HTML evidence report: expected one .report root and the four v1 asset links in order."];
  }
  if (hasBase) return ["a <base> element changes portable link resolution. Remove it before validation."];
  if (unsupportedResource) return ["unsupported browser resource construct. Use packaged href/src files from the report markup vocabulary."];
  const canonicalRoot = await realpath(root);
  const localFiles = new Map<string, string>();
  for (const reference of localReferences) {
    let path: string;
    try { path = decodeURIComponent(reference.split(/[?#]/, 1)[0]); }
    catch { return ["a local link has invalid URL encoding. No conversion was performed."]; }
    if (!path || /^(?:\/|[a-z][a-z0-9+.-]*:)/i.test(path) || path.includes("\\") ||
        path.split("/").includes("..") || path.includes("\0")) {
      return ["a local link escapes the portable report directory. No conversion was performed."];
    }
    if (!existsSync(join(root, path))) return ["a local report link is missing on disk."];
    const realTarget = await realpath(join(root, path));
    const target = relative(canonicalRoot, realTarget);
    if (target.startsWith("..") || isAbsolute(target) ||
        realTarget !== resolve(canonicalRoot, path) || !(await stat(realTarget)).isFile()) {
      return ["a local report link is not a portable file inside the report directory."];
    }
    localFiles.set(reference, realTarget);
  }
  // HTML comments carry the template's own instructions, which name the very
  // things this script forbids. Strip them before checking anything.
  const src = raw.replace(/<!--[\s\S]*?-->/g, "");
  const bad: string[] = [];
  const fail = (msg: string) => bad.push(msg);

  // <pre> and <code> contents are exempt from the colour rule.
  const exempt = src
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, "")
    .replace(/<code\b[\s\S]*?<\/code>/gi, "");

  // 1. no <style> block, no style attribute, no inline script body
  if (/<style\b/i.test(src))
    fail("a <style> block is present. Every rule belongs in assets/report/v1/report.css.");
  if (/\sstyle\s*=/i.test(src))
    fail('a style="" attribute is present. Use a class from references/markup.md.');
  for (const m of src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1].trim())
      fail("an inline <script> body is present. The lightbox is linked, never pasted.");
  }

  // 2. no raw hex colour outside <pre> and <code>
  for (const m of exempt.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
    const at = m.index ?? 0;
    const before = exempt.slice(Math.max(0, at - 8), at);
    if (before.endsWith("&") && decodeHTMLAttribute(`&${m[0]}`) !== `&${m[0]}`) continue;
    if (before.includes('href="') || before.includes("href='")) continue; // an anchor
    const tail = exempt.slice(at, at + 40).split("\n")[0];
    fail(`raw colour ${tail} outside <pre>/<code>. Use a token class instead.`);
  }


  // 4. every <img> carries class, src, alt, width, height — and the size is real
  const imgs = [...src.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  if (imgs.length === 0)
    fail("the report has no <img>. A report without screenshots is not evidence.");

  for (const tag of imgs) {
    const attrs = attrsOf(tag);
    for (const need of ["class", "src", "alt", "width", "height"]) {
      if (!attrs[need]) fail(`<img> is missing ${need}: ${tag.slice(0, 90)}`);
    }
    if (attrs.class && !attrs.class.includes("figure__image"))
      fail(`<img> is not class="figure__image": ${tag.slice(0, 90)}`);

    const src_ = attrs.src;
    if (!src_) continue;
    const file = localFiles.get(src_);
    if (!file) {
      fail(`screenshot is not a resolved local file: ${src_}`);
      continue;
    }
    if (attrs.width && attrs.height) {
      const size = await sizeOf(file);
      if (!size) {
        fail(
          `cannot read the real size of ${src_}, so its width and height cannot be ` +
            `trusted. Save it as PNG, or install ImageMagick.`,
        );
      } else if (String(size.width) !== attrs.width || String(size.height) !== attrs.height) {
        fail(
          `${src_} declares ${attrs.width}x${attrs.height} but the file is ` +
            `${size.width}x${size.height}. Read sizes with scripts/imgsize.ts, do not guess.`,
        );
      }
    }
  }

  // 5. every .figure holds a .figure__caption
  for (const m of src.matchAll(/<figure\b[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/figure>/gi)) {
    if (m[1].includes("figure") && !m[2].includes("figure__caption"))
      fail("a .figure has no .figure__caption. Say what the shot proves.");
  }

  // 6. every summary link resolves to an id that exists
  const ids = new Set([...src.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of src.matchAll(/class="summary__link"\s+href="#([^"]+)"/g)) {
    if (!ids.has(m[1]))
      fail(`summary row links to #${m[1]}, which no element on the page declares.`);
  }
  for (const row of src.matchAll(/<tr class="summary__row">([\s\S]*?)<\/tr>/g)) {
    const cells = [...row[1].matchAll(/<td class="summary__cell">([\s\S]*?)<\/td>/g)].map(
      (m) => m[1],
    );
    if (cells.length > 0 && cells.some((c) => !c.includes("summary__link")))
      fail("a summary row has a cell with no jump link. The whole row must be clickable.");
  }

  // 7. the sections the skill requires
  if (!src.includes('id="notdone"')) {
    fail(
      'the report has no id="notdone" section. A report that hides its gaps is worth ' +
        "less than one that names them.",
    );
  }

  // 8. the template placeholders are gone
  for (const ph of PLACEHOLDERS) {
    if (src.includes(ph)) fail(`template placeholder left in place: "${ph}"`);
  }

  return [...new Set(bad)];
}

if (import.meta.main) {
  const page = Bun.argv[2];
  if (!page || Bun.argv.length !== 3) {
    console.error("usage: validate-report.ts <path-to-index.html>");
    process.exit(2);
  }
  if (!existsSync(page)) {
    console.error(`error: no such file: ${page}`);
    process.exit(1);
  }

  const bad = await validate(page);
  if (bad.length > 0) {
    for (const line of bad) console.log(`  ${line}`);
    console.log(`report validation: ${bad.length} problem(s)`);
    process.exit(1);
  }
  console.log("report validation: ok");
}
