#!/usr/bin/env -S mise x -- bun --install=fallback
// Explicit record checks and reviewed, repository-scoped Local Markdown migrations.
import { promises as fs } from "node:fs";
import path from "node:path";
import { applyMigration, checkMigration, checkRecord, describePlanRecords, planMigration, updateRecord, upgradeRecords, writePlanOutput, type MigrationPlan, type Selector } from "./record-migration.ts";
import { RESULT_SCHEMA } from "./record-schema.ts";
import { assertTrackerResult } from "./validate-result.ts";
import { deliverResult, loadDeliveryContext, type DeliveryContext } from "../../../../agent-core/skills/result-delivery/scripts/delivery.ts";
import { ideaOperation } from "./ideas.ts";
import { explorationOperation } from "./explorations.ts";
import { coverageOperation } from "./coverage.ts";
import { destinationOperation } from "./destinations.ts";

const help = `Usage:
  records.ts coverage <write|propose|confirm|status> --repository <absolute-path> --request <coverage-request.json>
  records.ts correction <propose|apply> --repository <absolute-path> --idea <id> --request <correction-request.json>
  records.ts destination <create|update|batch|read> --repository <absolute-path> --request <destination-request.json>
  records.ts list --repository <absolute-path> --ideas [--status open|done|archived|all]
  records.ts exploration prepare --repository <absolute-path> --request <selection-request.json>
  records.ts exploration persist --repository <absolute-path> --request <research-request.json>
  records.ts exploration read --repository <absolute-path> --request <record-selector.json>
  records.ts exploration attach --repository <absolute-path> --request <record-selector.json>
  records.ts exploration resolve --repository <absolute-path> --request <confirmed-grilling-selector.json>
  records.ts exploration status --repository <absolute-path> --request <idea-selector.json>
  records.ts create --repository <absolute-path> --idea <id> --request <record.json>
  records.ts read --repository <absolute-path> --idea <id>
  records.ts list --repository <absolute-path> --ideas
  records.ts update --repository <absolute-path> --idea <id> --request <approved-update.json>
  records.ts check --repository <absolute-path> --idea <id>
  records.ts check --repository <absolute-path> (--ticket <id> | --initiative <id>)
  records.ts update --repository <absolute-path> (--ticket <id> | --initiative <id>) --request <request.json>
  records.ts upgrade --repository <absolute-path> --artifacts <paths.json>
  records.ts migrate plan --repository <absolute-path> (--ticket <id> | --spec-ticket <id> | --initiative-spec <id>) [--output <plan.json>]
  records.ts migrate apply --repository <absolute-path> --plan <plan.json> --acknowledge-writer-safety
  records.ts migrate check --repository <absolute-path> --migration <id>

Selectors name the operation, never infer record kind from filenames:
  --ticket          Stamp one unversioned ticket as tracker-ticket/v2.
  --spec-ticket     Move one explicitly selected legacy spec ticket to an initiative index;
                    keep its id (including -spec), children, status and dependencies.
  --initiative-spec Consolidate one initiative's spec.md into index.md. Refuse any existing index.
                    Both initiative conversions require frontmatter id/title; id must match the selector.
                    No filename or heading metadata is inferred. All legacy children gain tracker-ticket/v2;
                    existing child IDs, parents, status, blockers and custom content are preserved.

Update requests use {"fields":{"title":"...","work_status":"...","triage":"..."}}.
Only these nonempty string fields can change; initiative updates accept title only.
Update upgrades supported records before the authorized single-record mutation.
Upgrade takes an explicit nonempty JSON array of absolute canonical ticket/index paths.
Each bulk item commits independently; partial and failed outcomes exit nonzero.
Neither operation changes IDs, membership, direct blockers, or immutable migration history.
Plan is read-only unless --output is supplied. Output must be outside all resolved tracker
and workflow collections and must not already exist. Without --output the JSON result includes the plan;
apply requires a saved plan object, not the result envelope. With --output the file is that object.
All operation results use schemaVersion tracker-result/v2. IDs and roots come from shared-context resolution.
Optional --shared-context-base <absolute-path> selects the shared-context base explicitly.
Delivery: --format human|json selects presentation (default: json for this CLI).
--deliver binds this operation to RESULT_DELIVERY_CONTEXT; --delivery-context <absolute-file> also binds it.
Intermediate commands do not consume an inherited final-result handoff.
A required artifact handoff cannot be removed by --format. Delivery does not commit or push.

Apply requires an explicit saved plan and --acknowledge-writer-safety. This flag asserts that
the caller coordinated all writers. There is NO automated muxer/agent liveness check. The local
CLI lock cannot prevent edits by other tools. Stale snapshots, changed roots, unknown schemas,
existing destinations, executable spec history and unsafe paths block mutation. Failures trigger
guarded rollback where possible; inspect append-only recovery events before further work.

Only apply creates workflow migration-<id>/artifacts/snapshots/migration-plan.json and
append-only events/<sequence>-migration.json. Events/reviews/history are never rewritten.
Retained v1 plans and events are read without rewriting bytes. Already-applied v1 plans can be checked
or applied idempotently. Unapplied v1 plans require a newly reviewed v2 plan before record writes.
References are repaired within resolved live tracker collections only. Review ordinary repository
docs and external references manually; coverage is not a repository-wide link audit.
No automatic commit or push. Commit and publish every affected Git store and the workflow,
then repeat migrate check. Incomplete recovery/publication blocks further migration work.
`;

