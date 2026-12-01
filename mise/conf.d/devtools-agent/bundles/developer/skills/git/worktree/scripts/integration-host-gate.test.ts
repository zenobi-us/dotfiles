// Exercises GitHub safety decisions at the external-host Exec boundary, without network access.
import { expect, test } from "bun:test";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { integrationCheckContext, requiredHostedMergeGate, setHostedIntegrationStatus } from "./integration-host-gate";

const repository = "/integration-repository";
const slug = "example/project";
const source = "1".repeat(40);
const candidate = "2".repeat(40);
const protectionPath = `repos/${slug}/branches/main/protection`;
const statusesPath = `repos/${slug}/commits/${source}/statuses?per_page=100`;
const checksPath = `repos/${slug}/commits/${source}/check-runs?filter=all&per_page=100`;
const protectedBranch = () => ({ required_status_checks: { strict: true, contexts: [integrationCheckContext], checks: [] }, enforce_admins: { enabled: true } });
type Reply = { code: number; stdout: string };

function hostedFixture(protection: unknown = protectedBranch()) {
  const routes = new Map<string, Reply>([
    [protectionPath, { code: 0, stdout: JSON.stringify(protection) }],
    [statusesPath, { code: 0, stdout: JSON.stringify([[]]) }],
    [checksPath, { code: 0, stdout: JSON.stringify([{ total_count: 0, check_runs: [] }]) }],
  ]);
  const requests: string[][] = [];
  const statuses = new Map<string, Record<string, string>[]>();
  let writeFailure: Reply | undefined;
  const exec: Exec = async (command, argv, cwd) => {
    if (command !== "gh" || argv[0] !== "api" || cwd !== repository || argv[argv.indexOf("--hostname") + 1] !== "github.com") throw new Error("Unexpected external command or GitHub host.");
    requests.push(argv);
    const endpoint = argv.find(arg => arg.startsWith("repos/"));
    if (!endpoint) throw new Error("Missing endpoint.");
    if (argv.includes("POST")) {
      if (writeFailure) return writeFailure;
      const match = /^repos\/example\/project\/statuses\/([a-f0-9]+)$/.exec(endpoint);
      if (!match) throw new Error("Unexpected mutation endpoint.");
      const fields: Record<string, string> = {};
      for (let index = 0; index < argv.length; index++) {
        if (argv[index] === "-f") {
          const field = argv[++index]!;
          const separator = field.indexOf("=");
          fields[field.slice(0, separator)] = field.slice(separator + 1);
        }
      }
      const history = statuses.get(match[1]!) ?? [];
      history.push(fields); statuses.set(match[1]!, history);
      return { code: 0, stdout: JSON.stringify({ state: fields.state }) };
    }
    if (endpoint.includes("/commits/") && (!argv.includes("--paginate") || !argv.includes("--slurp"))) throw new Error("Source fallback inventory must include every page.");
    const reply = routes.get(endpoint);
    if (!reply) throw new Error("Unexpected GitHub endpoint.");
    return reply;
  };
  return { exec, routes, requests, statuses, failWrites: (reply: Reply) => { writeFailure = reply; } };
}

async function gate(fixture: { exec: Exec }) {
  return requiredHostedMergeGate(repository, slug, "main", source, fixture.exec);
}

test("strict administrator-enforced protection accepts contexts and check requirements", async () => {
  const contextFixture = hostedFixture();
  expect(await gate(contextFixture)).toEqual({ ready: true });
  const checkFixture = hostedFixture({ required_status_checks: { strict: true, checks: [{ context: integrationCheckContext, app_id: null }] }, enforce_admins: { enabled: true } });
  expect(await gate(checkFixture)).toEqual({ ready: true });
  expect(contextFixture.statuses.size).toBe(0);
});

