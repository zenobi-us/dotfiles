// Exercise persisted consumer-visible invariants through the installed owner command.
import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("router.ts", import.meta.url));
const examples = fileURLToPath(new URL("../examples/", import.meta.url));
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
test("suggestions preserve sources; approved change retains prior verdict and exact authored bytes", () => {
 const cwd = mkdtempSync(join(tmpdir(), "continuity-"));
 const run = (...args: string[]) => Bun.spawnSync([process.execPath, "--install=fallback", cli, ...args], { cwd });
 const save = (name: string, value: unknown) => writeFileSync(join(cwd,name), JSON.stringify(value));
 try {
  for (const name of ["story.md", "review.json", "promise.json"]) copyFileSync(join(examples,name),join(cwd,name));
  const original = readFileSync(join(cwd,"story.md"));
  expect(run("record", "review.json", "review-record.json").exitCode).toBe(0);
  expect(run("record", "promise.json", "promise-record.json").exitCode).toBe(0);
  expect(readFileSync(join(cwd,"story.md"))).toEqual(original);
  const reviewBytes = readFileSync(join(cwd,"review-record.json"));
  copyFileSync(join(cwd,"story.md"),join(cwd,"before.md"));
  // The fixture's story owner explicitly approves this exact manual prose correction.
  writeFileSync(join(cwd,"story.md"),original.toString().replace("Ava speaks", "A recording of Ava speaks"));
  const change = {schemaVersion:"continuity-approved-change/v1",review:{path:"review-record.json",sha256:sha(join(cwd,"review-record.json"))},finding:0,authority:"Story owner",decision:"Fixture owner approves recording explanation",chronology:"Death and appearance dates remain unchanged.",correction:"Identify the appearance as a recording.",changes:[{before:{path:"before.md",sha256:sha(join(cwd,"before.md"))},after:{path:"story.md",sha256:sha(join(cwd,"story.md"))}}]};
  save("change.json",change);
  expect(run("record", "change.json", "unauthorised.json").exitCode).toBe(1);
  expect(run("record-change", "change.json", "unauthorised.json").exitCode).toBe(1);
  expect(run("record-change", "change.json", "unauthorised.json", "--authority","Different owner","--decision",change.decision).exitCode).toBe(1);
  save("stale.json", {...change, changes:[{...change.changes[0],after:{path:"story.md",sha256:"0".repeat(64)}}]});
  expect(run("record-change", "stale.json", "stale-output.json", "--authority",change.authority,"--decision",change.decision).exitCode).toBe(1);
  expect(run("record-change", "change.json", "approved.json", "--authority",change.authority,"--decision",change.decision).exitCode).toBe(0);
  expect(JSON.parse(readFileSync(join(cwd,"approved.json"),"utf8")).changes).toEqual(change.changes);
  expect(readFileSync(join(cwd,"review-record.json"))).toEqual(reviewBytes);
  expect(JSON.parse(reviewBytes.toString()).verdict).toBe("FAIL");
  const authored = readFileSync(join(cwd,"story.md"));
  for (const command of ["upgrade","convert","record"]) expect(run(command,"review-record.json","review-record.json").exitCode).toBe(1);
  expect(readFileSync(join(cwd,"review-record.json"))).toEqual(reviewBytes);
  expect(readFileSync(join(cwd,"story.md"))).toEqual(authored);
 } finally {rmSync(cwd,{recursive:true,force:true});}
});
test("unsupported identities, reserved aliases, invalid verdicts and duplicate keys refuse writes", () => {
 const cwd = mkdtempSync(join(tmpdir(),"continuity-invalid-"));
 const run = (...args: string[]) => Bun.spawnSync([process.execPath,"--install=fallback",cli,...args],{cwd});
 try {
  const current = JSON.parse(readFileSync(join(examples,"review.json"),"utf8"));
  for (const bad of [{...current,schemaVersion:"continuity-review/v99"},{...current,contract:"continuity-review/v1"},{...current,schemaVersion:null},{...current,verdict:"PASS"},{...current,schemaVersion:undefined}]) {
   const raw=JSON.stringify(bad);writeFileSync(join(cwd,"bad.json"),raw);
   expect(run("read","bad.json").exitCode).toBe(1);
   expect(run("record","bad.json","out.json").exitCode).toBe(1);
   expect(readFileSync(join(cwd,"bad.json"),"utf8")).toBe(raw);
  }
  writeFileSync(join(cwd,"bad.json"),'{"schemaVersion":"continuity-review/v1","schemaVersion":"continuity-review/v99"}');
  expect(run("read","bad.json").exitCode).toBe(1);
  const raw=JSON.stringify(current).replace(/}$/,',"authoredNumber":9007199254740993,"negativeZero":-0}');
  writeFileSync(join(cwd,"exact.json"),raw);
  const read=run("read","exact.json");expect(read.exitCode).toBe(0);expect(read.stdout.toString()).toBe(raw);
 } finally {rmSync(cwd,{recursive:true,force:true});}
});
test("record family selects required evidence regardless of foreign metadata", () => {
 const cwd = mkdtempSync(join(tmpdir(), "continuity-evidence-"));
 const run = (...args: string[]) => Bun.spawnSync([process.execPath, "--install=fallback", cli, ...args], { cwd });
 try {
  for (const name of ["story.md", "review.json"]) copyFileSync(join(examples, name), join(cwd, name));
  const story = readFileSync(join(cwd, "story.md"));
  const prior = readFileSync(join(cwd, "review.json"));
  for (const [name, required, foreign] of [
   ["promise.json", "evidence", "sources"],
   ["review.json", "sources", "evidence"],
  ] as const) {
   const current = JSON.parse(readFileSync(join(examples, name), "utf8"));
   for (const metadata of [{}, { [foreign]: [] }, { [foreign]: [{ path: "missing.md", sha256: "0".repeat(64) }], note: "Authored metadata" }]) {
    const valid = JSON.stringify({ ...current, ...metadata }, null, 2) + "\n";
    writeFileSync(join(cwd, "draft.json"), valid);
    expect(run("record", "draft.json", "new.json").exitCode).toBe(0);
    expect(readFileSync(join(cwd, "new.json"), "utf8")).toBe(valid);
    rmSync(join(cwd, "new.json"));
    const stale = JSON.stringify({ ...current, ...metadata, [required]: [{ ...current[required][0], sha256: "0".repeat(64) }] });
    writeFileSync(join(cwd, "draft.json"), stale);
    const refused = run("record", "draft.json", "new.json");
    expect(refused.exitCode).toBe(1);
    expect(refused.stderr.toString()).toContain("Evidence checksum mismatch: story.md");
    expect(existsSync(join(cwd, "new.json"))).toBe(false);
    expect(readFileSync(join(cwd, "draft.json"), "utf8")).toBe(stale);
    expect(readFileSync(join(cwd, "story.md"))).toEqual(story);
    expect(readFileSync(join(cwd, "review.json"))).toEqual(prior);
   }
  }
 } finally { rmSync(cwd, { recursive: true, force: true }); }
});
