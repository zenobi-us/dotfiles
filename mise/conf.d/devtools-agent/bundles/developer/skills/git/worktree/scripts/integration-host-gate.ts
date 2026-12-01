// Prevents GitHub from accepting reviewed-head checks for an unvalidated test merge.
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";

export const integrationCheckContext = "worktree/integration";
type Readiness = { ready: boolean; reason?: string };
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

/** Missing or unreadable protection is a pending prerequisite; command failures throw. */
export async function requiredHostedMergeGate(repository: string, slug: string, baseBranch: string, reviewedHead: string, exec: Exec): Promise<Readiness> {
  validateSlug(slug);
  validateCommit(reviewedHead);
  validateBaseBranch(baseBranch);
  const endpoint = `repos/${slug}/branches/${encodeURIComponent(baseBranch)}/protection`;
  const protection = await exec("gh", ["api", "--hostname", "github.com", endpoint], repository);
  if (protection.code !== 0) {
    let status = /\(HTTP (403|404)\)/.exec(protection.stdout)?.[1];
    if (!status) {
      try {
        const body: unknown = JSON.parse(protection.stdout);
        if (record(body) && [403, 404, "403", "404"].includes(body.status as string | number)) status = String(body.status);
      } catch { /* gh may append stderr to its JSON body; preserve the operational failure below. */ }
    }
    if (!/rate limit|abuse|secondary limit/i.test(protection.stdout) && status) {
      return pending(status === "403"
        ? "Read access to base branch protection is required (GitHub HTTP 403)."
        : "Configured base branch protection readable by this caller is required (GitHub HTTP 404).");
    }
    throw new Error(`GitHub branch protection inspection failed (${protection.code}): ${protection.stdout}`);
  }
  let value: unknown;
  try { value = JSON.parse(protection.stdout); }
  catch { return pending("GitHub returned malformed branch protection; confirm strict required status checks and administrator enforcement."); }
  if (!record(value)) return pending("GitHub returned unknown branch protection; confirm strict required status checks and administrator enforcement.");
  const required = value.required_status_checks;
  if (!record(required)) return pending("Base branch protection must configure required status checks.");
  if (required.strict !== true) return pending("Base branch protection must enable strict required status checks (require branches to be up to date).");
  if (!record(value.enforce_admins) || value.enforce_admins.enabled !== true) return pending("Base branch protection must enforce required checks for administrators.");
  if (required.contexts !== undefined && (!Array.isArray(required.contexts) || required.contexts.some(context => typeof context !== "string"))) return pending("GitHub returned malformed required status check contexts.");
  if (required.checks !== undefined && (!Array.isArray(required.checks) || required.checks.some(check => !record(check) || typeof check.context !== "string" || !(check.app_id === null || Number.isSafeInteger(check.app_id))))) return pending("GitHub returned malformed required status checks.");
  const contexts = Array.isArray(required.contexts) ? required.contexts : [];
  const checks = Array.isArray(required.checks) ? required.checks : [];
  if (!contexts.includes(integrationCheckContext) && !checks.some(check => check.context === integrationCheckContext)) return pending(`Base branch protection must require ${integrationCheckContext}.`);

  // GitHub falls back to head checks when a new test merge has no status yet.
  const statuses = await readPages(repository, `repos/${slug}/commits/${reviewedHead}/statuses?per_page=100`, exec);
  for (const page of statuses) {
    if (!Array.isArray(page) || page.some(status => !record(status) || typeof status.context !== "string")) return pending("Cannot establish source-head status contexts: GitHub returned malformed status pages.");
    if (page.some(status => status.context === integrationCheckContext)) return pending(`Reviewed source HEAD has ${integrationCheckContext} status history. Use a newly reviewed source without this fallback context.`);
  }
  const checkPages = await readPages(repository, `repos/${slug}/commits/${reviewedHead}/check-runs?filter=all&per_page=100`, exec);
  for (const page of checkPages) {
    if (!record(page) || !Number.isSafeInteger(page.total_count) || (page.total_count as number) < 0 || !Array.isArray(page.check_runs) || page.check_runs.some(check => !record(check) || typeof check.name !== "string")) return pending("Cannot establish source-head check names: GitHub returned malformed check-run pages.");
    if (page.check_runs.some(check => check.name === integrationCheckContext)) return pending(`Reviewed source HEAD has a ${integrationCheckContext} check run. Use a newly reviewed source without this fallback context.`);
  }
  return { ready: true };
}

/** Call only for the verified GitHub test merge commit, never the reviewed source HEAD. */
export async function setHostedIntegrationStatus(repository: string, slug: string, commit: string, state: "pending" | "success" | "failure", exec: Exec): Promise<void> {
  validateSlug(slug);
  validateCommit(commit);
  if (!["pending", "success", "failure"].includes(state)) throw new Error("Integration status must be pending, success or failure.");
  const description = { pending: "Validating exact integration commit", success: "Exact integration commit passed validation", failure: "Exact integration commit failed validation" }[state];
  const result = await exec("gh", ["api", "--hostname", "github.com", "--method", "POST", `repos/${slug}/statuses/${commit}`, "-f", `state=${state}`, "-f", `context=${integrationCheckContext}`, "-f", `description=${description}`], repository);
  if (result.code !== 0) throw new Error(`GitHub integration status write failed (${result.code}): ${result.stdout}`);
}

function pending(reason: string): Readiness { return { ready: false, reason }; }
function record(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
function validateSlug(slug: string): void {
  if (typeof slug !== "string" || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}$/.test(slug) || slug.split("/")[0]!.includes("--") || [".", ".."].includes(slug.split("/")[1]!)) throw new Error("Use a canonical GitHub owner/repo slug, without a URL, query or path traversal.");
}
function validateCommit(commit: string): void {
  if (typeof commit !== "string" || !oid.test(commit)) throw new Error("Use an exact 40- or 64-character lowercase commit object ID.");
}
function validateBaseBranch(branch: string): void {
  if (typeof branch !== "string" || !branch || branch === "@" || branch.startsWith("-") || /[\s\x00-\x20\x7f~^:?*\[\\]/.test(branch) || branch.includes("..") || branch.includes("@{") || branch.endsWith(".") || branch.split("/").some(part => !part || part.startsWith(".") || part.endsWith(".lock"))) throw new Error("Use an exact safe base branch name, not a ref expression or endpoint.");
}
async function readPages(repository: string, endpoint: string, exec: Exec): Promise<unknown[]> {
  const result = await exec("gh", ["api", "--hostname", "github.com", "--paginate", "--slurp", endpoint], repository);
  if (result.code !== 0) throw new Error(`GitHub source-head check inspection failed (${result.code}): ${result.stdout}`);
  let pages: unknown;
  try { pages = JSON.parse(result.stdout); }
  catch { throw new Error("GitHub returned invalid JSON while inspecting source-head checks."); }
  if (!Array.isArray(pages) || pages.length === 0) throw new Error("GitHub returned an invalid paginated source-head check inventory.");
  return pages;
}
