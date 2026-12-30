import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recommendation, ticketRelativePath } from "./next-action";
import type { RecoveryDecision } from "../../../devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery";

test("ticket containment resolves aliases without accepting outside or missing files", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "tern-next-action-"));
  try {
    const root = join(temporary, "tickets");
    const alias = join(temporary, "tickets-alias");
    const file = join(root, "nested", "task.md");
    const outside = join(temporary, "outside.md");
    await mkdir(join(root, "nested"), { recursive: true });
    await writeFile(file, "---\nid: task\n---\n");
    await writeFile(outside, "---\nid: outside\n---\n");
    await symlink(root, alias, "dir");
    await symlink(outside, join(root, "escape.md"), "file");

    expect(await ticketRelativePath(root, file)).toBe("nested/task.md");
    expect(await ticketRelativePath(alias, file)).toBe("nested/task.md");
    expect(await ticketRelativePath(root, join(alias, "nested", "task.md"))).toBe("nested/task.md");
    await expect(ticketRelativePath(root, outside)).rejects.toThrow("outside the configured ticket collection");
    await expect(ticketRelativePath(root, join(root, "escape.md"))).rejects.toThrow("outside the configured ticket collection");
    await expect(ticketRelativePath(root, join(root, "missing.md"))).rejects.toMatchObject({ code: "ENOENT" });
    await expect(ticketRelativePath(join(temporary, "missing"), file)).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

const ticket = { kind: "TASK", id: "context-drawer", path: "/project/tracker/tickets/context-drawer.md" };
const decision = (mode: RecoveryDecision["mode"], action?: RecoveryDecision["action"]): RecoveryDecision => ({
  mode, action, label: "Next phase", reason: "Canonical workflow inspection", requiredApproval: false, inputs: [],
});

test("ticket commands follow the inspected phase rather than ticket status", () => {
  for (const action of ["start", "review", "fix", "submit", "finish"] as const) {
    expect(recommendation(ticket, decision("begin", action))).toEqual({ command: `/skill:worktree ${action} context-drawer`, reason: "Canonical workflow inspection" });
  }
});

test("blocked, observed and completed workflows do not offer an executable command", () => {
  for (const mode of ["blocked", "observe", "complete"] as const) {
    expect(recommendation(ticket, decision(mode, "start")).command).toBeUndefined();
  }
  expect(recommendation(ticket, decision("blocked")).reason).toBe("Canonical workflow inspection");
  expect(recommendation(ticket, decision("begin")).command).toBeUndefined();
});

test("recovery commands preserve the inspector's phase", () => {
  for (const mode of ["retry", "reconcile", "takeover"] as const) {
    expect(recommendation(ticket, decision(mode, "fix")).command).toBe("/skill:worktree fix context-drawer");
  }
});

test("tickets cannot fall back to an invented next phase", () => {
  expect(() => recommendation(ticket)).toThrow("Ticket inspection did not return a decision.");
});

test("non-ticket records use their owning skills without inspecting workflows", () => {
  expect(recommendation({ ...ticket, kind: "IDEA" }).command).toBe("/skill:grilling idea context-drawer");
  expect(recommendation({ ...ticket, kind: "INIT" }).command).toBe("/skill:worktree goal context-drawer");
  expect(recommendation({ ...ticket, kind: "RESEARCH" }).command).toBe(`/skill:research review ${ticket.path}`);
  expect(recommendation({ ...ticket, kind: "ADR" }).command).toBe(`/skill:domain-modeling review ${ticket.path}`);
  expect(recommendation({ ...ticket, kind: "UNKNOWN" }).command).toBeUndefined();
  expect(recommendation({ ...ticket, kind: "IDEA" }).receipts).toBeUndefined();
});
