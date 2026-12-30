import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { acknowledgeResult, assertProseResult, createProseResult, deliverResult, readDeliveredResult, type DeliveryContext } from "./delivery.ts";

let root: string;
let context: DeliveryContext;
const prose = "# Standards\n\nNo blocker — reviewed exact source.\n\n## Spec\nThe recorded user meaning stays unchanged.\n";

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "prose-delivery-"));
  const path = join(root, "result.json");
  context = { schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId: "prose-run", operationId: "prose-operation", target: { path, ref: pathToFileURL(path).href, schema: "result-prose/v1" } };
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test("opaque prose round-trips in unchanged v2 transport and survives acknowledgement and recovery", async () => {
  const payload = createProseResult(prose);
  const reference = JSON.parse(await deliverResult(payload, context));
  const before = await readFile(context.target!.path, "utf8");
  const envelope = JSON.parse(before);
  expect(envelope.schemaVersion).toBe("result-delivery/v2");
  expect(envelope.resultSchema).toBe("result-prose/v1");
  const delivered = await readDeliveredResult(context);
  assertProseResult(delivered.result);
  expect(delivered.result.text).toBe(prose);
  expect(delivered.reference).toEqual(reference);
  await expect(acknowledgeResult(context, "0".repeat(64))).rejects.toThrow("hash");
  await acknowledgeResult(context, reference.sha256);
  const acknowledgement = await readFile(`${context.target!.path}.ack.json`, "utf8");
  await acknowledgeResult(context, reference.sha256);
  expect(await deliverResult(payload, context)).toBe(JSON.stringify(reference));
  expect(await readFile(context.target!.path, "utf8")).toBe(before);
  expect(await readFile(`${context.target!.path}.ack.json`, "utf8")).toBe(acknowledgement);
  await expect(deliverResult(createProseResult(`${prose}Changed.`), context)).rejects.toThrow("conflict");
  await expect(readDeliveredResult({ ...context, operationId: "different-operation" })).rejects.toThrow("identity");
  expect(await readFile(context.target!.path, "utf8")).toBe(before);
});

test.each([
  ["missing text", { schemaVersion: "result-prose/v1" }],
  ["blank text", { schemaVersion: "result-prose/v1", text: " \n\t" }],
  ["non-string text", { schemaVersion: "result-prose/v1", text: 3 }],
  ["legacy identity field", { schema: "result-prose/v1", text: prose }],
  ["dual identity fields", { schemaVersion: "result-prose/v1", schema: "result-prose/v1", text: prose }],
  ["invented body fields", { schemaVersion: "result-prose/v1", text: prose, verdict: "SUCCESS" }],
  ["unknown carrier version", { schemaVersion: "result-prose/v2", text: prose }],
] satisfies Array<[string, Record<string, unknown>]>)('rejects %s before publication or presentation', async (_name, payload) => {
  await expect(deliverResult(payload, context)).rejects.toThrow();
  for (const mode of ["human", "json"] as const) {
    await expect(deliverResult(payload, { schemaVersion: "result-delivery/v2", kind: "context", audience: mode === "human" ? "human" : "machine", mode })).rejects.toThrow("result-prose/v1");
  }
  expect(await readdir(root)).toEqual([]);
});

test("matching an unknown requested carrier version does not grant support", async () => {
  const unknown = { schemaVersion: "result-prose/v99", text: prose };
  await expect(deliverResult(unknown, { ...context, target: { ...context.target!, schema: unknown.schemaVersion } })).rejects.toThrow("result-prose/v1");
  expect(await readdir(root)).toEqual([]);
});

test("invalid carrier content cannot be read or acknowledged even with a matching content hash", async () => {
  await deliverResult(createProseResult(prose), context);
  const envelope = JSON.parse(await readFile(context.target!.path, "utf8"));
  envelope.result.text = 17;
  envelope.sha256 = createHash("sha256").update(JSON.stringify(envelope.result)).digest("hex");
  const changed = `${JSON.stringify(envelope)}\n`;
  await writeFile(context.target!.path, changed);
  await expect(readDeliveredResult(context)).rejects.toThrow("result-prose/v1");
  await expect(acknowledgeResult(context, envelope.sha256)).rejects.toThrow("result-prose/v1");
  expect(await readFile(context.target!.path, "utf8")).toBe(changed);
  expect(await readdir(root)).toEqual(["result.json"]);
});

test("human prose preserves line breaks safely while machine content remains exact", async () => {
  const text = "# Spec\n\nKeep this line.\u001b[31m\rHidden\n";
  const payload = createProseResult(text);
  const human: DeliveryContext = { schemaVersion: "result-delivery/v2", kind: "context", audience: "human", mode: "human" };
  expect(await deliverResult(payload, human)).toBe("# Spec\n\nKeep this line.\\u001b[31m\\u000dHidden\n");
  expect(JSON.parse(await deliverResult(payload, { ...human, audience: "machine", mode: "json" }))).toEqual(payload);
  expect(await readdir(root)).toEqual([]);
});
