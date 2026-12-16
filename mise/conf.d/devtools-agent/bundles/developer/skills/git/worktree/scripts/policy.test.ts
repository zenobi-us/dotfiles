import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { appendPolicyInstructions, inspectPolicy, modelVerification, parsePolicy, POLICY_PHASES, resolvePhasePolicy } from "./policy";
import { effectiveVerification } from "./phase-dispatch";

const version = 'schemaVersion = "worktree-config/v1"\n';
const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const exec: Exec = async (command, args, cwd) => {
  const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout: code === 0 ? stdout : stdout + stderr, code };
};
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "worktree-policy-"));
  roots.push(root);
  for (const args of [["init", "-q", root], ["-C", root, "remote", "add", "origin", "https://github.com/example/policy.git"]]) {
    const result = await exec("git", args);
    if (result.code) throw new Error(result.stdout);
  }
  await mkdir(join(root, "docs/agents"), { recursive: true });
  return root;
}

test.each(POLICY_PHASES)("%s uses phase, default, then caller and explicit inherit bypasses defaults", phase => {
  const caller = { model: "active", provider: "caller-provider" };
  const config = parsePolicy(version + `[defaults]\nmodel = { model = "@smol" }\n[phases.${phase}]\nmodel = "inherit"\n`);
  expect(resolvePhasePolicy(config, phase, "omp", caller)).toMatchObject({ provenance: "phase", requested: "inherit", selection: caller, runtime_identity_required: false });
  expect(resolvePhasePolicy(config, phase, "omp").runtime_identity_required).toBe(true);
  delete config.phases![phase];
  expect(resolvePhasePolicy(config, phase, "omp", caller)).toMatchObject({ provenance: "defaults", selection: { model: "@smol" } });
  delete config.defaults;
  expect(resolvePhasePolicy(config, phase, "omp", caller)).toMatchObject({ provenance: "caller", selection: caller });
  expect(resolvePhasePolicy(parsePolicy(version + `[defaults]\nmodel = { model = "default" }\n[phases.${phase}]\nmodel = { model = "phase" }`), phase, "omp").selection).toEqual({ model: "phase" });
});

test("aliases select each agent's native target exactly once without interpreting selectors", () => {
  const config = parsePolicy(version + '[defaults]\nmodel = "small"\n[aliases.small]\nomp = { model = "@smol", provider = "native/provider" }\nclaude = { model = "haiku" }');
  expect(resolvePhasePolicy(config, "start", "omp").selection).toEqual({ model: "@smol", provider: "native/provider" });
  expect(resolvePhasePolicy(config, "start", "claude").selection).toEqual({ model: "haiku" });
  expect(() => resolvePhasePolicy(config, "start", "codex")).toThrow("no mapping");
  expect(resolvePhasePolicy(parsePolicy(version + '[defaults]\nmodel = { model = "  native selector  " }'), "fix", "omp").selection?.model).toBe("  native selector  ");
});

test("multiline instructions append defaults and phase after standard handoff; empty phase adds nothing", () => {
  const config = parsePolicy(version + '[defaults]\ninstructions = """first\nsecond"""\n[phases.review]\ninstructions = "third"\n[phases.fix]\ninstructions = ""');
  expect(appendPolicyInstructions("authorization", resolvePhasePolicy(config, "review", "omp").instructions)).toBe("authorization\n\nfirst\nsecond\n\nthird");
  expect(resolvePhasePolicy(config, "fix", "omp").instructions).toBe("first\nsecond");
  expect(resolvePhasePolicy(config, "finish", "omp").instructions).toBe("first\nsecond");
  expect(appendPolicyInstructions("authorization", "")).toBe("authorization");
});

test.each([
  '', 'schemaVersion = "worktree-config/v99"', 'schema = "worktree-config/v1"',
  version + 'unknown = 1', version + '[phases.implementation]', version + '[phases.START]',
  version + 'defaults = "bad"', version + 'phases = []', version + 'aliases = []',
  version + '[defaults]\ninstructions = 1', version + '[defaults]\nmodel = false',
  version + '[defaults]\nmodel = ""', version + '[defaults]\nmodel = "missing"',
  version + '[defaults]\nmodel = { model = "" }', version + '[defaults]\nmodel = { model = "   " }',
  version + '[defaults]\nmodel = { provider = "provider" }',
  version + '[defaults]\nmodel = { model = "native", provider = 4 }',
  version + '[defaults]\nmodel = { model = "native", provider = "" }',
  version + '[defaults]\nmodel = { model = "native", extra = true }',
  version + '[defaults]\nextra = true', version + '[phases.review]\nextra = 1',
  version + '[aliases.inherit]\nomp = { model = "native" }',
  version + '[aliases.small]\nomp = "other"', version + '[aliases.small]',
  version + '[aliases.small]\nomp = { alias = "other" }',
  version + '[defaults\nmodel =', version + '[aliases.small]\nomp = { model = ["bad"] }',
])("rejects invalid policy %#", text => { expect(() => parsePolicy(text)).toThrow(); });