function takeOperation(argv: string[]): string {
  const command = argv.shift() ?? "check";
  return ["migrate", "exploration", "coverage", "destination", "correction"].includes(command)
    ? `${command} ${argv.shift() ?? ""}`.trim()
    : command;
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  if (!argv.length || argv.includes("--help") || argv.includes("-h")) { console.log(help); return; }
  const operation = takeOperation(argv);
  const values: Record<string, string> = {};
  let acknowledged = false;
  let deliver = false;
  const allowed: Record<string, true> = { repository: true, idea: true, ticket: true, initiative: true, "spec-ticket": true, "initiative-spec": true, output: true, plan: true, migration: true, request: true, artifacts: true, "shared-context-base": true, format: true, "delivery-context": true, status: true };
  while (argv.length) {
    const argument = argv.shift()!;
    if (argument === "--ideas") {
      if (values.ideas) throw new Error("--ideas was supplied more than once");
      values.ideas = "true";
      continue;
    }
    if (argument === "--acknowledge-writer-safety") {
      if (acknowledged) throw new Error("Writer-safety acknowledgement was supplied more than once");
      acknowledged = true;
      continue;
    }
    if (argument === "--deliver") {
      if (deliver) throw new Error("--deliver was supplied more than once");
      deliver = true;
      continue;
    }
    const key = argument.slice(2);
    if (!argument.startsWith("--") || !allowed[key] || values[key] !== undefined) throw new Error("Unknown or repeated argument; use --help");
    const value = argv.shift();
    if (!value || value.startsWith("--")) throw new Error(`--${key} requires a value`);
    values[key] = value;
  }
  if (!values.repository || !path.isAbsolute(values.repository)) throw new Error("Pass an explicit absolute --repository path");
  if (values["shared-context-base"] && !path.isAbsolute(values["shared-context-base"])) throw new Error("--shared-context-base must be absolute");
  const options = { repository: values.repository, sharedContextBase: values["shared-context-base"] };
  const permitted: Record<string, string[]> = {
    create: ["idea", "request"], read: ["idea"], list: ["ideas", "status"],
    "correction propose": ["idea", "request"], "correction apply": ["idea", "request"],
    "coverage write": ["request"], "coverage propose": ["request"], "coverage confirm": ["request"], "coverage status": ["request"],
    "destination create": ["request"], "destination update": ["request"], "destination batch": ["request"], "destination read": ["request"],
    "exploration prepare": ["request"], "exploration persist": ["request"], "exploration read": ["request"], "exploration attach": ["request"], "exploration resolve": ["request"], "exploration status": ["request"],
    check: ["ticket", "initiative", "idea"], update: ["ticket", "initiative", "idea", "request"], upgrade: ["artifacts"], "migrate plan": ["ticket", "spec-ticket", "initiative-spec", "output"],
    "migrate apply": ["plan"], "migrate check": ["migration"],
  };
  if (!permitted[operation]) throw new Error("Unknown command; use --help");
  for (const key of Object.keys(values)) if (!["repository", "shared-context-base", "format", "delivery-context", ...permitted[operation]!].includes(key)) throw new Error(`--${key} is not valid for this command`);
  if (acknowledged && operation !== "migrate apply") throw new Error("Writer-safety acknowledgement is only valid for migrate apply");
  if (["create", "read", "list"].includes(operation) && !values.idea && !values.ideas) throw new Error("Select --idea <id>, or --ideas for list");
  const delivery = await recordDeliveryContext(values["delivery-context"], values.format, deliver);
  let result: Record<string, unknown>;
  if (operation.startsWith("coverage ") || operation.startsWith("destination ")) {
    if (!values.request) throw new Error("Supply --request <request.json>");
    const request = JSON.parse(await fs.readFile(values.request, "utf8"));
    const [family, action] = operation.split(" ");
    result = family === "coverage" ? await coverageOperation(options, action!, request) : await destinationOperation(options, action!, request);
  } else if (operation.startsWith("exploration ")) {
    if (!values.request) throw new Error("Exploration operations require --request <request.json>");
    result = await explorationOperation(options, operation.slice(12), JSON.parse(await fs.readFile(values.request, "utf8")));
  } else if (operation.startsWith("correction ")) {
    if (!values.idea || !values.request) throw new Error("Select --idea and --request for the correction");
    result = await ideaOperation(options, operation === "correction propose" ? "propose-correction" : "correct", values.idea, JSON.parse(await fs.readFile(values.request, "utf8")));
  } else if (values.idea || values.ideas) {
    if (values.ticket || values.initiative) throw new Error("Select only one record kind");
    result = await ideaOperation(options, operation, values.idea, operation === "list" ? { status: values.status ?? "open" } : values.request ? JSON.parse(await fs.readFile(values.request, "utf8")) : undefined);
  } else if (operation === "check" || operation === "update") {
    const selection = ["ticket", "initiative"].filter((kind) => values[kind]);
    if (selection.length !== 1) throw new Error("Check and update require exactly one --ticket or --initiative selector");
    const kind = selection[0] as "ticket" | "initiative";
    if (operation === "update") {
      if (!values.request) throw new Error("Update requires --request <request.json>");
      result = await updateRecord(options, kind, values[kind]!, JSON.parse(await fs.readFile(values.request, "utf8")));
    } else result = await checkRecord(options, kind, values[kind]!);
  } else if (operation === "upgrade") {
    if (!values.artifacts) throw new Error("Upgrade requires --artifacts <paths.json>");
    result = await upgradeRecords(options, JSON.parse(await fs.readFile(values.artifacts, "utf8")));
  } else if (operation === "migrate plan") {
    const selection = ["ticket", "spec-ticket", "initiative-spec"].filter((kind) => values[kind]);
    if (selection.length !== 1) throw new Error("Migration plan requires exactly one explicit record selector");
    const kind = selection[0] as Selector["kind"];
    const plan = await planMigration(options, { kind, id: values[kind]! });
    if (values.output) await writePlanOutput(options, plan, values.output);
    result = { schemaVersion: RESULT_SCHEMA, operation, ok: plan.conflicts.length === 0, migration: plan.id, ...describePlanRecords(plan), changes: null, validation: { status: plan.conflicts.length ? "conflict" : "planned", details: [...plan.validation, ...plan.conflicts] }, publication: null, plan, ...(values.output ? { planFile: path.resolve(values.output) } : {}) };
  } else if (operation === "migrate apply") {
    if (!values.plan) throw new Error("Migration apply requires --plan <saved-plan.json>");
    const plan = JSON.parse(await fs.readFile(values.plan, "utf8")) as MigrationPlan;
    const applied = await applyMigration(options, plan, acknowledged);
    result = { ...applied, operation, changes: applied.idempotent ? null : { fields: Object.fromEntries(plan.changes.map((entry) => [entry.newRef, { old_ref: entry.oldRef, new_ref: entry.newRef, before_hash: entry.beforeHash, after_hash: entry.afterHash }])), dependency_edges_added: [], dependency_edges_removed: [] } };
  } else {
    if (!values.migration) throw new Error("Migration check requires --migration <id>");
    result = await checkMigration(options, values.migration);
  }
  const envelope = { schemaVersion: RESULT_SCHEMA, operation, backend: "local-markdown", initiatives: [], tickets: [], changes: null, validation: { status: "passed", details: [] }, publication: null, rendered: null, ...result };
  await outputRecordResult(envelope, delivery);
  if (result.ok === false) process.exitCode = 1;
}