test.each([
  { protection: null, reason: "unknown branch protection" },
  { protection: [], reason: "unknown branch protection" },
  { protection: {}, reason: "configure required status checks" },
  { protection: { required_status_checks: null }, reason: "configure required status checks" },
  { protection: { ...protectedBranch(), required_status_checks: { contexts: [integrationCheckContext] } }, reason: "strict required status checks" },
  { protection: { ...protectedBranch(), required_status_checks: { strict: false, contexts: [integrationCheckContext] } }, reason: "strict required status checks" },
  { protection: { ...protectedBranch(), required_status_checks: { strict: "true", contexts: [integrationCheckContext] } }, reason: "strict required status checks" },
  { protection: { ...protectedBranch(), enforce_admins: undefined }, reason: "administrators" },
  { protection: { ...protectedBranch(), enforce_admins: { enabled: false } }, reason: "administrators" },
  { protection: { ...protectedBranch(), enforce_admins: { enabled: "true" } }, reason: "administrators" },
  { protection: { ...protectedBranch(), required_status_checks: { strict: true, contexts: ["build"] } }, reason: `must require ${integrationCheckContext}` },
  { protection: { ...protectedBranch(), required_status_checks: { strict: true, checks: [{ context: "build", app_id: 1 }] } }, reason: `must require ${integrationCheckContext}` },
  { protection: { ...protectedBranch(), required_status_checks: { strict: true, contexts: integrationCheckContext } }, reason: "malformed required status check contexts" },
  { protection: { ...protectedBranch(), required_status_checks: { strict: true, contexts: [integrationCheckContext, null] } }, reason: "malformed required status check contexts" },
  { protection: { ...protectedBranch(), required_status_checks: { strict: true, checks: [null] } }, reason: "malformed required status checks" },
  { protection: { ...protectedBranch(), required_status_checks: { strict: true, checks: [{ context: integrationCheckContext, app_id: "unknown" }] } }, reason: "malformed required status checks" },
])("protection remains pending: $reason", async ({ protection, reason }) => {
  const fixture = hostedFixture(protection);
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining(reason) });
  expect(fixture.requests).toHaveLength(1);
  expect(fixture.statuses.size).toBe(0);
});

test.each([403, 404])("HTTP %s protection requires configuration or access, never a bypass", async (status) => {
  const fixture = hostedFixture();
  fixture.routes.set(protectionPath, { code: 1, stdout: `gh: ${status === 403 ? "Resource not accessible by integration" : "Branch not protected"} (HTTP ${status})` });
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining("branch protection") });
});

test.each([403, 404, "403", "404"])("JSON HTTP status %s also leaves protection pending", async (status) => {
  const fixture = hostedFixture();
  fixture.routes.set(protectionPath, { code: 1, stdout: JSON.stringify({ message: "Protection unavailable", status }) });
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining(`HTTP ${status}`) });
});

test("malformed protection JSON cannot authorize a hosted merge", async () => {
  const fixture = hostedFixture();
  fixture.routes.set(protectionPath, { code: 0, stdout: "not JSON" });
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining("malformed branch protection") });
});

test.each(["gh: Bad credentials (HTTP 401)", "gh: Internal Server Error (HTTP 500)", "dial tcp: network unreachable", "gh: API rate limit exceeded (HTTP 403)"])("operational failure is not branch readiness: %s", async (stdout) => {
  const fixture = hostedFixture();
  fixture.routes.set(protectionPath, { code: 1, stdout });
  await expect(gate(fixture)).rejects.toThrow("branch protection inspection failed");
});

test.each(["pending", "success", "failure", "error"])("source status history rejects %s fallback even on a later page", async (state) => {
  const fixture = hostedFixture();
  fixture.routes.set(statusesPath, { code: 0, stdout: JSON.stringify([[{ context: "build", state: "success" }], [{ context: integrationCheckContext, state }]]) });
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining("source HEAD has worktree/integration status history") });
  expect(fixture.statuses.size).toBe(0);
});

test.each(["success", "failure", null])("source check-run name rejects fallback regardless of conclusion %s", async (conclusion) => {
  const fixture = hostedFixture();
  fixture.routes.set(checksPath, { code: 0, stdout: JSON.stringify([{ total_count: 2, check_runs: [{ name: "build" }] }, { total_count: 2, check_runs: [{ name: integrationCheckContext, conclusion }] }]) });
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining("source HEAD has a worktree/integration check run") });
});

test("unrelated status and check-run pages do not block integration", async () => {
  const fixture = hostedFixture();
  fixture.routes.set(statusesPath, { code: 0, stdout: JSON.stringify([[{ context: "build" }], [{ context: "lint" }]]) });
  fixture.routes.set(checksPath, { code: 0, stdout: JSON.stringify([{ total_count: 2, check_runs: [{ name: "build" }] }, { total_count: 2, check_runs: [{ name: "lint" }] }]) });
  expect(await gate(fixture)).toEqual({ ready: true });
});

