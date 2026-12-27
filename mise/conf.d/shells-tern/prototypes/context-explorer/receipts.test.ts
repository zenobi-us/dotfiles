import { expect, test } from "bun:test";
import { projectReceipts } from "./receipts";
import type { WorkflowEvent } from "../../../devtools-agent/bundles/developer/skills/git/worktree/scripts/model";

const event = (ref: string, fields?: Record<string, unknown>, error?: string): WorkflowEvent => ({ id: ref, ref, fields, error });

test("retains malformed events, duplicate receipt ids and diagnostic-only failures", () => {
  const result = projectReceipts({
    receipts: [], events: [event("events/b", { receipt_id: "same", schemaVersion: "unknown/v99" }), event("events/a", { receipt_id: "same" }), event("events/broken", undefined, "Cannot parse YAML")], diagnostics: [
      { ref: "events/b", code: "unknown_schema", severity: "error", message: "Unsupported schema" },
      { ref: "workflow", code: "broken_graph", severity: "error", message: "Parent graph is invalid" },
    ], error: "Workflow is unavailable"
  });
  expect(result.receiptError).toContain("Workflow is unavailable");
  expect(result.receiptError).toContain("Parent graph is invalid");
  expect(result.receipts.map(row => row.ref)).toEqual(["events/a", "events/b", "events/broken"]);
  expect(result.receipts.slice(0, 2).map(row => row.id)).toEqual(["same", "same"]);
  expect(result.receipts[1]!.warning).toContain("Unsupported schema");
  expect(result.receipts[1]!.details).toContain("unknown/v99");
  expect(result.receipts[1]!.status).toBe("unavailable");
  expect(result.receipts[2]!.warning).toBe("Cannot parse YAML");
  expect(result.receipts[2]!.phase).toBe("unavailable");
  expect(result.receipts[2]!.has).toContain("warning");
});

test("sorts canonical UTC dates newest first with unknown dates last and ref ties", () => {
  const result = projectReceipts({
    receipts: [], events: [
      event("missing"), event("invalid", { created_at: "bad" }), event("rollover", { created_at: "2026-02-30T00:00:00Z" }),
      event("z", { created_at: "2026-12-26T01:02:03+02:00" }), event("a", { created_at: "2026-12-25T23:02:03Z" }),
      event("newest", { created_at: "2026-12-26T01:02:03Z" }), event("ancient", { created_at: "1960-01-01T00:00:00Z" }),
    ]
  });
  expect(result.receipts.map(row => row.ref)).toEqual(["newest", "a", "z", "ancient", "invalid", "missing", "rollover"]);
  expect(result.receipts[2]).toMatchObject({ createdAt: "2026-12-25T23:02:03.000Z", date: "2026-12-25", time: "23:02:03" });
  for (const row of result.receipts.slice(4)) expect([row.createdAt, row.date, row.time]).toEqual(["", "", ""]);
});

test("preserves completed status independently from FAILURE verdict and failed checks", () => {
  const [row] = projectReceipts({ receipts: [], events: [event("failure", { status: "completed", verdict: "FAILURE", checks: [{ name: "typecheck", exit_code: 1, message: "Type errors found" }], phase: "review", event: "phase-result", attempt: 2, agent: "omp" })] }).receipts;
  expect(row).toMatchObject({ status: "completed", verdict: "FAILURE", summary: "Failed check: Type errors found", attempt: 2, agent: "omp" });
  expect(row!.details).toContain("exit\\_code: 1");
  expect(row!.has).toContain("checks");
  expect(row!.searchText).toContain("failure");
});

test("empty checks are unavailable rather than passed; passing checks remain recorded facts", () => {
  const empty = projectReceipts({ receipts: [], events: [event("empty", { checks: [] })] }).receipts[0]!;
  expect(empty.summary).toBe("Summary unavailable");
  expect(empty.has).not.toContain("checks");
  expect(empty.details).toContain("unavailable (no recorded entries)");
  expect(empty.details).not.toContain("passed");
  const recorded = projectReceipts({ receipts: [], events: [event("checks", { checks: [{ name: "unit", exit_code: 0 }] })] }).receipts[0]!;
  expect(recorded.summary).toBe("1 check passed");
  const failedPublication = projectReceipts({ receipts: [], events: [event("publication", { validation_results: [{ name: "integration", exit_code: 2 }] })] }).receipts[0]!;
  expect(failedPublication.summary).toBe("Failed check: integration");
});

test("escapes field content and omits embedded evidence, bodies and chains", () => {
  const injection = "[click](https://evil.test)\n# injected <https://evil.test> ```";
  const [row] = projectReceipts({ receipts: [], events: [event("events/raw.yaml", { schema: "worktree-receipt/v1", summary: injection, checks: [{ command: injection }], findings: [{ message: injection }], outputs: ["artifacts/raw.json"], evidence: { ref: "evidence/run", body: "EMBEDDED EVIDENCE" }, body: "RECEIPT BODY", chain: ["ANCESTOR"], provenance: { note: injection } })] }).receipts;
  expect(row!.details).not.toContain("[click](");
  expect(row!.details).not.toContain("\n# injected");
  expect(row!.details).not.toContain("<https:");
  expect(row!.details).not.toContain("https://");
  expect(row!.details).not.toContain("```");
  expect(row!.details).not.toContain("EMBEDDED EVIDENCE");
  expect(row!.details).not.toContain("RECEIPT BODY");
  expect(row!.details).not.toContain("ANCESTOR");
  expect(row!.details).toContain("worktree\\-receipt/v1");
  expect(row!.details).toContain("evidence/run");
});

test("workflow errors and diagnostics remain independent of event presence", () => {
  expect(projectReceipts({ receipts: [], events: [], error: "History inaccessible" })).toEqual({ receipts: [], receiptError: "History inaccessible" });
  const result = projectReceipts({ receipts: [], events: [], diagnostics: [{ ref: "events/unknown", code: "warning", severity: "warning", message: "Historical source unavailable" }] });
  expect(result.receiptError).toContain("Historical source unavailable");
  expect(result.receipts).toEqual([]);
});

test("does not truncate event inventory or include large bodies in details", () => {
  const events = Array.from({ length: 1200 }, (_, index) => ({ ...event(`events/${index}`, { receipt_id: "duplicate", summary: "Recorded checkpoint" }), body: "body".repeat(1000) }));
  const result = projectReceipts({ receipts: [], events });
  expect(result.receipts.map(row => row.ref).sort()).toEqual(events.map(row => row.ref).sort());
  expect(result.receipts[0]!.details).not.toContain("bodybody");
});
