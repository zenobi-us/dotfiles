import { afterAll } from "bun:test";
// Test-process-only byte evidence. The product writers and pure owner hooks stay unchanged.
import { promises as fs, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
const evidence = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/idea-capture-and-conversion-07-corrections/artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d";
const mkdtemp = fs.mkdtemp.bind(fs), readFile = fs.readFile.bind(fs), rm = fs.rm.bind(fs);
const fixtures: string[] = [];
const observations: { fixture: number; stage: string; path: string; sha256: string; bytes: number; snapshot: string }[] = [];
const snapshots = new Set<string>();
function retain(filename: string, content: Uint8Array, stage: string) {
  const index = fixtures.findIndex(root => filename.startsWith(`${root}/`));
  if (index < 0 || !filename.endsWith(".md")) return;
  const bytes = Buffer.from(content);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const snapshot = `contention-snapshot-${hash}.bin`;
  if (!snapshots.has(hash)) { if (!existsSync(path.join(evidence, snapshot))) writeFileSync(path.join(evidence, snapshot), bytes, { flag: "wx" }); snapshots.add(hash); }
  observations.push({ fixture: index + 1, stage, path: path.relative(fixtures[index]!, filename), sha256: hash, bytes: bytes.length, snapshot });
}
fs.mkdtemp = async (...args) => {
  const root = await mkdtemp(...args);
  if (String(args[0]).includes("artifact-contention-")) fixtures.push(String(root));
  return root;
};
fs.readFile = async (...args) => {
  const content = await readFile(...args);
  retain(String(args[0]), typeof content === "string" ? Buffer.from(content) : content, "observed-before-release-or-after-stale-rejection");
  return content;
};
async function finalBytes(directory: string) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.isSymbolicLink()) continue;
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) await finalBytes(filename);
    else if (entry.isFile() && filename.endsWith(".md")) retain(filename, await readFile(filename), "final-before-fixture-cleanup");
  }
}
fs.rm = async (...args) => {
  const filename = String(args[0]);
  if (fixtures.includes(filename)) await finalBytes(filename);
  return rm(...args);
};
afterAll(() => writeFileSync(path.join(evidence, "contention-byte-observations.json"), JSON.stringify({
  method: "Existing deterministic tests pause real writers after actual artifact lock acquisition. This isolated preload retains observed bytes before release and final bytes before fixture removal.",
  order: ["correction canonical upgrade-first", "correction canonical owner-first", "correction ancestor-alias upgrade-first", "correction ancestor-alias owner-first", "attachment canonical upgrade-first", "attachment canonical owner-first", "attachment ancestor-alias upgrade-first", "attachment ancestor-alias owner-first"],
  fixtures, observations,
}, null, 2) + "\n", { flag: "wx" }));
