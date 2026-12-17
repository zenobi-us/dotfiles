import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { acceptPhase, authorizeWorker, execute, launchPhase, validateHandoff, type Fields, type HandoffServices, type LaunchOptions, type LaunchServices } from "./phase-dispatch";
import { generateReceipt } from "./phase-context";
import { artifactMetadata, inspectPhaseEvidence } from "./phase-evidence";
import { inspectPolicy, POLICY_PHASES, type PolicyPhase } from "./policy";
import { recoveryDecision } from "./recovery";
import { LiveRuntime, probeRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import { preflightSelection, releaseWorker, saveCheck, saveSelection, selectionPath } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import { createRun, readRun, updateRunTarget } from "../../../../../agent-core/skills/muxer-subagents/scripts/signals";
import { deliverResult, parseDeliveryContext } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";
import type { ResourceObservation } from "../../../../../agent-core/skills/muxer-subagents/scripts/resources";
import { checkStartPreparation } from "./start-preparation.fixture";
import { checkExplorerEntry, checkNestedReview } from "./entrypoint-checks.fixture";

// Isolated subprocess: runtime sockets and child-role variables never leak into another test file.
const directory = await mkdtemp(join(tmpdir(), "phase-dispatch-"));
process.env.XDG_STATE_HOME = join(directory, "state");
process.env.XDG_RUNTIME_DIR = join(directory, "runtime");
await mkdir(process.env.XDG_RUNTIME_DIR, { recursive: true });
for (const key of ["RESULT_DELIVERY_CONTEXT", "MUXER_SUBAGENT_ROLE", "MUXER_SUBAGENT_RUN_ID", "MUXER_SUBAGENT_PARENT_RUN_ID", "MUXER_SUBAGENT_DEPTH"]) delete process.env[key];
const caller = new LiveRuntime("omp", "19.4.9");
const workers: LiveRuntime[] = [];
try {
  const repository = join(directory, "repository"), source = join(directory, "source");
  await mkdir(repository); await mkdir(source);
  async function git(...args: string[]): Promise<string> {
    const result = await execute("git", ["-C", source, ...args]);
    assert.equal(result.code, 0, result.stdout); return result.stdout.trim();
  }
  await git("init", "--quiet", "-b", "feature");
  const tree = (await execute("git", ["-C", source, "hash-object", "-w", "-t", "tree", "/dev/null"])).stdout.trim();
  const seed = Bun.spawnSync(["git", "-C", source, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", tree, "-m", "Fixture"], { stdout: "pipe", stderr: "pipe" });
  assert.equal(seed.exitCode, 0, new TextDecoder().decode(seed.stderr));
  const commit = new TextDecoder().decode(seed.stdout).trim();
  await git("update-ref", "refs/heads/feature", commit);
  const commonGit = join(repository, ".git");
  await rename(join(source, ".git"), commonGit);
  await writeFile(join(source, ".git"), `gitdir: ${commonGit}\n`);
  // Publication is separate from execution for launch tests. Generation uses the actual fixture Git checkout.
  await git("remote", "add", "origin", `https://github.com/fixture/entrypoints-${randomUUID()}.git`);
  await mkdir(join(repository, "docs/agents"), { recursive: true });
  await writeFile(join(repository, "docs/agents/worktree.toml"), 'schemaVersion = "worktree-config/v1"\n[defaults]\nmodel = "small"\ninstructions = "Default instruction."\n[aliases.small]\nomp = {model = "@selected"}\n[phases.review]\nmodel = {model = "review-model", provider = "fixture"}\ninstructions = "Review instruction."\n[phases.finish]\nmodel = "inherit"\n');
  await writeFile(join(repository, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\n---\n");
  await mkdir(join(repository, "tracker/tickets"), { recursive: true });
  await writeFile(join(repository, "tracker/tickets/T-1.md"), "---\nschemaVersion: tracker-ticket/v2\nid: T-1\ntitle: Fixture\ntype: enhancement\ntriage: ready-for-agent\nwork_status: claimed\nblocked_by: []\n---\n\nCanonical fixture requirement.\n");
  const workflow = { store: "shared", root: directory, path: join(directory, "workflows/T-1"), ref: "workflows/T-1" };
  await mkdir(join(workflow.path, "events"), { recursive: true });
  await mkdir(join(workflow.path, "artifacts/snapshots"), { recursive: true });
  await mkdir(join(workflow.path, "artifacts/reviews"), { recursive: true });
  const callerModel = { provider: "fixture", model: "caller-model" };
  await caller.refresh({ session: () => "caller", model: () => callerModel, resolve: selection => ({ provider: selection.provider ?? "fixture", model: selection.model === "@selected" ? "selected-model" : selection.model }) });
  const ticket = { id: "T-1", backend: "local-markdown" as const, ref: "tracker/tickets/T-1.md", title: "Fixture", status: "claimed", blockedBy: [], body: "" };
  let phase: PolicyPhase = "start", mode: "begin" | "observe" | "reconcile" = "begin", tamper = false, dirty = false;
  let observedCommit = commit, observedBranch = "feature";
  const events: Fields[] = [];
  const inspect: LaunchServices["inspect"] = async () => ({
    schemaVersion: "worktree-inspection/v1", ticket, blockers: [],
    decision: { action: phase, mode, label: "Fixture", reason: "Fixture", requiredApproval: false, inputs: [] },
    workflow: {
      ticketId: ticket.id, receipts: [...events].reverse().map(fields => ({ id: String(fields.receipt_id), ref: `events/${fields.receipt_id}.yaml`, workflowId: ticket.id, workspacePath: source, sourceBranch: "feature", baseBranch: "main", body: "", phase: String(fields.phase), status: String(fields.status), sourceCommit: commit, sourceTree: tree, createdAt: String(fields.created_at), outputs: [], fields: tamper ? { ...fields, status: "forged" } : fields })), inspection: {
        historyValid: (await inspectPhaseEvidence(events.map(fields => ({ ref: String(fields.receipt_id), fields })), workflow, source, execute)).length === 0, ownership: "inactive", source: { state: "available", path: source, branch: observedBranch, commit: observedCommit, tree, dirty }, worktrees: [], commits: [],
        artifacts: await Promise.all(events.filter(fields => fields.phase === "review" && fields.event === "phase-result" && fields.status === "completed").map(async fields => {
          const ref = String((fields.outputs as Fields[]).find(row => row.kind === "review")!.ref);
          return { receiptId: String(fields.receipt_id), ref, state: "readable" as const, matchesSource: (await readFile(join(directory, ref), "utf8")).includes(String(fields.source_commit)) };
        })),
      }
    },
  });
  let policyReads = 0, spawnCalls = 0;
  const canonicalTicket = { id: ticket.id, ref: ticket.ref, backend: ticket.backend };
  const common = { schemaVersion: "worktree-receipt/v4", workflow_id: "T-1", repository: source, worktree: source, workspace_path: source, source_branch: "feature", base_branch: "main", source_commit: commit, source_tree: tree, ticket: canonicalTicket, ticket_ref: ticket.ref, workflow: { store: workflow.store, root: workflow.root, ref: workflow.ref }, muxer: "tern", agent: "omp", pane_id: "parent", session_id: "caller", inputs: [], outputs: [] };
  async function persist(context: Fields, outcome: Fields): Promise<Fields> {
    const parent = events.find(event => event.receipt_id === context.parent_receipt);
    const receipt: Fields = { ...await generateReceipt(context, outcome, source, workflow, parent, execute), created_at: new Date().toISOString() };
    events.push(receipt);
    await writeFile(join(workflow.path, "events", `${context.receipt_id}.yaml`), Bun.YAML.stringify(receipt), { flag: "wx" });
    return receipt;
  }
  const services: LaunchServices = {
    inspect, probe: probeRuntime, preflight: preflightSelection, target: async () => workflow,
    policy: async (repository, agent, execute, model) => { policyReads++; return inspectPolicy(repository, agent, execute, model); },
    write: async (_repository, context, outcome) => {
      const start: Fields = { ...common, ...context, ...outcome, ticket: canonicalTicket, schemaVersion: "worktree-receipt/v4", receipt_id: context.receipt_id, phase: context.phase, event: "phase-start", parent_receipt: context.parent_receipt, source_commit: commit, source_tree: tree, source_branch: "feature", created_at: new Date().toISOString() };
      delete start.source; delete start.session; delete start.receipt_schema;
      events.push(start); await writeFile(join(workflow.path, "events", `${context.receipt_id}.yaml`), Bun.YAML.stringify(start), { flag: "wx" }); return start;
    },
    spawn: async options => {
      spawnCalls++;
      assert.equal(events.at(-1)?.authorized_operation_id, options.operationId);
      assert.equal(options.resultSchema, "worktree-receipt/v4");
      assert.equal(options.cwd, phase === "finish" ? repository : source);
      assert.ok(options.prompt.includes("Canonical fixture requirement."));
      assert.ok(options.prompt.includes("Default instruction."));
      assert.ok(options.prompt.endsWith("Do not remove the source unless finish explicitly authorizes it."));
      assert.equal(options.selection?.native.model, phase === "finish" ? "caller-model" : phase === "review" ? "review-model" : "@selected");
      assert.ok(phase !== "review" || options.prompt.includes("Default instruction.\n\nReview instruction."));
      const run = await createRun(options.muxer, options.agent, { cwd: options.cwd, operationId: options.operationId });
      await updateRunTarget(run.runId, `pane-${spawnCalls}`);
      const selected = await preflightSelection(options.selection, options.agent);
      const record = { schemaVersion: "muxer-selection/v1" as const, runId: run.runId, agent: options.agent, ...selected };
      await saveSelection(record);
      const worker = new LiveRuntime("omp", "19.4.9"); workers.push(worker);
      const model = options.selection!.expected;
      const session = `worker-${randomUUID()}`;
      const state = await worker.refresh({ session: () => session, model: () => model, resolve: selection => ({ provider: selection.provider ?? "fixture", model: selection.model === "@selected" ? "selected-model" : selection.model }) });
      await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: run.runId, stage: "startup", status: "accepted", state });
      await releaseWorker(record);
      const contextFile = join(directory, `${run.runId}.context.json`), target = join(directory, `${run.runId}.result.json`);
      const deliveryContext = parseDeliveryContext({ schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference", runId: run.runId, operationId: options.operationId, target: { path: target, ref: pathToFileURL(target).href, schema: "worktree-receipt/v4" } });
      await writeFile(contextFile, JSON.stringify(deliveryContext));
      return { schemaVersion: "muxer-spawn/v2", runId: run.runId, target: `pane-${spawnCalls}`, operationId: options.operationId!, contextFile, deliveryContext, resultTarget: deliveryContext.target! };
    },
  };
  const runIds = new Set<string>(), sessionIds = new Set<string>();
  let last: Fields | undefined;
  const cases = [...POLICY_PHASES.map(phase => ({ phase, status: "blocked" })), { phase: "start" as const, status: "failed" }, { phase: "fix" as const, status: "failed" }, { phase: "start" as const, status: "completed" }, { phase: "review" as const, status: "completed" }];
  for (const [index, scenario] of cases.entries()) {
    phase = scenario.phase;
    const label = `${phase}-${scenario.status}`;
    const partial = ["start", "fix"].includes(phase) && ["blocked", "failed"].includes(scenario.status);
    const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: ticket.id, ticket, receipt_id: `${label}-start`, event: "phase-start", phase, attempt: 1, parent_receipt: last?.receipt_id ?? null, source: { worktree: source, branch: "feature", base_branch: "main", commit, tree }, session: { muxer: "tern", agent: "omp", pane_id: "parent", session_id: "caller" }, goal_run_id: "goal-run", goal_dispatch_ref: `goal-dispatch-${label}` };
    const options: LaunchOptions = { repository, context, outcome: { inputs: [], outputs: [] }, caller: caller.owner(), muxer: "tern", agent: "omp", workerVersion: "19.4.9", handoff: "Canonical fixture requirement." };
    mode = "observe";
    await assert.rejects(launchPhase(options, services), /Inspect before dispatch/);
    mode = "reconcile";
    await assert.rejects(launchPhase(options, services), /Inspect before dispatch/);
    mode = "begin";
    await checkExplorerEntry(options);
    const staleConfirmation = { ...options.confirmation!, config: { ...options.confirmation!.config, sha256: "0".repeat(64) } };
    const beforeRejectedLaunch = spawnCalls;
    await assert.rejects(launchPhase({ ...options, confirmation: staleConfirmation }, services), /confirm again/);
    assert.equal(spawnCalls, beforeRejectedLaunch);
    if (index === 0) {
      callerModel.model = "changed-model";
      await assert.rejects(launchPhase(options, services), /confirm again/);
      callerModel.model = "caller-model";
      await assert.rejects(launchPhase(options, services), /confirm again/);
      await checkExplorerEntry(options);
    }
    const readsBefore = policyReads;
    const launched = await launchPhase(options, services);
    runIds.add(launched.runId);
    assert.equal(policyReads, readsBefore + 1);
    assert.equal(events.filter(event => event.receipt_id === context.receipt_id).length, 1);
    assert.equal((await readdir(join(workflow.path, "artifacts/snapshots"))).filter(name => name === `launch-policy-${context.receipt_id}.json`).length, 1);
    assert.equal(spawnCalls, index + 1);
    await assert.rejects(launchPhase(options, services), /conflict|already exists/i);
    process.env.RESULT_DELIVERY_CONTEXT = launched.contextFile;
    process.env.MUXER_SUBAGENT_ROLE = "child";
    process.env.MUXER_SUBAGENT_RUN_ID = launched.runId;
    process.env.MUXER_SUBAGENT_DEPTH = "0";
    const worker = workers.at(-1)!;
    await assert.rejects(launchPhase(options, services), /cannot dispatch another phase/);
    await assert.rejects(authorizeWorker(source, ticket.id, String(context.receipt_id), phase === "review" ? "fix" : "review", worker.owner(), { target: async () => workflow }), /does not authorize/);
    for (const changed of [caller.owner(), { ...worker.owner(), session: "changed-session" }, { ...worker.owner(), instance: "changed-activation" }]) {
      await assert.rejects(authorizeWorker(source, ticket.id, String(context.receipt_id), phase, changed, { target: async () => workflow }), /Worker identity/);
    }
    // The actual finish run keeps surviving publication cwd even though generation verifies source identity here.
    if (phase === "finish") {
      const run = await readRun(launched.runId);
      assert.equal(run.manifest.cwd, repository);
      // Authorization's publication argument must match that execution cwd and Git repository.
      assert.equal((await execute("git", ["-C", repository, "rev-parse", "HEAD"])).stdout.trim(), commit);
    }
    const releasedBytes = await readFile(selectionPath(launched.runId, "released"));
    if (index === 0) await Bun.sleep(5_100);
    const authorized = await authorizeWorker(phase === "finish" ? repository : source, ticket.id, String(context.receipt_id), phase, worker.owner(), { target: async () => workflow });
    const retained = (authorized.outcome as Fields).worker_model_ref as string;
    assert.deepEqual(await readFile(join(directory, retained)), releasedBytes);
    if (phase === "review") await checkNestedReview(repository, worker);
    if (phase === "start" && index === 0) await checkNestedReview(repository, worker, true);
    if (phase === "finish") {
      await rename(source, source + "-preserved");
      try {
        const recovered = await authorizeWorker(repository, ticket.id, String(context.receipt_id), phase, worker.owner(), { target: async () => workflow });
        assert.deepEqual((recovered.context as Fields).source, (authorized.context as Fields).source);
      } finally { await rename(source + "-preserved", source); }
    }
    const resultContext = authorized.context as Fields, outcome = authorized.outcome as Fields;
    sessionIds.add(String((resultContext.session as Fields).session_id));
    assert.equal(resultContext.goal_run_id, "goal-run");
    assert.equal(resultContext.goal_dispatch_ref, `goal-dispatch-${label}`);
    const start = events.find(event => event.receipt_id === context.receipt_id)!;
    outcome.status = scenario.status;
    if (scenario.status === "completed") outcome.validation_results = [{ argv: ["fixture-check"], cwd: source, exit_code: 0, source_commit: commit, source_tree: tree }];
    if (phase === "review" && scenario.status === "completed") {
      const body = Buffer.from(`Reviewed commit: ${commit}\n\n## Standards\nNo findings.\n\n## Spec\nNo findings.\n`);
      const name = `review-${resultContext.receipt_id}.md`;
      await writeFile(join(workflow.path, "artifacts/reviews", name), body, { flag: "wx" });
      outcome.outputs = [{ ...artifactMetadata(`${workflow.ref}/artifacts/reviews/${name}`, body), kind: "review", media_type: "text/markdown" }];
      outcome.verdict = "SUCCESS";
      outcome.findings = [];
      outcome.review_base_commit = commit;
      outcome.changed_scope = [];
      outcome.affected_contracts = ["worktree-delegated-phase/v1"];
      outcome.integration_checks = [{ argv: ["fixture-check"] }];
    }
    if (partial) { await writeFile(join(source, "partial.txt"), label); dirty = true; }
    const result: Fields = { ...await generateReceipt(resultContext, outcome, source, workflow, start, execute, { runId: launched.runId, operationId: launched.operationId }), created_at: new Date().toISOString() };
    await writeFile(join(workflow.path, "events", `${result.receipt_id}.yaml`), Bun.YAML.stringify(result), { flag: "wx" }); events.push(result);
    const before = await readFile(launched.contextFile, "utf8");
    // Intermediate parent writes have not filled the final handoff slot.
    assert.equal(await Bun.file(launched.resultTarget.path).exists(), false);
    await deliverResult(result, launched.deliveryContext);
    assert.equal(await readFile(launched.contextFile, "utf8"), before);
    await assert.rejects(deliverResult({ ...result, status: scenario.status === "completed" ? "blocked" : "completed" }, launched.deliveryContext), /conflict/i);
    if (index === 0) {
      const expected = { provider: "fixture", model: "selected-model" };
      await worker.refresh({ session: () => worker.owner().session, model: () => ({ provider: "fixture", model: "other-model" }), resolve: () => expected });
      await assert.rejects(authorizeWorker(source, ticket.id, String(context.receipt_id), phase, worker.owner(), { target: async () => workflow }), /model selection changed/);
      await worker.refresh({ session: () => worker.owner().session, model: () => expected, resolve: () => expected });
      await assert.rejects(authorizeWorker(source, ticket.id, String(context.receipt_id), phase, worker.owner(), { target: async () => workflow }), /model selection changed/);
    }
    delete process.env.RESULT_DELIVERY_CONTEXT; delete process.env.MUXER_SUBAGENT_ROLE; delete process.env.MUXER_SUBAGENT_RUN_ID;
    const resources: ResourceObservation = { schemaVersion: "muxer-resources/v2", runId: launched.runId, observedAt: new Date().toISOString(), shutdown: "pending", processes: [{ pid: 12345, bootId: randomUUID(), startTicks: "42", command: "fixture worker", state: "running" }] };
    const handoff: HandoffServices = { inspect, target: async () => workflow, resources: async () => resources, write: async (_repository, context, outcome) => persist(context, outcome) };
    assert.deepEqual(await inspectPhaseEvidence(events.map(fields => ({ ref: String(fields.receipt_id), fields })), workflow, source, execute), []);
    tamper = true;
    await assert.rejects(validateHandoff(source, launched.deliveryContext, handoff), /differs from its authoritative/);
    tamper = false;
    observedCommit = "0".repeat(40);
    await assert.rejects(validateHandoff(source, launched.deliveryContext, handoff), /Current source differs/);
    observedCommit = commit; observedBranch = "other";
    await assert.rejects(validateHandoff(source, launched.deliveryContext, handoff), /Current source differs/);
    observedBranch = "feature"; dirty = true;
    if (!partial) await assert.rejects(validateHandoff(source, launched.deliveryContext, handoff), /Current source differs/);
    dirty = partial;
    assert.equal((await validateHandoff(source, launched.deliveryContext, handoff)).result.status, scenario.status);
    const completion = { ...resultContext, receipt_id: `${label}-complete`, event: "phase-complete", parent_receipt: result.receipt_id, session: context.session, source: { worktree: source, branch: "feature", base_branch: "main", commit, tree } };
    await assert.rejects(acceptPhase(source, launched.contextFile, completion, {}, handoff), /shutdown is not confirmed/);
    assert.equal(await Bun.file(launched.resultTarget.path + ".ack.json").exists(), false);
    await worker.close();
    resources.shutdown = "confirmed"; resources.processes[0]!.state = "stopped";
    last = await acceptPhase(source, launched.contextFile, completion, {}, handoff);
    assert.equal(last.status, scenario.status);
    if (partial) {
      assert.equal(last.source_dirty, true);
      assert.equal(last.source_commit, result.source_commit);
      assert.equal(last.source_tree, result.source_tree);
      assert.equal(last.source_branch, result.source_branch);
      assert.equal(await readFile(join(source, "partial.txt"), "utf8"), label);
      await rm(join(source, "partial.txt")); dirty = false;
    }
    assert.equal(await Bun.file(launched.resultTarget.path + ".ack.json").exists(), true);
    const diagnostics = await inspectPhaseEvidence(events.map(fields => ({ ref: String(fields.receipt_id), fields })), workflow, source, execute);
    assert.deepEqual(diagnostics, []);
    // Standard evidence cannot be removed or rebound by an otherwise valid typed result.
    for (const mutation of [{ worker_model_ref: undefined }, { operation_id: "another-operation" }, { delegation_contract: undefined }]) {
      const changed = events.map(fields => fields === result ? { ...fields, ...mutation } : fields);
      assert.ok((await inspectPhaseEvidence(changed.map(fields => ({ ref: String(fields.receipt_id), fields })), workflow, source, execute)).length > 0);
    }
    console.log(`${label}: policy captured once, start written once, worker launched once, authorization, typed result, validation, acknowledgement, closure passed`);
  }
  assert.equal(runIds.size, cases.length); assert.equal(sessionIds.size, cases.length);
  const review = { id: "review-result", ref: "events/review-result.yaml", phase: "review", status: "completed", verdict: "SUCCESS", sourceCommit: commit, sourceTree: tree, sourceBranch: "feature", baseBranch: "main", createdAt: new Date().toISOString(), outputs: [], fields: { event: "phase-result" } };
  const completedReview = { ...review, id: "review-complete", parentReceipt: review.id, verdict: undefined, fields: { event: "phase-complete" } };
  const direct = recoveryDecision(ticket, { tickets: [ticket] }, { ticketId: ticket.id, receipts: [review, completedReview], inspection: { historyValid: true, ownership: "inactive", source: { state: "available", commit, tree, branch: "feature", dirty: false }, worktrees: [], commits: [], artifacts: [{ receiptId: review.id, ref: "review.md", state: "readable", matchesSource: true }] } });
  assert.equal(direct.action, "finish");
  assert.equal(direct.mode, "begin");
  for (phase of ["submit", "finish"] as const) {
    const first = { ...review, workflowId: ticket.id, workspacePath: source, body: "", id: `${phase}-old-start`, phase, status: "started", verdict: undefined, fields: { event: "phase-start" }, createdAt: "2026-01-01T00:00:00.000Z" };
    const result = { ...first, id: `${phase}-existing-result`, parentReceipt: first.id, status: "blocked", fields: { event: "phase-result" }, createdAt: "2026-01-01T00:00:01.000Z" };
    const approval = { ...result, id: `${phase}-approval`, parentReceipt: result.id, fields: { event: "operator-approval" }, createdAt: "2026-01-01T00:00:02.000Z" };
    const workflowState = { ticketId: ticket.id, receipts: [result, first], inspection: { historyValid: true, ownership: "inactive" as const, source: { state: "available" as const, commit, tree, branch: "feature", dirty: false }, worktrees: [], commits: [], artifacts: [] } };
    const inspected: LaunchServices["inspect"] = async () => ({ schemaVersion: "worktree-inspection/v1", ticket, workflow: workflowState, decision: recoveryDecision(ticket, { tickets: [ticket] }, workflowState), blockers: [] });
    const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", workflow_id: ticket.id, ticket, receipt_id: `${phase}-recovery-start`, event: "phase-start", phase, attempt: 2, parent_receipt: result.id, source: { worktree: source, branch: "feature", base_branch: "main", commit, tree }, session: { muxer: "tern", agent: "omp", pane_id: "parent", session_id: "caller" } };
    const options: LaunchOptions = { repository, context, outcome: { recovery_authorization: "Scoped recovery approval", recovery_remaining_operations: ["observe remote; resume unpublished effects"] }, caller: caller.owner(), muxer: "tern", agent: "omp", workerVersion: "19.4.9", handoff: "Canonical fixture requirement." };
    const beforeSpawns = spawnCalls, beforePolicy = policyReads;
    await assert.rejects(launchPhase(options, { ...services, inspect: inspected }), /Inspect before dispatch: reconcile/);
    workflowState.receipts.unshift(approval);
    await assert.rejects(launchPhase(options, { ...services, inspect: inspected }), /Inspect before dispatch: reconcile/);
    assert.equal(spawnCalls, beforeSpawns); assert.equal(policyReads, beforePolicy);
    workflowState.receipts = [{ ...result, id: `${phase}-checkpoint`, fields: { event: "phase-checkpoint" } }, first];
    await assert.rejects(launchPhase({ ...options, outcome: { recovery_remaining_operations: ["resume"] } }, { ...services, inspect: inspected }), /scoped recovery approval/);
    await launchPhase(options, { ...services, inspect: inspected });
    assert.equal(spawnCalls, beforeSpawns + 1);
    await workers.at(-1)!.close();
  }
  await checkStartPreparation(directory, caller, services);
  console.log("Newest-first submit/finish results refuse duplicate workers; authorized checkpoint recovery launches once");
  process.env.MUXER_SUBAGENT_DEPTH = "2";
  await assert.rejects(authorizeWorker(source, ticket.id, "start-start", "start", caller.owner()), /assigned typed phase authorization/);
  const cli = Bun.spawnSync([join(import.meta.dir, "dispatch.ts"), "worker", "--repository", source, "--id", "T-1", "--start", "start-start", "--phase", "start", "--runtime", JSON.stringify(caller.owner()), "--phase-context", join(directory, "unauthorized.json"), "--input", join(directory, "unauthorized-outcome.json")], { stdout: "pipe", stderr: "pipe" });
  assert.notEqual(cli.exitCode, 0);
  assert.equal(await Bun.file(join(directory, "unauthorized.json")).exists(), false);
  console.log("Five distinct runs and sessions; observation/reconciliation, recursion and depth refusals passed");
} finally {
  await caller.close(); await Promise.all(workers.map(worker => worker.close()));
  await rm(directory, { recursive: true, force: true });
}
