import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const router = fileURLToPath(new URL("./router.ts", import.meta.url));

async function route(request: string): Promise<{ code: number; value: Record<string, unknown> }> {
  const child = Bun.spawn([process.execPath, router, "route", request], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (!stdout.trim()) throw new Error(stderr || "Router returned no result");
  return { code, value: JSON.parse(stdout) as Record<string, unknown> };
}

test("retro routes an initiative and preserves extra instructions as data", async () => {
  const remainder = "my-initiative  focus on accessibility\nPreserve  this spacing; $(do-not-execute)";
  const result = await route(`retro ${remainder}`);
  expect(result.code).toBe(0);
  expect(result.value.subcommand).toBe("retro");
  expect(result.value.remainder).toBe(remainder);
  expect(result.value.playbook).toBe(fileURLToPath(new URL("../references/playbooks/retro.md", import.meta.url)));
});

test("existing fix route retains its ticket selector", async () => {
  const result = await route("fix my-ticket");
  expect(result.code).toBe(0);
  expect(result.value.subcommand).toBe("fix");
  expect(result.value.remainder).toBe("my-ticket");
});

test("unknown workflow commands remain rejected", async () => {
  const result = await route("not-a-workflow initiative");
  expect(result.code).toBe(1);
  expect(result.value).toEqual({ match: false, request: "not-a-workflow initiative" });
});