test("inspection reads designated checkout, binds bytes and leaves missing policy absent", async () => {
  const repository = await fixture();
  const initial = await inspectPolicy(repository, "omp", exec);
  expect(initial.config).toMatchObject({ ref: "docs/agents/worktree.toml", present: false, sha256: null });
  expect(initial.phases.every(phase => phase.runtime_identity_required && phase.instructions === "")).toBe(true);
  expect(await readdir(join(repository, "docs/agents"))).toEqual([]);
  const bytes = version + '[defaults]\nmodel = { model = "@smol" }';
  await writeFile(join(repository, "docs/agents/worktree.toml"), bytes);
  const report = await inspectPolicy(repository, "omp", exec);
  expect(report.config.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
  expect(report.phases.every(phase => phase.selection?.model === "@smol")).toBe(true);
  expect(await readdir(repository)).toEqual(expect.arrayContaining([".git", "docs"]));
  expect((await readdir(repository)).sort()).toEqual([".git", "docs"]);
});

test("inspection fails on unreadable file and symlink escape instead of inheriting", async () => {
  const repository = await fixture();
  const path = join(repository, "docs/agents/worktree.toml");
  await mkdir(path);
  await expect(inspectPolicy(repository, "omp", exec)).rejects.toThrow();
  await rm(path, { recursive: true });
  await symlink(join(tmpdir(), "outside-policy.toml"), path);
  await expect(inspectPolicy(repository, "omp", exec)).rejects.toThrow();
});

test("real CLI reads designated policy from a divergent caller without launch effects", async () => {
  const repository = await fixture();
  const caller = await fixture();
  await writeFile(join(repository, "docs/agents/worktree.toml"), version + '[defaults]\nmodel = { model = "haiku" }');
  await writeFile(join(caller, "docs/agents/worktree.toml"), "not TOML");
  const script = resolve(import.meta.dir, "inspect-policy.ts");
  const result = await exec(process.execPath, [script, "--repository", repository, "--agent", "claude"], caller);
  expect(result.code).toBe(0);
  const report = JSON.parse(result.stdout);
  expect(report.phases.map((phase: { selection: unknown }) => phase.selection)).toEqual(POLICY_PHASES.map(() => ({ model: "haiku" })));
  expect((await readdir(repository)).sort()).toEqual([".git", "docs"]);
  expect((await readdir(caller)).sort()).toEqual([".git", "docs"]);
  for (const args of [[], ["--repository", repository, "--agent", "omp", "--caller-provider", "orphan"], ["--repository", repository, "--agent", "omp", "--unknown", "value"]]) {
    expect((await exec(process.execPath, [script, ...args], caller)).code).toBe(1);
  }
});

test("verification opts agents in to lifecycle evidence; absent agents stay live", () => {
  const config = parsePolicy(version + '[verification]\nclaude = "lifecycle"\nomp = "live"\n');
  expect(modelVerification(config, "claude")).toBe("lifecycle");
  expect(modelVerification(config, "omp")).toBe("live");
  expect(modelVerification(config, "pi")).toBe("live");
  expect(modelVerification(parsePolicy(version), "claude")).toBe("live");
  expect(() => parsePolicy(version + '[verification]\nclaude = "trust"\n')).toThrow("live or lifecycle");
  expect(() => parsePolicy(version + 'verification = "lifecycle"\n')).toThrow("table");
  // Lifecycle never weakens an agent that has a live probe.
  expect(effectiveVerification({ verification: { claude: "lifecycle", omp: "lifecycle" } }, "claude", "2.1.346")).toBe("lifecycle");
  expect(effectiveVerification({ verification: { claude: "lifecycle", omp: "lifecycle" } }, "omp", "19.4.9")).toBe("live");
  expect(effectiveVerification({ verification: {} }, "claude", "2.1.346")).toBe("live");
});
