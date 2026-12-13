import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { deliverResult, parseDeliveryContext, readDeliveredResult } from "../../result-delivery/scripts/delivery.ts";
import { createRun, readRun, writeRunSignal } from "./signals.ts";
import supervisedCompletion from "./omp-completion";

const roots: string[] = [];
const keys = ["XDG_STATE_HOME", "MUXER_SUBAGENT_ROLE", "MUXER_SUBAGENT_RUN_ID", "RESULT_DELIVERY_CONTEXT"];
let saved: Record<string, string | undefined> | undefined;
afterEach(async () => {
  if (saved) for (const key of keys) {
    if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
  }
  saved = undefined;
  await Promise.all(roots.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

async function fixture() {
  saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const root = await mkdtemp(join(tmpdir(), "omp-completion-")); roots.push(root);
  process.env.XDG_STATE_HOME = join(root, "state");
  process.env.MUXER_SUBAGENT_ROLE = "child";
  const run = await createRun("tern", "omp", { cwd: root });
  process.env.MUXER_SUBAGENT_RUN_ID = run.runId;
  await writeRunSignal(run.runId, "running", "process");
  const target = join(root, "delivery", "result.json"); await mkdir(join(root, "delivery"));
  const context = parseDeliveryContext({ schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId: run.runId, operationId: "completion-test", target: { path: target, ref: pathToFileURL(target).href, schema: "completion-test/v1" } });
  const contextPath = join(root, "context.json"); await writeFile(contextPath, JSON.stringify(context));
  process.env.RESULT_DELIVERY_CONTEXT = contextPath;
  let end: (() => Promise<void>) | undefined;
  supervisedCompletion({ on(event, handler) { expect(event).toBe("agent_end"); end = handler; } });
  if (!end) throw new Error("Missing real lifecycle handler");
  return { run, context, target, end };
}

test("an interactive turn without a typed result remains running", async () => {
  const f = await fixture(); await f.end();
  expect((await readRun(f.run.runId)).signal).toMatchObject({ state: "running", source: "process" });
});

test("the actual turn-end boundary completes lifecycle without promoting a failed domain result", async () => {
  const f = await fixture();
  await deliverResult({ schemaVersion: "completion-test/v1", status: "failed" }, f.context);
  expect((await readRun(f.run.runId)).signal.state).toBe("running");
  await f.end();
  const signal = (await readRun(f.run.runId)).signal;
  expect(signal).toMatchObject({ state: "completed", source: "agent" });
  expect(signal.exitCode).toBeUndefined();
  expect((await readDeliveredResult(f.context)).result.status).toBe("failed");
  await f.end();
  expect((await readRun(f.run.runId)).signal.sequence).toBe(signal.sequence);
});

test("an invalid result or mismatched run cannot establish agent completion", async () => {
  const f = await fixture();
  await deliverResult({ schemaVersion: "completion-test/v1", status: "completed" }, f.context);
  const envelope = JSON.parse(await readFile(f.target, "utf8")); envelope.sha256 = "0".repeat(64);
  await writeFile(f.target, JSON.stringify(envelope));
  await expect(f.end()).rejects.toThrow();
  expect((await readRun(f.run.runId)).signal.state).toBe("running");
  process.env.MUXER_SUBAGENT_RUN_ID = crypto.randomUUID();
  await expect(f.end()).rejects.toThrow("assigned run");
  expect((await readRun(f.run.runId)).signal.state).toBe("running");
});
