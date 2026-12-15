import { expect, test } from "bun:test";
import { join } from "node:path";

test("five phase entrypoints enforce policy, authorization, typed handoff and closure", async () => {
  const child = Bun.spawn([process.execPath, "--install=fallback", join(import.meta.dir, "phase-dispatch.fixture.ts")], { stdout: "pipe", stderr: "pipe", env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined, MUXER_SUBAGENT_ROLE: undefined, MUXER_SUBAGENT_RUN_ID: undefined, MUXER_SUBAGENT_PARENT_RUN_ID: undefined } });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  expect(code, stdout + stderr).toBe(0);
  expect(stdout).toContain("Five distinct runs and sessions");
}, 20_000);
