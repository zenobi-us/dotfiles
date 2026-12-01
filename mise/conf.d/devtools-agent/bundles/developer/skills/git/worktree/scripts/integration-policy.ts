import { access, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { homedir } from "node:os";
import { canonicalizeGitRemote, type Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";

export interface IntegrationPolicy { method?: "merge" | "squash"; via: "direct" | "pull-request" }

/** Resolve from the invoking repository through the installed routing CLI, never its source checkout. */
export async function integrationPolicy(repository: string, exec: Exec): Promise<IntegrationPolicy> {
  const origin = await exec("git", ["-C", repository, "remote", "get-url", "origin"]);
  let routable = origin.code === 0;
  if (routable) { try { canonicalizeGitRemote(origin.stdout.trim()); } catch { routable = false; } }
  // Standalone disposable repositories have no origin-keyed alignment. Do not hide an authored tracker.
  if (!routable) {
    const checkout = await exec("git", ["-C", repository, "rev-parse", "--show-toplevel"]);
    if (checkout.code !== 0) {
      const bare = await exec("git", ["-C", repository, "rev-parse", "--is-bare-repository"]);
      if (bare.code === 0 && bare.stdout.trim() === "true") return { via: "direct" };
      throw new Error("Cannot resolve integration policy outside a Git repository.");
    }
    try { await access(join(checkout.stdout.trim(), "docs/agents/issue-tracker.md")); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { via: "direct" };
      throw error;
    }
    throw new Error("Tracker policy exists but alignment cannot resolve without a supported origin. Configure the repository origin before integration.");
  }
  const cli = process.env.SHARED_CONTEXT_SKILL_ROOT
    ? join(process.env.SHARED_CONTEXT_SKILL_ROOT, "scripts/shared-context/cli.ts")
    : fileURLToPath(new URL("../../../../../agent-core/skills/shared-context/scripts/shared-context/cli.ts", import.meta.url));
  const result = await exec(cli, ["resolve", "alignment", "--json"], repository);
  if (result.code !== 0) throw new Error(`Cannot resolve integration policy alignment: ${result.stdout}`);
  const alignment = JSON.parse(result.stdout);
  if (typeof alignment.path !== "string") throw new Error("Alignment resolution did not return a file-backed path.");
  const definition = join(alignment.path, "docs/agents/issue-tracker.md");
  try { await access(definition); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { via: "direct" };
    throw error;
  }
  const cache = join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "worktree-integration");
  await mkdir(cache, { recursive: true, mode: 0o700 });
  const parsed = await exec("mise", ["exec", "--", "mq", "--allow-http-import", "--lockfile", join(cache, "mq.lock"), "-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)', definition], repository);
  if (parsed.code !== 0) throw new Error(`Cannot read tracker integration policy with mq: ${parsed.stdout}`);
  const fields = JSON.parse(parsed.stdout).frontmatter;
  const method = fields?.["integration-method"];
  const via = fields?.["integration-via"] === undefined ? "direct" : fields["integration-via"];
  if (method !== undefined && method !== "merge" && method !== "squash") throw new Error("Tracker integration-method must be merge or squash.");
  if (via !== "direct" && via !== "pull-request") throw new Error("Tracker integration-via must be direct or pull-request.");
  return { method, via };
}

export async function enforceIntegrationPolicy(repository: string, method: "merge" | "squash", via: "direct" | "pull-request", exec: Exec): Promise<void> {
  const policy = await integrationPolicy(repository, exec);
  if (policy.method && policy.method !== method) throw new Error(`Integration method conflicts with tracker policy: use ${policy.method}.`);
  if (policy.via !== via) throw new Error(`Integration route conflicts with tracker policy: use ${policy.via}; no direct fallback is allowed.`);
}