test.each([
  { endpoint: statusesPath, pages: [[null]] },
  { endpoint: statusesPath, pages: [[{ context: 42 }]] },
  { endpoint: statusesPath, pages: [{ statuses: [] }] },
  { endpoint: checksPath, pages: [{ total_count: 1, check_runs: [null] }] },
  { endpoint: checksPath, pages: [{ total_count: 1, check_runs: [{ name: 42 }] }] },
  { endpoint: checksPath, pages: [{ total_count: 1, check_runs: null }] },
  { endpoint: checksPath, pages: [{ check_runs: [] }] },
])("unknown source fallback inventory remains pending: $endpoint", async ({ endpoint, pages }) => {
  const fixture = hostedFixture();
  fixture.routes.set(endpoint, { code: 0, stdout: JSON.stringify(pages) });
  expect(await gate(fixture)).toEqual({ ready: false, reason: expect.stringContaining("malformed") });
});

test.each([statusesPath, checksPath])("source inventory operational failure propagates: %s", async (endpoint) => {
  const fixture = hostedFixture();
  fixture.routes.set(endpoint, { code: 1, stdout: "connection reset" });
  await expect(gate(fixture)).rejects.toThrow("source-head check inspection failed");
});

test.each(["{}", "[]", "not JSON"])("invalid paginated source inventory cannot authorize merging: %s", async (stdout) => {
  const fixture = hostedFixture();
  fixture.routes.set(statusesPath, { code: 0, stdout });
  await expect(gate(fixture)).rejects.toThrow("GitHub returned");
});

test.each(["https://github.com/example/project", "example/project/extra", "../project", "example/..", "example/project?x=1", "example/project#fragment", "example/project\n", "example%2fother/project"])("unsafe repository slug rejects before external requests: %s", async (unsafeSlug) => {
  const fixture = hostedFixture();
  await expect(requiredHostedMergeGate(repository, unsafeSlug, "main", source, fixture.exec)).rejects.toThrow("canonical GitHub");
  await expect(setHostedIntegrationStatus(repository, unsafeSlug, candidate, "pending", fixture.exec)).rejects.toThrow("canonical GitHub");
  expect(fixture.requests).toHaveLength(0);
});

test.each(["HEAD", "1".repeat(39), "A".repeat(40), `${source}?x=1`, `${source}/statuses`, "-f", "\0"])("unsafe commit rejects before external requests: %s", async (commit) => {
  const fixture = hostedFixture();
  await expect(requiredHostedMergeGate(repository, slug, "main", commit, fixture.exec)).rejects.toThrow("object ID");
  await expect(setHostedIntegrationStatus(repository, slug, commit, "success", fixture.exec)).rejects.toThrow("object ID");
  expect(fixture.requests).toHaveLength(0);
});

test.each(["", "-main", "../main", "main..other", "main?x=1", "main\n", "main@{1}", "/main", "main//other", "main.lock", ".main", "main/", "main:", "main\\other"])("unsafe base rejects before external requests: %s", async (base) => {
  const fixture = hostedFixture();
  await expect(requiredHostedMergeGate(repository, slug, base, source, fixture.exec)).rejects.toThrow("safe base branch");
  expect(fixture.requests).toHaveLength(0);
});

test("base branch path and literal URL punctuation are encoded as one endpoint segment", async () => {
  const fixture = hostedFixture();
  fixture.routes.set(`repos/${slug}/branches/release%2Fnext%231%25/protection`, { code: 0, stdout: JSON.stringify(protectedBranch()) });
  expect(await requiredHostedMergeGate(repository, slug, "release/next#1%", source, fixture.exec)).toEqual({ ready: true });
});

test.each([candidate, "a".repeat(64)])("status transitions affect only the exact integration SHA %s", async (commit) => {
  const fixture = hostedFixture();
  for (const state of ["pending", "failure", "pending", "success"] as const) await setHostedIntegrationStatus(repository, slug, commit, state, fixture.exec);
  const history = fixture.statuses.get(commit)!;
  expect(history.map(status => status.state)).toEqual(["pending", "failure", "pending", "success"]);
  for (const status of history) {
    expect(status.context).toBe(integrationCheckContext);
    expect(Object.keys(status).sort()).toEqual(["context", "description", "state"]);
    expect(status.description.length).toBeLessThanOrEqual(140);
  }
  expect(fixture.statuses.has(source)).toBe(false);
  expect([...fixture.statuses.keys()]).toEqual([commit]);
  for (const request of fixture.requests) expect(request).toContain(`repos/${slug}/statuses/${commit}`);
});

test("failed status writes propagate rather than recording validation success", async () => {
  const fixture = hostedFixture();
  fixture.failWrites({ code: 1, stdout: "gh: Forbidden (HTTP 403)" });
  await expect(setHostedIntegrationStatus(repository, slug, candidate, "success", fixture.exec)).rejects.toThrow("status write failed");
  expect(fixture.statuses.size).toBe(0);
});
