// Exercise the public report commands and preserve complete portable packages.
import { expect, test } from "bun:test";
import { cp, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const scripts = resolve(import.meta.dir, "..");
const marker = '<meta name="schemaVersion" content="html-evidence-report/v1">';
async function invoke(name: string, args: string[]) {
  const child = Bun.spawn([join(scripts, name), ...args], { cwd: tmpdir(), stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { out, err, code };
}
async function snapshot(root: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const path = join(entry.parentPath, entry.name);
      files[path.slice(root.length)] = new Bun.CryptoHasher("sha256").update(await Bun.file(path).arrayBuffer()).digest("hex");
    }
  }
  return files;
}
async function fixture(root: string): Promise<string> {
  const directory = join(root, "report");
  expect((await invoke("new-report.ts", [directory, "Contract smoke &mdash; portable report"])).code).toBe(0);
  const page = join(directory, "index.html");
  const source = await Bun.file(page).text();
  await Bun.write(page, source.replaceAll("short claim", "recorded result")
    .replaceAll("Plain description of the screenshot", "Test fixture pixel")
    .replaceAll('width="1200" height="556"', 'width="1" height="1"'));
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9WQAAAAASUVORK5CYII=", "base64");
  for (const name of ["10-example.png", "20-example.png", "21-example.png"]) await Bun.write(join(directory, "shots", name), pixel);
  await Bun.write(join(directory, "files/test-plan.md"), "Companion fixture. No separate contract identifier.\n");
  return directory;
}

test("current and unversioned reports validate after relocation without changing any bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "report-contract-"));
  try {
    const directory = await fixture(root);
    const before = await snapshot(directory);
    expect((await invoke("validate-report.ts", [join(directory, "index.html")])).code).toBe(0);
    const moved = join(root, "moved");
    await cp(directory, moved, { recursive: true });
    await rm(directory, { recursive: true });
    expect((await invoke("report-cli.ts", ["validate", join(moved, "index.html")])).code).toBe(0);
    expect(await snapshot(moved)).toEqual(before);
    const page = join(moved, "index.html");
    await Bun.write(page, (await Bun.file(page).text()).replace(marker, ""));
    const historical = await snapshot(moved);
    expect((await invoke("validate-report.ts", [page])).code).toBe(0);
    expect(await snapshot(moved)).toEqual(historical);
    expect((await invoke("new-report.ts", [moved, "Must not overwrite"])).code).toBe(1);
    expect(await snapshot(moved)).toEqual(historical);
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const historical of [false, true]) {
  test(`encoded screenshot URLs resolve once and preserve the ${historical ? "historical" : "current"} package`, async () => {
    const root = await mkdtemp(join(tmpdir(), "report-screenshot-url-"));
    try {
      const directory = await fixture(root);
      const page = join(directory, "index.html");
      const original = await Bun.file(page).text();
      // A literal percent sequence distinguishes one URL decode from two.
      await cp(join(directory, "shots/10-example.png"), join(directory, "shots/%31%30-example.png"));
      for (const url of [
        "shots/%31%30-example.png",
        "./shots/%31%30-example.png?download=1&amp;view=full#pixel",
        "shots&sol;%2531%2530-example.png#pixel",
      ]) {
        let source = original.replaceAll("shots/10-example.png", url);
        if (historical) source = source.replace(marker, "");
        await Bun.write(page, source);
        const moved = join(root, "relocated");
        await cp(directory, moved, { recursive: true });
        const before = await snapshot(moved);
        const movedPage = join(moved, "index.html");
        expect((await invoke("validate-report.ts", [movedPage])).code).toBe(0);
        expect((await invoke("report-cli.ts", ["validate", movedPage])).code).toBe(0);
        expect(await snapshot(moved)).toEqual(before);
        await Bun.write(movedPage, source.replace('width="1" height="1"', 'width="2" height="1"'));
        const mismatch = await snapshot(moved);
        const result = await invoke("report-cli.ts", ["validate", movedPage]);
        expect(result.code).toBe(1);
        expect(result.out).toContain("declares 2x1 but the file is 1x1");
        expect(await snapshot(moved)).toEqual(mismatch);
        await rm(moved, { recursive: true });
      }
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

for (const metadata of [
  '<meta content="html-evidence-report/v99" name="schemaVersion">',
  '<META NAME=\'schemaVersion\' CONTENT=\'html-evidence-report/v99\'>',
  '<meta name="schemaVersion">',
  marker + marker,
  '</head><body>' + marker,
  '<meta name="schemaVers&#x69;on" content="html-evidence-report/v99">',
  '<meta name="schemaVers&#105;on" content="html-evidence-report&sol;v99">',
  '<meta name="schemaVersion" content="html-evidence-report/v&#57;9">',
  '<meta name="schemaVers&#105;on">',
  '<meta name="schemaVers&#x69;on" content="">',
  marker + '<meta name="schemaVers&#105;on" content="html-evidence-report&sol;v1">',
  '</head><body><meta name="schemaVers&#x69;on" content="html-evidence-report&sol;v1">',
]) {
  test(`unknown, missing or duplicate explicit metadata rejects without writes: ${metadata}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "report-rejection-"));
    try {
      const directory = await fixture(root);
      const page = join(directory, "index.html");
      await Bun.write(page, (await Bun.file(page).text()).replace(marker, metadata));
      const before = await snapshot(directory);
      const result = await invoke("validate-report.ts", [page]);
      expect(result.code).toBe(1);
      expect(result.out).toContain("schemaVersion");
      expect((await invoke("validate-report.ts", [page, "--upgrade"])).code).toBe(2);
      expect(await snapshot(directory)).toEqual(before);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

for (const change of ["outside", "missing", "symlink", "internal-symlink", "base", "order", "encoded-root"]) {
  test(`nonportable ${change} input rejects without modifying content or assets`, async () => {
    const root = await mkdtemp(join(tmpdir(), "report-portability-"));
    try {
      const directory = await fixture(root);
      const page = join(directory, "index.html");
      let source = await Bun.file(page).text();
      if (change === "outside") source = source.replace("files/test-plan.md", "files/%2e%2e/%2e%2e/outside.txt");
      if (change === "missing") await rm(join(directory, "files/test-plan.md"));
      if (change === "symlink" || change === "internal-symlink") {
        await Bun.write(join(root, "outside.txt"), "Outside report");
        await rm(join(directory, "files/test-plan.md"));
        await symlink(change === "symlink" ? join(root, "outside.txt") : join(directory, "index.html"), join(directory, "files/test-plan.md"));
      }
      if (change === "base") source = source.replace("<head>", '<head><base href="https://example.org/">');
      if (change === "order") source = source.replace("assets/theme/v1/tokens.css", "ASSET").replace("assets/theme/v1/base.css", "assets/theme/v1/tokens.css").replace("ASSET", "assets/theme/v1/base.css");
      if (change === "encoded-root") source = source.replace("</body>", '<div class="rep&#111;rt"></div></body>');
      await Bun.write(page, source);
      const before = await snapshot(directory);
      expect((await invoke("validate-report.ts", [page])).code).toBe(1);
      expect(await snapshot(directory)).toEqual(before);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

for (const resource of ["https://example.org/remote.png", "shots/missing.png", "../outside.png"]) {
  for (const markup of [
    `<img srcset="${resource} 2x">`,
    `<source srcset='${resource} 2x'>`,
    `<link imagesrcset="${resource} 2x">`,
    `<object data="${resource}"></object>`,
    `<video poster="${resource}"></video>`,
  ]) {
    test(`alternate browser resource rejects without writes: ${markup}`, async () => {
      const root = await mkdtemp(join(tmpdir(), "report-selection-"));
      try {
        const directory = await fixture(root);
        const page = join(directory, "index.html");
        const source = await Bun.file(page).text();
        const changed = markup.startsWith("<img ")
          ? source.replace('src="shots/10-example.png"', `src="shots/10-example.png" SRCSET='${resource} 2x'`)
          : source.replace("</body>", `${markup}</body>`);
        await Bun.write(page, changed);
        const before = await snapshot(directory);
        const result = await invoke("validate-report.ts", [page]);
        expect(result.code).toBe(1);
        expect(result.out).toContain("unsupported browser resource");
        expect(await snapshot(directory)).toEqual(before);
      } finally { await rm(root, { recursive: true, force: true }); }
    });
  }
}

for (const markup of [
  '<img srcset="shots/10-example.png 2x">',
  '<iframe srcdoc="<img src=https://example.org/remote.png>"></iframe>',
  '<embed src="shots/10-example.png">',
  '<svg><image xlink:href="https://example.org/remote.png"/></svg>',
  '<body background="https://example.org/remote.png">',
  '<a href="#notdone" ping="https://example.org/ping">Citation</a>',
  '<form action="https://example.org/submit"></form>',
  '<button formaction="https://example.org/submit">Submit</button>',
  '<meta http-equiv="refresh" content="0;url=https://example.org/">',
  '<meta http-equiv="refr&#x65;sh" content="0;url=https://example.org/">',
  '<meta http-equiv="refr&#101;sh" content="0;url=https://example.org/">',
  '<meta http-equiv="&#114efresh" content="0;url=https://example.org/">',
]) {
  test(`unsupported resource syntax rejects without writes: ${markup}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "report-resource-syntax-"));
    try {
      const directory = await fixture(root);
      const page = join(directory, "index.html");
      await Bun.write(page, (await Bun.file(page).text()).replace("</body>", `${markup}</body>`));
      const before = await snapshot(directory);
      const result = await invoke("validate-report.ts", [page]);
      expect(result.code).toBe(1);
      expect(result.out).toContain("unsupported browser resource");
      expect(await snapshot(directory)).toEqual(before);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

test("external HTTP(S) citations remain portable without changing bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "report-citations-"));
  try {
    const directory = await fixture(root);
    const page = join(directory, "index.html");
    await Bun.write(page, (await Bun.file(page).text()).replace("</body>",
      '<a href="https://example.org/reference">HTTPS citation</a><a href="http://example.org/reference">HTTP citation</a></body>'));
    const before = await snapshot(directory);
    expect((await invoke("report-cli.ts", ["validate", page])).code).toBe(0);
    expect(await snapshot(directory)).toEqual(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("decoded metadata, report identity and portable URLs retain browser semantics without writes", async () => {
  const root = await mkdtemp(join(tmpdir(), "report-entities-"));
  try {
    const directory = await fixture(root);
    const page = join(directory, "index.html");
    await Bun.write(join(directory, "files/a&b.txt"), "Authored companion.");
    await Bun.write(page, (await Bun.file(page).text())
      .replace(marker, '<meta name="schemaVers&#105;on" content="html-evidence-report&sol;v&#49;">')
      .replace('class="report"', 'class="rep&#x6f;rt"')
      .replaceAll("assets/theme/v1/", "assets&sol;theme&sol;v1&sol;")
      .replaceAll("shots/10-example.png", "shots&sol;10-example.png")
      .replace("</body>", '<a href="files/a&amp;b.txt">Companion</a><a href="https&colon;&sol;&sol;example.org/?a=1&amp;b=2">Citation</a></body>'));
    const before = await snapshot(directory);
    expect((await invoke("report-cli.ts", ["validate", page])).code).toBe(0);
    expect(await snapshot(directory)).toEqual(before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const href of ["files&sol;&period;&period;&sol;&period;&period;&sol;outside.txt", "&sol;&sol;example.org/remote", "https&colon;&sol;&sol;example.org/image.png"]) {
  test(`decoded nonportable resource rejects without writes: ${href}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "report-entity-url-"));
    try {
      const directory = await fixture(root);
      const page = join(directory, "index.html");
      await Bun.write(page, (await Bun.file(page).text()).replace('src="shots/10-example.png"', `src="${href}"`));
      const before = await snapshot(directory);
      expect((await invoke("validate-report.ts", [page])).code).toBe(1);
      expect(await snapshot(directory)).toEqual(before);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

for (const url of [
  "shots/%ZZ-example.png",
  "shots/%2e%2e/%2e%2e/outside.png",
  "https%3A%2F%2Fexample.org/image.png",
  "shots/%00-example.png",
  "shots/%31%30-missing.png?view=full#pixel",
]) {
  test(`unsafe or missing screenshot URL rejects without writes: ${url}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "report-screenshot-rejection-"));
    try {
      const directory = await fixture(root);
      const page = join(directory, "index.html");
      await Bun.write(page, (await Bun.file(page).text()).replaceAll("shots/10-example.png", url));
      const before = await snapshot(directory);
      expect((await invoke("report-cli.ts", ["validate", page])).code).toBe(1);
      expect(await snapshot(directory)).toEqual(before);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}
