#!/usr/bin/env -S mise x -- bun --install=fallback
// Immutable continuity records retain verdicts and evidence; external owners retain story writes.
import Ajv from "ajv@8.17.1";
import { parseDocument } from "yaml@2.8.1";
import { readFile, writeFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContracts } from "../../../../../agent-core/skills/skill-contracts/scripts/contracts.ts";

const skill = fileURLToPath(new URL("..", import.meta.url));
const hash = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
async function record(path: string) {
  const bytes = await readFile(path);
  const raw = bytes.toString("utf8");
  if (!Buffer.from(raw).equals(bytes)) throw new Error("Record must be lossless UTF-8.");
  // YAML's JSON parser rejects duplicate keys. Keep raw bytes for unknown numeric metadata.
  const doc = parseDocument(raw, { schema: "json", uniqueKeys: true });
  if (doc.errors.length) throw new Error("Invalid JSON or duplicate keys.");
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Record must be an object.");
  for (const key of ["schema", "schema_version", "contract", "contractVersion"]) {
    if (Object.hasOwn(value, key)) throw new Error("Unsupported reserved identity field.");
  }
  const declarations = await loadContracts(skill);
  if (!declarations.manifest.accepts.includes(value.schemaVersion)) throw new Error("Unsupported explicit identity; prose is not a legacy detector.");
  const definition = declarations.definitions[value.schemaVersion];
  const validate = new Ajv({ strict: false }).compile(JSON.parse(definition.content));
  if (!validate(value)) throw new Error(JSON.stringify(validate.errors));
  if (value.schemaVersion === "continuity-review/v1") {
    const severe = value.findings.some((f: any) => ["critical", "high"].includes(f.severity) && ["open", "blocked"].includes(f.status));
    if (severe && !["FAIL", "BLOCKED"].includes(value.verdict)) throw new Error("Open major conflicts cannot pass.");
    if (value.verdict === "PASS" && (value.openDecisions.length || value.findings.some((f: any) => ["open", "blocked"].includes(f.status)))) throw new Error("PASS cannot retain open decisions or findings.");
  }
  return { raw, value, bytes };
}
async function evidence(ref: {path: string; sha256: string}): Promise<string> {
  const path = await realpath(resolve(ref.path));
  if (hash(await readFile(path)) !== ref.sha256) throw new Error("Evidence checksum mismatch: " + ref.path);
  return path;
}
async function main(): Promise<void> {
  const [command, input, output, ...flags] = process.argv.slice(2);
  if (!input) throw new Error("Usage: router.ts read <record> | record <draft> <new-path> | record-change <draft> <new-path> --authority <owner> --decision <approval-ref>. Evidence paths resolve from cwd. Conversion is unsupported.");
  const draft = await record(input);
  if (command === "read" && !output && !flags.length) {
    process.stdout.write(draft.raw);
    return;
  }
  if (!output) throw new Error("A new output path is required.");
  const value = draft.value;
  if (command === "record" && !flags.length && value.schemaVersion !== "continuity-approved-change/v1") {
    // Unknown metadata cannot choose the evidence required by the validated family.
    const refs = value.schemaVersion === "continuity-review/v1" ? value.sources : value.evidence;
    for (const ref of refs) await evidence(ref);
  } else if (command === "record-change" && value.schemaVersion === "continuity-approved-change/v1") {
    // Explicit caller authority is separate from untrusted proposal metadata. This records, never grants, permission.
    if (flags.length !== 4 || flags[0] !== "--authority" || flags[1] !== value.authority || flags[2] !== "--decision" || flags[3] !== value.decision) throw new Error("Recording requires separate matching caller authority and decision.");
    const reviewPath = await evidence(value.review);
    const prior = (await record(reviewPath)).value;
    if (prior.schemaVersion !== "continuity-review/v1") throw new Error("Change must reference a continuity review.");
    const finding = prior.findings[value.finding];
    if (!finding || finding.decisionOwner !== value.authority || !["open", "blocked"].includes(finding.status)) throw new Error("Approval must match the unresolved finding's decision owner.");
    for (const change of value.changes) {
      const before = await evidence(change.before);
      const after = await evidence(change.after);
      if (before === after || change.before.sha256 === change.after.sha256) throw new Error("Retain a distinct pre-change snapshot and changed source.");
    }
  } else throw new Error("Unsupported operation or contract. Immutable records have no conversion path.");
  // Exclusive creation preserves old verdicts, unknown metadata and authored text byte for byte.
  await writeFile(output, draft.bytes, { flag: "wx" });
  console.log(JSON.stringify({ created: output, contract: value.schemaVersion }));
}
if (import.meta.main) main().catch(error => { console.error(error.message); process.exitCode = 1; });
