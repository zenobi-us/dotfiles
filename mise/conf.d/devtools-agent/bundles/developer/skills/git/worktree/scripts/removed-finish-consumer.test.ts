// Drives removed-source safety through history, recovery, generation and the actual publication CLI.
import { expect, test } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { artifactMetadata } from "./phase-evidence";
import { generateReceipt } from "./phase-context";
import { loadTicketWorkflow } from "./workflow";
import { recoveryDecision } from "./recovery";
import type { SharedAgentContext, Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { TicketRecord } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";

type Fields = Record<string, unknown>;

test("finish removal boundary rejects omitted, false and alternate claims through actual consumers", async () => {
  const root = await mkdtemp(join(tmpdir(), "removed-finish-consumer-"));
  const exec: Exec = async (command, args, cwd) => {
    const p = Bun.spawnSync([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
    return { code: p.exitCode, stdout: new TextDecoder().decode(p.exitCode ? p.stderr : p.stdout) };
  };
  async function git(args: string[], input?: string) {
    const p = Bun.spawnSync(["git", "-C", root, ...args], { stdin: input == null ? undefined : Buffer.from(input), stdout: "pipe", stderr: "pipe" });
    if (p.exitCode) throw new Error(new TextDecoder().decode(p.stderr));
    return new TextDecoder().decode(p.stdout).trim();
  }
  try {
    await git(["init", "--quiet", "-b", "main"]);
    await git(["remote", "add", "origin", "https://github.com/example/fixture.git"]);
    const tree = await git(["mktree"], "");
    const commit = await git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", tree, "-m", "Fixture"]);
    await git(["update-ref", "refs/heads/main", commit]);
    await writeFile(join(root, ".git/info/exclude"), "workflows/\nphase.json\noutcome.json\n");
    const workflowRef = "workflows/T-1", path = join(root, workflowRef);
    await mkdir(join(path, "events"), { recursive: true });
    await mkdir(join(path, "artifacts/snapshots"), { recursive: true });
    const context = {
      repositoryRoot: root, origin: "https://github.com/example/fixture.git", canonicalOrigin: "github.com/example/fixture", slug: "fixture", root, sharedRoot: root, candidateSharedRoot: join(root, "shared"), alignmentRoot: root, storage: "repository", mode: "repository",
      layout: { tracker: "tracker", tickets: "tracker/tickets", initiatives: "tracker/initiatives", sources: "sources" },
      routes: { alignment: { adapter: "markdown", store: "repository" }, tickets: { adapter: "local-markdown", store: "repository" }, initiatives: { adapter: "markdown", store: "repository" }, workflows: { adapter: "files", store: "repository" }, evidence: { adapter: "files", inherits: "workflows" }, sources: { adapter: "files", inherits: "alignment" } },
    } as SharedAgentContext;
    const ticket: TicketRecord = { id: "T-1", title: "Fixture", ref: "tracker/tickets/T-1.md", backend: "local-markdown", status: "open", blockedBy: [], body: "" };
    const observe: Exec = async (command, args, cwd) => {
      if (command === "wt") return { code: 0, stdout: "[]" };
      if (command.endsWith("/muxer-subagents/scripts/router.ts")) return { code: 1, stdout: "Fixture worker not live" };
      if (command === "gh" || args.includes("ls-remote")) return { code: 0, stdout: command === "gh" ? "[]" : "" };
      expect(args.some(arg => ["push", "merge", "create", "remove"].includes(arg))).toBe(false);
      return exec(command, args, cwd);
    };
    const runId = "00000000-0000-4000-8000-000000000001";
    async function artifact(name: string, value: unknown) {
      const bytes = Buffer.from(JSON.stringify(value));
      const ref = `${workflowRef}/artifacts/snapshots/${name}.json`;
      await writeFile(join(root, ref), bytes);
      return artifactMetadata(ref, bytes);
    }
    const policy = await artifact("policy", { schemaVersion: "worktree-launch-policy/v1", workflow_id: "T-1", phase: "finish", phase_start: "finish-start", captured_at: "2026-10-01T00:00:00Z", config: { ref: "docs/agents/worktree.toml", present: false, sha256: null }, caller: { agent: "omp", version: "19.4.9", session: "parent", instance: "parent-instance" }, requested_selector: "inherit", selected_agent: "omp", native_target: { model: "selected" }, expected_model: { model: "selected", provider: "fixture" }, instructions: "" });
    const model = await artifact("model", { schemaVersion: "muxer-model-check/v1", runId, stage: "released", status: "accepted", state: { schemaVersion: "agent-model-state/v1", agent: "omp", version: "19.4.9", session: "worker", instance: "worker-instance", revision: 1, capturedAt: Date.parse("2026-10-01T00:00:01Z"), channel: "live-extension", observed: { model: "selected", provider: "fixture" } } });
    const stopped = await artifact("shutdown", { schemaVersion: "muxer-resources/v2", runId, observedAt: new Date().toISOString(), shutdown: "confirmed", processes: [{ pid: 123, bootId: "00000000-0000-4000-8000-000000000002", startTicks: "42", command: "fixture", state: "stopped" }] });
    const sourcePath = join(root, "removed-source");
    const source = { worktree: sourcePath, branch: "feature/T-1", base_branch: "main", commit, tree };
    const authorization = await artifact("authorization", { schemaVersion: "worktree-finish-authorization/v1", workflow_id: "T-1", phase_start: "finish-start", source, repository_common_dir: await git(["rev-parse", "--path-format=absolute", "--git-common-dir"]), allow_source_removal: true, authorization: "Explicit fixture operator authorization" });
    const common: Fields = { schemaVersion: "worktree-receipt/v4", workflow_id: "T-1", attempt: 1, repository: root, worktree: sourcePath, workspace_path: sourcePath, source_branch: "feature/T-1", base_branch: "main", source_commit: commit, source_tree: tree, muxer: "tern", agent: "omp", pane_id: "pane", session_id: "parent", ticket: { id: ticket.id, ref: ticket.ref, backend: ticket.backend }, ticket_ref: ticket.ref, workflow: { store: "repository", root, ref: workflowRef }, inputs: [], outputs: [] };
    const initial = { ...common, receipt_id: "start", phase: "start", event: "phase-start", status: "started", parent_receipt: null, created_at: "2026-10-01T00:00:00Z" };
    const start = { ...common, receipt_id: "finish-start", phase: "finish", event: "phase-start", status: "started", parent_receipt: "start", created_at: "2026-10-01T00:00:01Z", launch_policy_ref: policy.ref, inputs: [policy] };
    const result = { ...common, receipt_id: "result", phase: "finish", event: "phase-result", status: "blocked", parent_receipt: "finish-start", created_at: "2026-10-01T00:00:03Z", session_id: "worker", run_id: runId, operation_id: "operation", delegation_contract: "worktree-delegated-phase/v1", launch_policy_ref: policy.ref, worker_model_ref: model.ref, inputs: [policy, model] };
    const checkpoint = { ...common, receipt_id: "removed", phase: "finish", event: "phase-checkpoint", status: "FINISHING", checkpoint: "worktree_removed", parent_receipt: "finish-start", created_at: "2026-10-01T00:00:02Z", session_id: "worker", run_id: runId, operation_id: "operation", worktree_removed: true, pushed: true, ticket_completed: true };
    const authorizedStart = { ...start, finish_authorization_ref: authorization.ref, inputs: [policy, authorization] };
    const authorizedResult = { ...result, parent_receipt: "removed", worktree_removed: true, finish_authorization_ref: authorization.ref, inputs: [], outputs: [policy, model, authorization] };
    const phase = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: "T-1", ticket: common.ticket, receipt_id: "next-finish", event: "phase-complete", phase: "finish", attempt: 1, parent_receipt: "result", source, session: { muxer: "tern", agent: "omp", pane_id: null, session_id: "parent" } };
    const outcome = { status: "blocked", worker_shutdown_ref: stopped.ref, inputs: [stopped], outputs: [] };
    const cases: { name: string; valid: boolean; entries: Fields[]; publish?: boolean; publishObservation?: boolean }[] = [];
    for (const flag of [undefined, false]) {
      cases.push({ name: `missing permission/checkpoint, flag=${flag}`, valid: false, entries: [initial, start, { ...result, source_removed: flag, worktree_removed: true }], publish: true });
      cases.push({ name: `missing all durable removal claims, flag=${flag}`, valid: false, entries: [initial, start, { ...result, source_removed: flag, worktree_removed: false }], publish: true });
      cases.push({ name: `checkpoint cannot be hidden, flag=${flag}`, valid: false, entries: [initial, start, checkpoint, { ...result, source_removed: flag, parent_receipt: "removed", worktree_removed: false }], publish: true });
    }
    cases.push(
      { name: "removal marker without permission", valid: false, entries: [initial, start, { ...checkpoint, worktree_removed: undefined }, { ...result, parent_receipt: "removed" }], publish: true },
      { name: "contradictory positive source flag", valid: false, entries: [initial, authorizedStart, checkpoint, { ...authorizedResult, source_removed: true, worktree_removed: false }], publish: true },
      { name: "contradictory negative source flag", valid: false, entries: [initial, authorizedStart, checkpoint, { ...authorizedResult, source_removed: false }], publish: true },
      { name: "authorized omitted source flag and output artifact refs", valid: true, entries: [initial, authorizedStart, checkpoint, authorizedResult], publish: true },
      { name: "authorized explicit source flag", valid: true, entries: [initial, authorizedStart, checkpoint, { ...authorizedResult, source_removed: true }], publish: true },
      { name: "checkpoint without optional result flags", valid: true, entries: [initial, authorizedStart, checkpoint, { ...authorizedResult, worktree_removed: undefined }], publish: true },
    );
    const merged = await git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", tree, "-p", commit, "-m", "Later integration"]);
    const later: Fields = { ...common, receipt_id: "later-removal", phase: "finish", event: "phase-result", status: "FINISHED", parent_receipt: "result", created_at: "2026-10-01T00:00:04Z", worktree_removed: true, workspace_closed: true, pushed: true, ticket_completed: true, merged_commit: merged, merged_tree: tree, merged_parents: [commit], candidate_workspace: join(root, "candidate"), candidate_branch: "candidate", integration_method: "squash", review_receipt: "review", reviewed_source_commit: commit, reviewed_source_tree: tree, base_before: commit, expected_merge_tree: tree, remote: "origin", remote_ref: "refs/heads/main", validation_results: [{ argv: ["true"], cwd: root, exit_code: 0, source_commit: merged, source_tree: tree }] };
    cases.push(
      { name: "nonremoved result survives later valid parent cleanup", valid: true, entries: [initial, start, { ...result, source_removed: false, worktree_removed: false }, later] },
      { name: "later unrelated cleanup cannot hide missing permission", valid: false, entries: [initial, start, result, { ...later, parent_receipt: "start" }] },
      { name: "later completion echo cannot hide missing permission", valid: false, entries: [initial, start, result, { ...later, event: "phase-complete", status: "blocked" }] },
    );
    const laterPolicy = await artifact("later-policy", { ...JSON.parse(await readFile(join(root, policy.ref), "utf8")), phase_start: "later-start" });
    const laterAuthorization = await artifact("later-authorization", { ...JSON.parse(await readFile(join(root, authorization.ref), "utf8")), phase_start: "later-start" });
    const laterStart = { ...authorizedStart, receipt_id: "later-start", parent_receipt: "result", attempt: 2, created_at: "2026-10-01T00:00:04Z", launch_policy_ref: laterPolicy.ref, finish_authorization_ref: laterAuthorization.ref, inputs: [laterPolicy, laterAuthorization] };
    const laterCheckpoint = { ...checkpoint, ...later, event: "phase-checkpoint", status: "FINISHING", checkpoint: "worktree_removed", receipt_id: "later-checkpoint", parent_receipt: "later-start", attempt: 2, created_at: "2026-10-01T00:00:05Z", session_id: "worker" };
    const laterResult = { ...authorizedResult, ...later, status: "blocked", receipt_id: "later-result", parent_receipt: "later-checkpoint", attempt: 2, created_at: "2026-10-01T00:00:06Z", session_id: "worker", launch_policy_ref: laterPolicy.ref, finish_authorization_ref: laterAuthorization.ref, inputs: [laterPolicy, laterAuthorization, model], outputs: [] };
    cases.push({ name: "nonremoved result survives later authorized delegated cleanup", valid: true, entries: [initial, start, { ...result, source_removed: false, worktree_removed: false }, laterStart, laterCheckpoint, laterResult], publish: true });

    const candidate = { ...source, worktree: join(root, "resolved-source"), branch: "resolve/T-1", commit: merged };
    const resolved = { ...common, worktree: candidate.worktree, workspace_path: candidate.worktree, source_branch: candidate.branch, source_commit: candidate.commit };
    const preserved = { ...result, worktree_removed: false, worktree_preserved: true };
    const transition = {
      ...common, receipt_id: "candidate-approved", phase: "review", event: "operator-approval", status: "approved", attempt: 0,
      parent_receipt: "result", created_at: "2026-10-01T00:00:04Z", source_candidate: candidate
    };
    const review = {
      ...resolved, receipt_id: "resolved-review", phase: "review", event: "phase-start", status: "started",
      parent_receipt: transition.receipt_id, created_at: "2026-10-01T00:00:05Z", source_transition: transition.receipt_id
    };
    const disposition = { worktree: source.worktree, branch: source.branch, expected_commit: commit, remove_checkout: true, delete_branch: false };
    const removalApproval = {
      ...resolved, receipt_id: "cleanup-approved", phase: "finish", event: "operator-approval", status: "approved", attempt: 0,
      parent_receipt: review.receipt_id, created_at: "2026-10-01T00:00:06Z", original_checkout_disposition: disposition
    };
    const removalStart = {
      ...removalApproval, receipt_id: "cleanup-start", event: "phase-start", status: "started", attempt: 2,
      parent_receipt: removalApproval.receipt_id, created_at: "2026-10-01T00:00:07Z"
    };
    const removalProof = await artifact("retired-cleanup-proof", {
      observed_at: "2026-10-01T00:00:08Z", target: { path: source.worktree, branch: source.branch, expected_commit: commit },
      command: { exit_code: 0, branch_outcome: "not_attempted" },
      independent_observations: { path_absent: true, worktree_registration_absent: true, branch_retained_at: commit, worker_shutdown: "confirmed" },
    });
    const observation = {
      ...resolved, receipt_id: "cleanup-observation", phase: "finish", event: "operator-approval", status: "approved", attempt: 0,
      parent_receipt: removalStart.receipt_id, created_at: "2026-10-01T00:00:09Z", retired_source_cleanup_ref: removalProof.ref, inputs: [removalProof]
    };
    const prefix = [initial, start, preserved, transition, review, removalApproval, removalStart];
    cases.push(
      { name: "retired checkout removal needs a durable observation", valid: false, entries: prefix },
      { name: "retired checkout removal preserves historical blocked delivery", valid: true, entries: [...prefix, observation], publishObservation: true },
      { name: "retired checkout proof rejects changed evidence bytes", valid: false, entries: [...prefix, { ...observation, inputs: [{ ...removalProof, sha256: "0".repeat(64) }] }], publishObservation: true },
      {
        name: "retired checkout proof rejects another approved removal target", valid: false, entries: [...prefix.slice(0, -1),
        { ...removalStart, original_checkout_disposition: { ...disposition, expected_commit: merged } }, observation]
      },
      {
        name: "retired checkout proof cannot authorize an earlier removed-source delivery", valid: false, entries: [initial, start,
          { ...preserved, worktree_removed: true }, ...prefix.slice(3), observation]
      },
    );
    for (const version of [1, 2, 3]) {
      const retained = [initial, start, result].map(entry => {
        const copy: Fields = { ...entry, delegation_contract: undefined, run_id: undefined, operation_id: undefined, launch_policy_ref: undefined, worker_model_ref: undefined, inputs: [] };
        delete copy.schemaVersion;
        copy[version === 3 ? "schemaVersion" : "schema"] = `worktree-receipt/v${version}`;
        return copy;
      });
      cases.push({ name: `retained v${version} missing source`, valid: true, entries: retained });
    }
    for (const row of cases) {
      const original = row.entries.map(entry => JSON.stringify(entry));
      for (let i = 0; i < row.entries.length; i++) await writeFile(join(path, "events", `${row.entries[i].receipt_id}.json`), original[i]);
      const history = await loadTicketWorkflow(context, ticket, observe);
      expect(history.inspection?.historyValid, row.name).toBe(row.valid);
      const decision = recoveryDecision(ticket, { tickets: [ticket] }, history);
      if (!row.valid) expect(decision.mode, row.name).toBe("blocked");
      if (row.publish || row.publishObservation) {
        const latest = row.entries.at(-1)!;
        const observationFile = join(path, "events", `${latest.receipt_id}.json`);
        if (row.publishObservation) await rm(observationFile);
        await writeFile(join(root, "phase.json"), JSON.stringify(row.publishObservation
          ? { ...phase, source: candidate, attempt: 0, event: "operator-approval", parent_receipt: removalStart.receipt_id }
          : { ...phase, attempt: latest.attempt, parent_receipt: latest.receipt_id }));
        await writeFile(join(root, "outcome.json"), JSON.stringify(row.publishObservation
          ? { status: "approved", retired_source_cleanup_ref: removalProof.ref, inputs: latest.inputs, outputs: [] }
          : outcome));
        const p = Bun.spawnSync([join(import.meta.dir, "write-result.ts"), "--parent-event", "--repository", root, "--phase-context", join(root, "phase.json"), "--input", join(root, "outcome.json")], { cwd: root, env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined, MUXER_SUBAGENT_ROLE: undefined }, stdout: "pipe", stderr: "pipe" });
        expect(p.exitCode === 0, row.name + ": " + new TextDecoder().decode(p.stderr)).toBe(row.valid);
        expect(await Bun.file(join(path, "events/next-finish.yaml")).exists(), row.name).toBe(row.valid);
        await rm(join(path, "events/next-finish.yaml"), { force: true });
        if (row.publishObservation) await writeFile(observationFile, original.at(-1)!);
      }
      for (let i = 0; i < row.entries.length; i++) {
        const file = join(path, "events", `${row.entries[i].receipt_id}.json`);
        expect(await readFile(file, "utf8"), row.name).toBe(original[i]);
        await rm(file);
      }
    }
    const existing = [initial, start, { ...result, source_removed: false, worktree_removed: false }].map(entry => ({ ...entry, worktree: root, workspace_path: root, source_branch: "main" }));
    for (const entry of existing) await writeFile(join(path, "events", `${entry.receipt_id}.json`), JSON.stringify(entry));
    expect((await loadTicketWorkflow(context, ticket, observe)).inspection?.historyValid).toBe(true);
    const child = { ...phase, receipt_id: "child", parent_receipt: "finish-start", event: "phase-result", source: { ...source, worktree: root, branch: "main" }, session: { muxer: "tern", agent: "omp", pane_id: "pane", session_id: "worker", run_id: runId, operation_id: "operation" } };
    const childOutcome = { status: "blocked", worktree_removed: true, launch_policy_ref: policy.ref, worker_model_ref: model.ref, inputs: [policy, model], outputs: [] };
    await expect(generateReceipt(child, childOutcome, root, { path, ref: workflowRef, root, store: "repository" }, existing[1], exec, { runId, operationId: "operation" }, [existing[1], existing[0]])).rejects.toThrow("worktree_removed checkpoint");
    expect(await generateReceipt(child, { ...childOutcome, worktree_removed: false }, root, { path, ref: workflowRef, root, store: "repository" }, existing[1], exec, { runId, operationId: "operation" }, [existing[1], existing[0]])).toMatchObject({ delegation_contract: "worktree-delegated-phase/v1", worktree_removed: false });
    console.log(`${cases.length} removal/history cases plus existing-source and generation controls passed`);
  } finally { await rm(root, { recursive: true, force: true }); }
}, 30_000);