async function recordDeliveryContext(file?: string, format?: string, bind = false): Promise<DeliveryContext> {
  if (format !== undefined && format !== "human" && format !== "json") throw new Error("--format must be human or json");
  if (bind && !file && !process.env.RESULT_DELIVERY_CONTEXT) throw new Error("--deliver requires a delivery context");
  const context: DeliveryContext = file || bind
    ? await loadDeliveryContext(file)
    : { schemaVersion: "result-delivery/v2", kind: "context", audience: "machine", mode: "json" };
  if (context.mode === "artifact-reference") {
    if (context.target?.schema !== RESULT_SCHEMA) throw new Error("The delivery target must expect tracker-result/v2");
    return context;
  }
  const mode = format ?? context.mode;
  return { ...context, audience: mode === "human" ? "human" : "machine", mode };
}

async function outputRecordResult(result: Record<string, unknown>, context: DeliveryContext): Promise<void> {
  try {
    assertTrackerResult(result);
    console.log(await deliverResult(result, context));
  } catch {
    // Preserve the operation outcome if its side effects preceded a failed handoff.
    console.error("Result validation or delivery failed. Recovery JSON follows on stdout. Inspect existing state; do not repeat the operation.");
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch(async (error: unknown) => {
    const argv = process.argv.slice(2);
    const operation = takeOperation(argv);
    const message = error instanceof Error ? error.message : String(error);
    const failure = { schemaVersion: RESULT_SCHEMA, operation, backend: null, ok: false, initiatives: [], tickets: [], changes: null, validation: { status: "failed", details: [message] }, publication: null, rendered: null, error: message };
    try {
      const contextIndex = argv.indexOf("--delivery-context");
      const formatIndex = argv.indexOf("--format");
      await outputRecordResult(failure, await recordDeliveryContext(contextIndex < 0 ? undefined : argv[contextIndex + 1], formatIndex < 0 ? undefined : argv[formatIndex + 1], argv.includes("--deliver")));
    } catch {
      console.error("The operation did not complete. Its delivery context is invalid; inspect the result before retrying.");
      console.log(JSON.stringify(failure, null, 2));
    }
    process.exitCode = 1;
  });
}
