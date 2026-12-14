import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRun } from "./signals.ts";
import { LiveRuntime } from "./runtime/live.ts";
import { identity, ModelSession } from "./runtime/model-state.ts";
import { readCheck, readSelection, releaseWorker, saveCheck, saveSelection, selectionPath, WorkerGate, type ModelCheck, type SelectionRecord } from "./runtime/selection.ts";

const originalWrite = fs.writeFile;
const savedState = process.env.XDG_STATE_HOME;
const savedRuntime = process.env.XDG_RUNTIME_DIR;
let root: string, record: SelectionRecord, worker: LiveRuntime;
let writing: { mockRestore(): void } | undefined;
beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), "selection-publication-"));
  process.env.XDG_STATE_HOME = root;
  process.env.XDG_RUNTIME_DIR = root;
  const run = await createRun("tern", "omp");
  const caller = identity("omp", "19.4.9", "caller");
  const observed = { provider: "openai", model: "gpt-4.1" };
  const callerState = new ModelSession(caller, "fixture").observe(observed);
  worker = new LiveRuntime("omp", "19.4.9");
  await worker.refresh({ session: () => "worker", model: () => observed, resolve: () => observed });
  record = { schemaVersion: "muxer-selection/v1", runId: run.runId, agent: "omp", callerState,
    selection: { requested: "inherit", source: "caller", caller, native: { provider: "openai", model: "gpt-4.1" }, expected: observed, workerVersion: "19.4.9" } };
});
afterEach(async () => {
  writing?.mockRestore(); writing = undefined;
  await worker.close();
  if (savedState === undefined) delete process.env.XDG_STATE_HOME; else process.env.XDG_STATE_HOME = savedState;
  if (savedRuntime === undefined) delete process.env.XDG_RUNTIME_DIR; else process.env.XDG_RUNTIME_DIR = savedRuntime;
  await fs.rm(root, { recursive: true, force: true });
});
function check(stage: ModelCheck["stage"]): ModelCheck {
  return { schemaVersion: "muxer-model-check/v1", runId: record.runId, stage, status: "accepted", state: worker.probe({ owner: worker.owner() }).state };
}
async function noTemporaryFiles(): Promise<void> {
  expect((await fs.readdir(dirname(selectionPath(record.runId)))).filter(name => name.endsWith(".tmp"))).toEqual([]);
}

for (const stage of ["startup", "released"] as const) {
  test(`${stage} handshake waits for complete exclusive publication`, async () => {
    await saveSelection(record);
    const entered = Promise.withResolvers<void>(), resume = Promise.withResolvers<void>();
    const target = selectionPath(record.runId, stage);
    writing = spyOn(fs, "writeFile").mockImplementation(async (path, data, options) => {
      if (String(path).startsWith(target + ".")) {
        await originalWrite(path, "{", options);
        entered.resolve();
        await resume.promise;
        await originalWrite(path, data, { flag: "w" });
      } else await originalWrite(path, data, options);
    });
    const handshake = releaseWorker(record, 2000);
    // Observe rejection immediately if the watcher encounters partial JSON.
    const outcome = handshake.then(value => ({ value }), error => ({ error }));
    const startup = saveCheck(check("startup"));
    await entered.promise;
    try {
      for (let i = 0; i < 20; i++) expect(await readCheck(record.runId, stage)).toBeUndefined();
    } finally { resume.resolve(); }
    await startup;
    const result = await outcome;
    expect("error" in result).toBe(false);
    expect((await readCheck(record.runId, stage))?.status).toBe("accepted");
    writing.mockRestore(); writing = undefined;
    const original = await fs.readFile(target, "utf8");
    const attempts = await Promise.allSettled([saveCheck(check(stage)), saveCheck(check(stage))]);
    expect(attempts.every(item => item.status === "rejected" && item.reason.code === "EEXIST")).toBe(true);
    expect(await fs.readFile(target, "utf8")).toBe(original);
    await noTemporaryFiles();
  });

  test(`${stage} concurrent first publication has one winner and preserves its bytes`, async () => {
    const first = { ...check(stage), status: "recovery_required" as const, reason: "first producer" };
    const second = { ...first, reason: "second producer" };
    const results = await Promise.allSettled([saveCheck(first), saveCheck(second)]);
    expect(results.filter(item => item.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(item => item.status === "rejected" && item.reason.code === "EEXIST")).toHaveLength(1);
    const winner = results[0].status === "fulfilled" ? first : second;
    expect(await fs.readFile(selectionPath(record.runId, stage), "utf8")).toBe(JSON.stringify(winner) + "\n");
    expect(await readCheck(record.runId, stage)).toEqual(winner);
    await noTemporaryFiles();
  });

  test(`${stage} interrupted writes leave no final or temporary record; retained corruption is rejected`, async () => {
    await saveSelection(record);
    writing = spyOn(fs, "writeFile").mockImplementation(async (path, _data, options) => {
      await originalWrite(path, "{", options);
      throw new Error("interrupted publication");
    });
    await expect(saveCheck(check(stage))).rejects.toThrow("interrupted publication");
    writing.mockRestore(); writing = undefined;
    expect(await readCheck(record.runId, stage)).toBeUndefined();
    await noTemporaryFiles();
    const target = selectionPath(record.runId, stage);
    await originalWrite(target, "{");
    await expect(readCheck(record.runId, stage)).rejects.toBeInstanceOf(SyntaxError);
    await expect(saveCheck(check(stage))).rejects.toMatchObject({ code: "EEXIST" });
    expect(await fs.readFile(target, "utf8")).toBe("{");
    const consumer = stage === "startup" ? releaseWorker(record, 50) : new WorkerGate(record.runId, worker).start();
    await expect(consumer).rejects.toBeInstanceOf(SyntaxError);
    await noTemporaryFiles();
  });
}

test("selection readers see absent or complete bytes and duplicate producers cannot replace them", async () => {
  const entered = Promise.withResolvers<void>(), resume = Promise.withResolvers<void>();
  writing = spyOn(fs, "writeFile").mockImplementation(async (path, data, options) => {
    await originalWrite(path, "{", options);
    entered.resolve();
    await resume.promise;
    await originalWrite(path, data, { flag: "w" });
  });
  const publication = saveSelection(record);
  await entered.promise;
  try { expect(await readSelection(record.runId)).toBeUndefined(); }
  finally { resume.resolve(); }
  await publication;
  writing.mockRestore(); writing = undefined;
  expect(await readSelection(record.runId)).toEqual(record);
  const original = await fs.readFile(selectionPath(record.runId), "utf8");
  await expect(saveSelection(record)).rejects.toMatchObject({ code: "EEXIST" });
  expect(await fs.readFile(selectionPath(record.runId), "utf8")).toBe(original);
  await noTemporaryFiles();
});
