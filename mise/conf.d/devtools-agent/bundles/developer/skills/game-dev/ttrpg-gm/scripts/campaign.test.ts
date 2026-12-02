// Real command regressions protect private state and byte-preserving save boundaries.
import { test, expect } from "bun:test";
import { mkdtemp, readFile, writeFile, rm, mkdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const cli = resolve(import.meta.dir, "campaign.ts");
const examples = resolve(import.meta.dir, "../examples");

test("current and historical campaigns reload privately and save only authorized changes", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-check-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const path = resolve(root, `${version}.md`);
      const authored = original.replace("  stress: [0-100]", "  stress: 41\n  unknown_gauge: secret-gauge").replace("[What player doesn't know]", "secret-agenda") + "\n## Unmapped Lore\nsecret-lore\n";
      await writeFile(path, authored);
      const player = run("read", version);
      expect(player.exitCode).toBe(0);
      expect(player.stdout.toString()).toContain("## Current Situation");
      for (const secret of ["secret-gauge", "secret-agenda", "secret-lore", "INTERNAL_STATE", "Hidden Weakness", "GAUGES"]) expect(player.stdout.toString()).not.toContain(secret);
      expect(run("read", version, "--gm").stdout.toString()).toBe(authored);
      expect(await readFile(path, "utf8")).toBe(authored);
      const request = resolve(root, "request.json");
      await writeFile(request, JSON.stringify({ section: "Location", expected: "[Current place]", text: "North gate" }));
      expect(run("update", version, request).exitCode).toBe(0);
      const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored.replace("**Location:** [Current place]", "**Location:** North gate");
      expect(await readFile(path, "utf8")).toBe(saved);
      expect(run("read", version, "--gm").stdout.toString()).toBe(saved);
      expect(run("update", version, request).exitCode).toBe(1);
      expect(await readFile(path, "utf8")).toBe(saved);
      for (const rejected of [
        { section: "Location", expected: "North gate", text: "elsewhere", unknown: true },
        { section: "Location", expected: "North gate", text: "<!-- hidden -->" },
        { section: "unknown-section", expected: "", text: "elsewhere" },
      ]) {
        await writeFile(request, JSON.stringify(rejected));
        expect(run("update", version, request).exitCode).toBe(1);
        expect(await readFile(path, "utf8")).toBe(saved);
      }
      await writeFile(request, JSON.stringify({ section: "adult_mode", expected: "false", text: "true" }));
      expect(run("update", version, request).exitCode).toBe(0);
      const enabled = saved.replace("**Adult Mode:** disabled", "**Adult Mode:** enabled").replace("  adult_mode: false", "  adult_mode: true");
      expect(await readFile(path, "utf8")).toBe(enabled);
      expect(run("upgrade", version).exitCode).toBe(0);
      expect(await readFile(path, "utf8")).toBe(enabled);
      expect(run("create", version, resolve(examples, "campaign-v2.md")).exitCode).toBe(1);
      expect(await readFile(path, "utf8")).toBe(enabled);
    }
    expect(run("create", "new", resolve(examples, "campaign-v1.md")).exitCode).toBe(0);
    expect((await stat(resolve(root, "new.md"))).mode & 0o777).toBe(0o600);
    const historical = await readFile(resolve(examples, "campaign-v1.md"), "utf8");
    await writeFile(resolve(root, "legacy.md"), historical);
    expect(run("upgrade", "legacy").exitCode).toBe(0);
    expect(await readFile(resolve(root, "legacy.md"), "utf8")).toBe("<!-- schemaVersion: ttrpg-campaign/v2 -->\n" + historical);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("private body updates retain heading text without admitting new structure", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-retained-headings-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    const memory = "# Private memory\n### Private memory\n#### Private memory\n##### Private memory\n###### Private memory\n### Private memory\nRetain this opaque memory.\n";
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      for (const section of ["INTERNAL_STATE", "PC", "FACTION", "COMPANION", "NPC_NPC", "LOCATION", "QUEST", "INVENTORY", "CONSEQUENCE", "DELAYED"]) {
        const marker = section === "INTERNAL_STATE" ? "<!-- INTERNAL_STATE\n" : `<!-- ${section}_START -->`;
        const authored = original.replace(marker, marker + "\n" + (section === "INTERNAL_STATE" ? "## Private memory\n" : "") + memory);
        const start = authored.indexOf(marker) + marker.length;
        const end = authored.indexOf(section === "INTERNAL_STATE" ? "-->" : `<!-- ${section}_END -->`, start);
        const expected = authored.slice(start, end);
        const text = section === "INTERNAL_STATE" ? expected.replace("  stress: [0-100]", "  stress: 42") : expected.replace("Retain this opaque memory.", "Retain this updated opaque memory.");
        const path = resolve(root, "private.md");
        await writeFile(path, authored);
        expect(run("read", "private", "--gm").stdout.toString()).toBe(authored);
        await writeFile(request, JSON.stringify({ section, expected, text }));
        expect(run("update", "private", request).exitCode).toBe(0);
        const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored.slice(0, start) + text + authored.slice(end);
        expect(await readFile(path, "utf8")).toBe(saved);
        expect(run("read", "private", "--gm").stdout.toString()).toBe(saved);
        const player = run("read", "private");
        expect(player.exitCode).toBe(0);
        for (const secret of ["Private memory", "opaque memory", "INTERNAL_STATE", "GAUGES"]) expect(player.stdout.toString()).not.toContain(secret);
        for (const rejected of [
          { section, expected, text },
          ...[
            text + "## New private heading\n",
            text + "### Private memory\n",
            text.replace("### Private memory\n", "### Changed memory\n"),
            text.replace("### Private memory\n", "inline ### Private memory\n"),
            text + "<!-- injected -->",
            text + "-->",
            text + "schemaVersion: ttrpg-campaign/v99\n",
          ].map(unsafe => ({ section, expected: text, text: unsafe })),
        ]) {
          await writeFile(request, JSON.stringify(rejected));
          const result = run("update", "private", request);
          expect(result.exitCode).toBe(1);
          expect(result.stdout.toString()).toBe("");
          expect(await readFile(path, "utf8")).toBe(saved);
        }
      }
      // A scalar's first character is not a Markdown line boundary in the saved document.
      const scalar = original.replace("**Location:** [Current place]", "**Location:** # Private memory");
      await writeFile(resolve(root, "scalar.md"), scalar);
      await writeFile(request, JSON.stringify({ section: "Location", expected: "# Private memory", text: "\n# Private memory" }));
      const rejected = run("update", "scalar", request);
      expect(rejected.exitCode).toBe(1);
      expect(rejected.stdout.toString()).toBe("");
      expect(await readFile(resolve(root, "scalar.md"), "utf8")).toBe(scalar);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("unsafe campaigns and hidden-only headers never leak or change bytes", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-reject-"));
  const original = await readFile(resolve(examples, "campaign-v2.md"), "utf8");
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    await writeFile(request, JSON.stringify({ section: "Location", expected: "[Current place]", text: "North gate" }));
    const hiddenTitle = original.replace("# Ash Harbour - Session Summary\n", "").replace("GAUGES:", "# secret-title - Session Summary\nGAUGES:");
    const hiddenField = original.replace("**Character:** [Name]\n", "").replace("GAUGES:", "**Character:** secret-character\nGAUGES:");
    const cases = [original.replace("ttrpg-campaign/v2", "ttrpg-campaign/v99"), original + "\nschema: ttrpg-campaign/v1\n", original.replace("<!-- PC_END -->", "<!-- PC_START -->"), original.replace("adult_mode: false", "adult_mode: true"), original.replace("<!-- PC_START -->", "<!-- PC_START -->\n<!--"), hiddenTitle, hiddenField, original.replaceAll("\n", "\r\n"), "unstructured prose"];
    for (const content of cases) {
      const path = resolve(root, "unsafe.md");
      await writeFile(path, content);
      for (const args of [["read", "unsafe"], ["read", "unsafe", "--gm"], ["update", "unsafe", request], ["upgrade", "unsafe"]]) {
        const result = run(...args);
        expect(result.exitCode).toBe(1);
        expect(result.stdout.toString()).toBe("");
        expect(result.stderr.toString()).not.toContain("secret-");
        expect(await readFile(path, "utf8")).toBe(content);
      }
    }
    // A valid save can contain hidden title-like text; successful projection still strips it.
    const privateTitle = original.replace("GAUGES:", "# secret-title - Session Summary\nGAUGES:");
    await writeFile(resolve(root, "private.md"), privateTitle);
    const visible = run("read", "private");
    expect(visible.exitCode).toBe(0);
    expect(visible.stdout.toString()).toContain("# Ash Harbour - Session Summary");
    expect(visible.stdout.toString()).not.toContain("secret-title");
    expect(await readFile(resolve(root, "private.md"), "utf8")).toBe(privateTitle);
    await mkdir(resolve(root, "history"));
    await writeFile(resolve(root, "history", "old.md"), original);
    const immutable = Bun.spawnSync([process.execPath, cli, "update", "old", request], { env: { ...process.env, TTRPG_CAMPAIGNS: resolve(root, "history") } });
    expect(immutable.exitCode).toBe(1);
    expect(await readFile(resolve(root, "history", "old.md"), "utf8")).toBe(original);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("public reload selects the validated title, not an unknown private heading", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-header-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const authored = original.replace("# Ash Harbour - Session Summary", "# GM-only secret: the mayor is a vampire\n\n# Ash Harbour - Session Summary");
      const path = resolve(root, `${version}.md`);
      await writeFile(path, authored);
      const player = run("read", version);
      expect(player.exitCode).toBe(0);
      expect(player.stdout.toString().split("\n")[0]).toBe("# Ash Harbour - Session Summary");
      expect(player.stdout.toString()).not.toContain("GM-only secret");
      const gm = run("read", version, "--gm");
      expect(gm.exitCode).toBe(0);
      expect(gm.stdout.toString()).toBe(authored);
      expect(await readFile(path, "utf8")).toBe(authored);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("narrative schema words stay opaque while declaration fields fail closed", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-prose-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const narrative = "The temple schema: seven doors surround a pit.\nIts schemaVersion: a phrase, not a field.";
      const authored = original + "\n## Unknown Lore\n" + narrative + "\n";
      const path = resolve(root, `${version}.md`);
      await writeFile(path, authored);
      expect(run("read", version).exitCode).toBe(0);
      expect(run("read", version, "--gm").stdout.toString()).toBe(authored);
      expect(await readFile(path, "utf8")).toBe(authored);
      await writeFile(request, JSON.stringify({ section: "Location", expected: "[Current place]", text: "The temple schema: seven doors" }));
      expect(run("update", version, request).exitCode).toBe(0);
      const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored.replace("**Location:** [Current place]", "**Location:** The temple schema: seven doors");
      expect(await readFile(path, "utf8")).toBe(saved);
      expect(run("read", version).exitCode).toBe(0);
      expect(run("read", version, "--gm").stdout.toString()).toBe(saved);
      expect(run("update", version, request).exitCode).toBe(1);
      expect(await readFile(path, "utf8")).toBe(saved);
      for (const field of ["\nschema: ttrpg-campaign/v1", "\n  schemaVersion: ttrpg-campaign/v99", "\nschemaVersion:", "<!-- schemaVersion -->", "<!-- schema: ttrpg-campaign/v1 -->", "prose <!-- schemaVersion: bad -->"]) {
        await writeFile(request, JSON.stringify({ section: "Location", expected: "The temple schema: seven doors", text: field }));
        expect(run("update", version, request).exitCode).toBe(1);
        expect(await readFile(path, "utf8")).toBe(saved);
        const rejected = authored + "\n" + field + "\n";
        await writeFile(path, rejected);
        for (const args of [["read", version], ["read", version, "--gm"], ["update", version, request], ["upgrade", version]]) {
          expect(run(...args).exitCode).toBe(1);
          expect(await readFile(path, "utf8")).toBe(rejected);
        }
        await writeFile(path, saved);
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("adult metadata updates ignore opaque notes and target both real settings", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-adult-fields-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const authored = original.replace("# Ash Harbour - Session Summary", "GM note: **Adult Mode:** disabled\n# Ash Harbour - Session Summary")
        .replace("GAUGES:", "NOTES:\n  adult_mode: true\nGAUGES:")
        + "\n## Unknown Lore\nThe old note says **Adult Mode:** enabled.\n**Adult Mode:** enabled\n";
      const path = resolve(root, `${version}.md`);
      await writeFile(path, authored);
      expect(run("read", version).exitCode).toBe(0);
      expect(run("read", version, "--gm").stdout.toString()).toBe(authored);
      await writeFile(request, JSON.stringify({ section: "Location", expected: "[Current place]", text: "North gate" }));
      expect(run("update", version, request).exitCode).toBe(0);
      const located = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored.replace("**Location:** [Current place]", "**Location:** North gate");
      expect(await readFile(path, "utf8")).toBe(located);
      await writeFile(request, JSON.stringify({ section: "adult_mode", expected: "false", text: "true" }));
      expect(run("update", version, request).exitCode).toBe(0);
      const enabled = located.replace("\n**Adult Mode:** disabled\n", "\n**Adult Mode:** enabled\n").replace("SETTINGS:\n  adult_mode: false", "SETTINGS:\n  adult_mode: true");
      expect(await readFile(path, "utf8")).toBe(enabled);
      const publicRead = run("read", version);
      expect(publicRead.exitCode).toBe(0);
      expect(publicRead.stdout.toString()).toContain("**Adult Mode:** enabled\n");
      expect(publicRead.stdout.toString()).not.toContain("GM note:");
      expect(run("update", version, request).exitCode).toBe(1);
      expect(await readFile(path, "utf8")).toBe(enabled);
      await writeFile(request, JSON.stringify({ section: "adult_mode", expected: "true", text: "false" }));
      expect(run("update", version, request).exitCode).toBe(0);
      expect(await readFile(path, "utf8")).toBe(located);
      await writeFile(path, authored);
      expect(run("upgrade", version).exitCode).toBe(0);
      expect(await readFile(path, "utf8")).toBe((version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("safety fields are unique within Safety Settings and rejected writes preserve bytes", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-safety-fields-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const authored = original + "\n## Unknown Lore\n**Lines:** Unrelated note\n**Veils:** Unrelated note\n";
      const path = resolve(root, `${version}.md`);
      for (const name of ["Lines", "Veils"]) {
        const expected = name === "Lines" ? "[Topics never included]" : "[Topics off-screen only]";
        await writeFile(path, authored);
        expect(run("read", version).exitCode).toBe(0);
        await writeFile(request, JSON.stringify({ section: name, expected, text: "No gore" }));
        expect(run("update", version, request).exitCode).toBe(0);
        expect(await readFile(path, "utf8")).toBe((version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored.replace(`**${name}:** ${expected}`, `**${name}:** No gore`));
        await writeFile(path, authored);
        for (const duplicate of ["Lines", "Veils"]) {
          await writeFile(request, JSON.stringify({ section: name, expected, text: `No gore\n**${duplicate}:** Gore allowed` }));
          const rejected = run("update", version, request);
          expect(rejected.exitCode).toBe(1);
          expect(rejected.stdout.toString()).toBe("");
          expect(await readFile(path, "utf8")).toBe(authored);
        }
        const corrupt = authored.replace("## Safety Settings\n", `## Safety Settings\n**${name}:** Conflicting value\n`);
        await writeFile(path, corrupt);
        for (const args of [["read", version], ["read", version, "--gm"], ["update", version, request], ["upgrade", version]]) {
          const rejected = run(...args);
          expect(rejected.exitCode).toBe(1);
          expect(rejected.stdout.toString()).toBe("");
          expect(await readFile(path, "utf8")).toBe(corrupt);
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("opaque comment headings do not change visible section boundaries", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-comment-headings-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      for (const authored of [
        original.replace("<!-- INTERNAL_STATE\n", "<!-- Opaque note\n## Player Character\nprivate-heading\n-->\n<!-- INTERNAL_STATE\n"),
        original.replace("GAUGES:\n", "## Current Situation\nprivate-heading\nGAUGES:\n"),
      ]) {
        const path = resolve(root, `${version}.md`);
        await writeFile(path, authored);
        const player = run("read", version);
        expect(player.exitCode).toBe(0);
        expect(player.stdout.toString()).not.toContain("private-heading");
        const gm = run("read", version, "--gm");
        expect(gm.exitCode).toBe(0);
        expect(gm.stdout.toString()).toBe(authored);
        expect(await readFile(path, "utf8")).toBe(authored);
        expect(run("upgrade", version).exitCode).toBe(0);
        expect(await readFile(path, "utf8")).toBe((version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored);
      }
      for (const invalid of [
        original + "\n## Current Situation\nDuplicate\n",
        original.replace("## Next Session Hooks\n", "## Missing Hooks\n"),
        original.replace("## Safety Settings\n", "## Swap\n").replace("## Next Session Hooks\n", "## Safety Settings\n").replace("## Swap\n", "## Next Session Hooks\n"),
      ]) {
        const path = resolve(root, `${version}.md`);
        await writeFile(path, invalid);
        for (const args of [["read", version], ["read", version, "--gm"], ["upgrade", version]]) {
          expect(run(...args).exitCode).toBe(1);
          expect(await readFile(path, "utf8")).toBe(invalid);
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("deeper headings and inline section names stay opaque before and after real sections", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-heading-lines-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    const draft = resolve(root, "draft.md");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const path = resolve(root, `${version}.md`);
      await writeFile(path, original);
      const baseline = run("read", version);
      expect(baseline.exitCode).toBe(0);
      for (const prefix of ["### ", "See ## "]) {
        const authored = original.replace("**Character:**", `${prefix}Current Situation\n**Character:**`)
          .replace("GAUGES:\n", "## Player Character\nprivate-heading\nGAUGES:\n")
          + `\n${prefix}Current Situation\n${prefix}Safety Settings\n${prefix}Next Session Hooks\nprivate-lore\n`;
        await writeFile(path, authored);
        const player = run("read", version);
        expect(player.exitCode).toBe(0);
        expect(player.stdout.toString()).toBe(baseline.stdout.toString());
        const gm = run("read", version, "--gm");
        expect(gm.exitCode).toBe(0);
        expect(gm.stdout.toString()).toBe(authored);
        expect(await readFile(path, "utf8")).toBe(authored);
        await writeFile(request, JSON.stringify({ section: "Location", expected: "[Current place]", text: "North gate" }));
        expect(run("update", version, request).exitCode).toBe(0);
        const identity = version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "";
        const saved = identity + authored.replace("**Location:** [Current place]", "**Location:** North gate");
        expect(await readFile(path, "utf8")).toBe(saved);
        expect(run("read", version, "--gm").stdout.toString()).toBe(saved);
        expect(run("read", version).stdout.toString()).toBe(baseline.stdout.toString().replace("**Location:** [Current place]", "**Location:** North gate"));
        await writeFile(path, authored);
        expect(run("upgrade", version).exitCode).toBe(0);
        expect(await readFile(path, "utf8")).toBe(identity + authored);
        await writeFile(draft, authored);
        const name = `${version}-${prefix === "### " ? "deeper" : "inline"}`;
        expect(run("create", name, draft).exitCode).toBe(0);
        expect(await readFile(resolve(root, `${name}.md`), "utf8")).toBe(identity + authored);
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("hooks updates retain opaque comments and all bytes outside the selected section", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-hooks-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      const marker = "## Next Session Hooks\n";
      const prefix = original.slice(0, original.indexOf(marker) + marker.length);
      const comment = "<!-- Opaque hook\n## Private heading\nsecret-hook\n-->";
      const expected = `\n- Old hook\n${comment}\n- Keep this thread\n\n`;
      const text = `\n- Meet at the quay\n${comment}\n- Keep this thread\n\n`;
      const suffix = "## Unknown Lore\nUnrelated bytes.\n<!-- Other secret -->\n";
      const authored = prefix + expected + suffix;
      const path = resolve(root, `${version}.md`);
      await writeFile(path, authored);
      await writeFile(request, JSON.stringify({ section: "Next Session Hooks", expected, text }));
      expect(run("update", version, request).exitCode).toBe(0);
      const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + prefix + text + suffix;
      expect(await readFile(path, "utf8")).toBe(saved);
      expect(run("read", version, "--gm").stdout.toString()).toBe(saved);
      const player = run("read", version);
      expect(player.exitCode).toBe(0);
      for (const secret of ["secret-hook", "Meet at the quay", "Other secret"]) expect(player.stdout.toString()).not.toContain(secret);
      expect(run("update", version, request).exitCode).toBe(1);
      expect(await readFile(path, "utf8")).toBe(saved);
      for (const replacement of [
        text.trimEnd(),
        text + "## Injected Section\n",
        text + "schemaVersion: ttrpg-campaign/v99\n",
        text + "<!-- New secret -->",
        text + "<!-- PC_START -->",
        text.replace(comment, ""),
        text.replace("secret-hook", "changed-secret"),
        text + "-->",
      ]) {
        await writeFile(request, JSON.stringify({ section: "Next Session Hooks", expected: text, text: replacement }));
        expect(run("update", version, request).exitCode).toBe(1);
        expect(await readFile(path, "utf8")).toBe(saved);
      }
      const inline = "<!-- memo -->## Extra\n";
      const shifted = "## Extra\n<!-- memo -->\n";
      await writeFile(path, prefix + inline + suffix);
      await writeFile(request, JSON.stringify({ section: "Next Session Hooks", expected: inline, text: shifted }));
      const rejected = run("update", version, request);
      expect(rejected.exitCode).toBe(1);
      expect(rejected.stdout.toString()).toBe("");
      expect(await readFile(path, "utf8")).toBe(prefix + inline + suffix);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30000);

test("scalar identity-like narrative uses its actual saved line context", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-scalar-context-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    const path = resolve(root, "scalar.md");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      for (const section of ["Character", "Location", "Session", "Universe", "Lines", "Veils"]) {
        const prefix = `**${section}:** `;
        const start = original.indexOf(prefix) + prefix.length;
        const end = original.indexOf("\n", start);
        const expected = original.slice(start, end);
        for (const text of ["schema: seven doors", "\tschemaVersion: a remembered map"]) {
          const authored = original.slice(0, start) + text + original.slice(end);
          await writeFile(path, authored);
          const reader = run("read", "scalar", "--gm");
          expect(reader.exitCode).toBe(0);
          expect(reader.stdout.toString()).toBe(authored);
          await writeFile(path, original);
          await writeFile(request, JSON.stringify({ section, expected, text }));
          expect(run("update", "scalar", request).exitCode).toBe(0);
          const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + authored;
          expect(await readFile(path, "utf8")).toBe(saved);
          expect(run("read", "scalar", "--gm").stdout.toString()).toBe(saved);
          for (const unsafe of ["\nschema: seven doors", "\nschemaVersion: a remembered map", "<!-- schema: seven doors -->"]) {
            await writeFile(request, JSON.stringify({ section, expected: text, text: unsafe }));
            const rejected = run("update", "scalar", request);
            expect(rejected.exitCode).toBe(1);
            expect(rejected.stdout.toString()).toBe("");
            expect(await readFile(path, "utf8")).toBe(saved);
          }
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 60000);

test("selected bodies and scalars retain exact opaque comments under one save boundary", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-retained-comments-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const request = resolve(root, "request.json");
    const path = resolve(root, "opaque.md");
    const second = "<!-- another private memory -->";
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      for (const section of ["PC", "FACTION", "COMPANION", "NPC_NPC", "LOCATION", "QUEST", "INVENTORY", "CONSEQUENCE", "DELAYED", "SITUATION", "Next Session Hooks", "Character", "Location", "Session", "Universe", "Lines", "Veils"]) {
        const scalar = ["Character", "Location", "Session", "Universe", "Lines", "Veils"].includes(section);
        const first = scalar ? "<!-- private opaque memory -->" : "<!-- private opaque memory\n## Concealed heading\n-->";
        const marker = scalar ? `**${section}:** ` : section === "SITUATION" ? "## Current Situation\n" : section === "Next Session Hooks" ? "## Next Session Hooks\n" : `<!-- ${section}_START -->`;
        const start = original.indexOf(marker) + marker.length;
        const end = scalar ? original.indexOf("\n", start) : section === "SITUATION" ? original.indexOf("<!-- INTERNAL_STATE\n", start) : section === "Next Session Hooks" ? original.length : original.indexOf(`<!-- ${section}_END -->`, start);
        const expected = scalar ? `Old value ${first} ${second}` : `\nOld value\n${first}\n${second}\n`;
        const text = expected.replace("Old value", "New value");
        const authored = original.slice(0, start) + expected + original.slice(end);
        await writeFile(path, authored);
        const gm = run("read", "opaque", "--gm");
        expect(gm.exitCode).toBe(0);
        expect(gm.stdout.toString()).toBe(authored);
        const initialPlayer = run("read", "opaque");
        expect(initialPlayer.exitCode).toBe(0);
        await writeFile(request, JSON.stringify({ section, expected, text }));
        expect(run("update", "opaque", request).exitCode).toBe(0);
        const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + original.slice(0, start) + text + original.slice(end);
        expect(await readFile(path, "utf8")).toBe(saved);
        expect(run("read", "opaque", "--gm").stdout.toString()).toBe(saved);
        const player = run("read", "opaque");
        expect(player.exitCode).toBe(0);
        expect(player.stdout.toString()).not.toContain("private");
        if (["Character", "Location", "Session", "Universe"].includes(section)) {
          expect(player.stdout.toString().split("\n")).toContain(`**${section}:** New value  `);
        } else if (section === "SITUATION") {
          expect(player.stdout.toString()).toContain("## Current Situation\nNew value\n");
        } else {
          expect(player.stdout.toString()).not.toContain("New value");
        }
        for (const unsafe of [
          text.replace(first, ""),
          text.replace(first, "<!-- altered private memory -->"),
          text.replace(`${first}${scalar ? " " : "\n"}${second}`, `${second}${scalar ? " " : "\n"}${first}`),
          text + first,
          text + "<!-- introduced -->",
          text + "<!--",
          text + "-->",
        ]) {
          await writeFile(request, JSON.stringify({ section, expected: text, text: unsafe }));
          const rejected = run("update", "opaque", request);
          expect(rejected.exitCode).toBe(1);
          expect(rejected.stdout.toString()).toBe("");
          expect(await readFile(path, "utf8")).toBe(saved);
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 120000);

test("scalar saves select whole multiline comments and preserve real line boundaries", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-multiline-scalars-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const path = resolve(root, "scalar.md");
    const request = resolve(root, "request.json");
    const first = "<!-- private memory\n## Safety Settings\n**Location:** hidden field\n-->";
    const second = "<!-- another memory\n### Hidden heading\n-->";
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      for (const section of ["Character", "Location", "Session", "Universe", "Lines", "Veils"]) {
        const marker = `**${section}:** `;
        const start = original.indexOf(marker) + marker.length;
        const end = original.indexOf("\n", start);
        for (const [expected, publicValue] of [
          [`${first} Old value ${second}`, " Old value "],
          [`Old ${first} value ${second}`, "Old  value "],
          [`Old value ${first}${second}`, "Old value "],
        ]) {
          const text = expected.replace("Old", "New");
          const authored = original.slice(0, start) + expected + original.slice(end);
          await writeFile(path, authored);
          const gm = run("read", "scalar", "--gm");
          expect(gm.exitCode).toBe(0);
          expect(gm.stdout.toString()).toBe(authored);
          const before = run("read", "scalar");
          expect(before.exitCode).toBe(0);
          const publicField = ["Character", "Location", "Session", "Universe"].includes(section);
          if (publicField) expect(before.stdout.toString().split("\n")).toContain(marker + publicValue);
          else expect(before.stdout.toString()).not.toContain(marker);
          expect(await readFile(path, "utf8")).toBe(authored);
          await writeFile(request, JSON.stringify({ section, expected, text }));
          expect(run("update", "scalar", request).exitCode).toBe(0);
          const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + original.slice(0, start) + text + original.slice(end);
          expect(await readFile(path, "utf8")).toBe(saved);
          expect(run("read", "scalar", "--gm").stdout.toString()).toBe(saved);
          const after = run("read", "scalar");
          expect(after.exitCode).toBe(0);
          if (publicField) expect(after.stdout.toString().split("\n")).toContain(marker + publicValue.replace("Old", "New"));
          else expect(after.stdout.toString()).not.toContain(marker);
          for (const secret of ["private memory", "hidden field", "another memory", "Hidden heading"]) expect(after.stdout.toString()).not.toContain(secret);
          for (const unsafe of [
            text.replace(first, ""), text.replace("private memory", "changed memory"),
            text.replace(/<!--[\s\S]*?-->/g, comment => comment === first ? second : first),
            text + first, text + "<!-- new -->", text.replace("-->", ""),
            text + "\nschemaVersion: ttrpg-campaign/v99", text + "\n## Changed section",
            text + `\n${marker}Duplicate`,
          ]) {
            expect(unsafe).not.toBe(text);
            await writeFile(request, JSON.stringify({ section, expected: text, text: unsafe }));
            const rejected = run("update", "scalar", request);
            expect(rejected.exitCode).toBe(1);
            expect(rejected.stdout.toString()).toBe("");
            expect(await readFile(path, "utf8")).toBe(saved);
          }
          await writeFile(request, JSON.stringify({ section, expected, text }));
          const stale = run("update", "scalar", request);
          expect(stale.exitCode).toBe(1);
          expect(stale.stdout.toString()).toBe("");
          expect(await readFile(path, "utf8")).toBe(saved);
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 120000);

test("public scalars reject blank visible values before creation or mutation", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-blank-scalars-"));
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, cli, ...args], { env: { ...process.env, TTRPG_CAMPAIGNS: root } });
  try {
    const path = resolve(root, "scalar.md");
    const source = resolve(root, "source.md");
    const request = resolve(root, "request.json");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      for (const section of ["Character", "Location", "Session", "Universe"]) {
        const marker = `**${section}:** `;
        const start = original.indexOf(marker) + marker.length;
        const end = original.indexOf("\n", start);
        for (const blank of [" \t ", "<!-- secret-scalar -->", " <!-- secret-scalar\n**Location:** hidden\n--> \t"]) {
          const invalid = original.slice(0, start) + blank + original.slice(end);
          await writeFile(source, invalid);
          const creation = run("create", "new", source);
          expect(creation.exitCode).toBe(1);
          expect(creation.stdout.toString()).toBe("");
          expect(creation.stderr.toString()).not.toContain("secret-scalar");
          expect(await Bun.file(resolve(root, "new.md")).exists()).toBe(false);
          expect(await readFile(source, "utf8")).toBe(invalid);
          await writeFile(path, invalid);
          await writeFile(request, JSON.stringify({ section, expected: blank, text: "Visible" + blank }));
          for (const args of [["update", "scalar", request], ["upgrade", "scalar"], ["read", "scalar"], ["read", "scalar", "--gm"]]) {
            const rejected = run(...args);
            expect(rejected.exitCode).toBe(1);
            expect(rejected.stdout.toString()).toBe("");
            expect(rejected.stderr.toString()).not.toContain("secret-scalar");
            expect(await readFile(path, "utf8")).toBe(invalid);
          }
          // Keep identical comments so destination validation, not comment preservation, rejects.
          const expected = "Visible" + blank;
          const valid = original.slice(0, start) + expected + original.slice(end);
          await writeFile(path, valid);
          expect(run("read", "scalar").exitCode).toBe(0);
          await writeFile(request, JSON.stringify({ section, expected, text: blank }));
          const destination = run("update", "scalar", request);
          expect(destination.exitCode).toBe(1);
          expect(destination.stdout.toString()).toBe("");
          expect(destination.stderr.toString()).not.toContain("secret-scalar");
          expect(await readFile(path, "utf8")).toBe(valid);
          expect(run("read", "scalar", "--gm").stdout.toString()).toBe(valid);
        }
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 60000);

test("real skill archives use the installed shared runtime outside the repository", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "campaign-package-"));
  const source = resolve(import.meta.dir, "..");
  const runtime = resolve(import.meta.dir, "../../../../../agent-core/skills/skill-contracts");
  const unpacked = resolve(root, "ttrpg-gm");
  const env = { ...process.env, TTRPG_CAMPAIGNS: resolve(root, "saves"), SKILL_CONTRACTS_ROOT: runtime };
  const run = (...args: string[]) => Bun.spawnSync([process.execPath, "--install=fallback", resolve(unpacked, "scripts/campaign.ts"), ...args], { cwd: root, env });
  try {
    const packed = Bun.spawnSync([process.execPath, "--install=fallback", resolve(source, "package.ts"), "package", source, root], { cwd: root });
    expect(packed.exitCode).toBe(0);
    expect(Bun.spawnSync(["tar", "-xzf", resolve(root, "ttrpg-gm.skill"), "-C", root]).exitCode).toBe(0);
    const help = run("--help");
    expect(help.exitCode).toBe(0);
    expect(help.stdout.toString()).toContain("SKILL_CONTRACTS_ROOT");
    for (const version of ["v1", "v2"]) {
      const original = await readFile(resolve(examples, `campaign-${version}.md`), "utf8");
      expect(run("create", version, resolve(unpacked, `examples/campaign-${version}.md`)).exitCode).toBe(0);
      const saved = (version === "v1" ? "<!-- schemaVersion: ttrpg-campaign/v2 -->\n" : "") + original;
      const path = resolve(env.TTRPG_CAMPAIGNS, `${version}.md`);
      expect(await readFile(path, "utf8")).toBe(saved);
      expect(run("read", version, "--gm").stdout.toString()).toBe(saved);
      const request = resolve(root, "request.json");
      await writeFile(request, JSON.stringify({ section: "Location", expected: "[Current place]", text: "North gate" }));
      expect(run("update", version, request).exitCode).toBe(0);
      const updated = saved.replace("**Location:** [Current place]", "**Location:** North gate");
      expect(await readFile(path, "utf8")).toBe(updated);
      const player = run("read", version);
      expect(player.exitCode).toBe(0);
      expect(player.stdout.toString()).toContain("**Location:** North gate");
      expect(player.stdout.toString()).not.toContain("GAUGES");
      for (const badRuntime of [undefined, "", "relative-runtime", resolve(root, "missing-runtime")]) {
        const dependencyEnv: NodeJS.ProcessEnv = { ...env, SKILL_CONTRACTS_ROOT: badRuntime };
        if (badRuntime === undefined) delete dependencyEnv.SKILL_CONTRACTS_ROOT;
        const rejected = Bun.spawnSync([process.execPath, "--install=fallback", resolve(unpacked, "scripts/campaign.ts"), "update", version, request], { cwd: root, env: dependencyEnv });
        expect(rejected.exitCode).toBe(1);
        expect(rejected.stdout.toString()).toBe("");
        expect(rejected.stderr.toString()).toContain("Shared skill-contracts runtime unavailable");
        expect(await readFile(path, "utf8")).toBe(updated);
      }
    }
  } finally { await rm(root, { recursive: true, force: true }); }
}, 60000);
