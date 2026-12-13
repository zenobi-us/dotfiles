import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectAgent, detectMuxer, sessionMetadata } from "./session-context.ts";

describe("desktop muxer detection", () => {
  test("distinguishes core terminals from the separate TUI", () => {
    expect(detectMuxer({ HC_TERMINAL_ID: "t7" })).toBe("herdr-app");
    expect(detectMuxer({ HERDR_ENV: "1" })).toBe("herdr");
    expect(detectMuxer({ HC_SESSION: "test", HC_SOCKET: "/tmp/core.sock" })).toBe("unknown-muxer");
    expect(detectMuxer({ HC_TERMINAL_ID: "" })).toBe("unknown-muxer");
  });

  test("keeps explicit nested muxer markers ahead of inherited core identity", () => {
    expect(detectMuxer({ HC_TERMINAL_ID: "t7", TMUX: "/tmp/tmux" })).toBe("tmux");
    expect(detectMuxer({ HC_TERMINAL_ID: "t7", ZELLIJ: "1" })).toBe("zellij");
    expect(detectMuxer({ HC_TERMINAL_ID: "t7", HERDR_ENV: "1" })).toBe("herdr");
  });
});

describe("Tern muxer detection", () => {
  test("uses an explicit caller pane ahead of inherited core identity", () => {
    expect(detectMuxer({ TERN_PANE: "4294967305" })).toBe("tern");
    expect(detectMuxer({ TERN_PANE: "4294967305", HC_TERMINAL_ID: "t7" })).toBe("tern");
  });

  test("does not infer a caller pane from window or daemon hints", () => {
    expect(detectMuxer({ TERM_PROGRAM: "tern" })).toBe("unknown-muxer");
    expect(detectMuxer({ TERN_PANE: "" })).toBe("unknown-muxer");
    expect(detectMuxer({ TERN_WINDOW_KEY: "" })).toBe("unknown-muxer");
    expect(detectMuxer({ TERN_WINDOW_KEY: "window" })).toBe("unknown-muxer");
    expect(detectMuxer({ TERN_DAEMON_SOCKET: "/tmp/tern.sock" })).toBe("unknown-muxer");
    expect(detectMuxer({
      TERN_PANE: "", TERN_WINDOW_KEY: "", TERN_DAEMON_SOCKET: "/tmp/tern.sock", HC_TERMINAL_ID: "t7",
    })).toBe("herdr-app");
  });

  test.each([
    ["HERDR_ENV", "1", "herdr"],
    ["ZELLIJ", "1", "zellij"],
    ["TMUX", "/tmp/tmux", "tmux"],
  ] as const)("keeps nested %s ahead of an inherited Tern pane", (marker, value, expected) => {
    expect(detectMuxer({
      TERN_PANE: "4294967305", HC_TERMINAL_ID: "t7", [marker]: value,
    })).toBe(expected);
  });
});

describe("agent detection", () => {
  test("detects each agent from its marker", () => {
    expect(detectAgent(undefined, { OMPCODE: "1" })).toBe("omp");
    expect(detectAgent(undefined, { PI_CODING_AGENT: "true" })).toBe("pi");
    expect(detectAgent(undefined, { AI_AGENT: "pi" })).toBe("pi");
    expect(detectAgent(undefined, { AGENT: "zot" })).toBe("zot");
    expect(detectAgent(undefined, { AGENT: "codex" })).toBe("codex");
    expect(detectAgent(undefined, { CLAUDECODE: "1" })).toBe("claude");
  });

  test("uses the requested priority when agent markers overlap", () => {
    expect(detectAgent(undefined, {
      OMPCODE: "1",
      PI_CODING_AGENT: "true",
      AGENT: "zot",
      CLAUDECODE: "1",
    })).toBe("omp");
    expect(detectAgent(undefined, {
      PI_CODING_AGENT: "true",
      AGENT: "zot",
      CLAUDECODE: "1",
    })).toBe("pi");
    expect(detectAgent(undefined, {
      AGENT: "zot",
      CLAUDECODE: "1",
    })).toBe("zot");
    expect(detectAgent(undefined, {
      AGENT: "codex",
      CLAUDECODE: "1",
    })).toBe("codex");
  });

  test("uses explicit caller identity over conflicting environment markers", () => {
    expect(detectAgent("omp", {
      CLAUDECODE: "1",
      PI_CODING_AGENT: "true",
    })).toBe("omp");
  });

  test("returns unknown when no marker identifies an agent", () => {
    expect(detectAgent(undefined, {})).toBe("unknown-agent");
  });
});

describe("explicit session delivery metadata", () => {
  const saved = { ...process.env };
  let directory: string | undefined;

  afterEach(() => {
    for (const key of ["RESULT_DELIVERY_CONTEXT", "MUXER_SUBAGENT_RUN_ID", "MUXER_SUBAGENT_PARENT_RUN_ID", "MUXER_SUBAGENT_ROLE", "MUXER_SUBAGENT_DEPTH"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    if (directory) rmSync(directory, { recursive: true, force: true });
    directory = undefined;
  });

  test("reads assigned context identities without inferring role from depth", () => {
    directory = mkdtempSync(join(tmpdir(), "muxer-session-test-"));
    const contextFile = join(directory, "context.json");
    writeFileSync(contextFile, JSON.stringify({
      schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference",
      runId: "assigned-run", operationId: "assigned-operation",
      target: { path: join(directory, "result.json"), ref: "artifact://assigned", schema: "test-result/v1" },
    }));
    process.env.RESULT_DELIVERY_CONTEXT = contextFile;
    process.env.MUXER_SUBAGENT_DEPTH = "2";
    delete process.env.MUXER_SUBAGENT_RUN_ID;
    delete process.env.MUXER_SUBAGENT_ROLE;
    process.env.MUXER_SUBAGENT_PARENT_RUN_ID = "parent";
    expect(sessionMetadata()).toMatchObject({
      role: "unspecified", runId: "assigned-run", operationId: "assigned-operation", parentRunId: "parent", contextFile,
    });
    process.env.MUXER_SUBAGENT_ROLE = "child";
    process.env.MUXER_SUBAGENT_RUN_ID = "muxer-run";
    expect(sessionMetadata()).toMatchObject({ role: "child", runId: "muxer-run" });
  });

  test("rejects relative and invalid explicit context instead of silently downgrading", () => {
    process.env.RESULT_DELIVERY_CONTEXT = "context.json";
    expect(() => sessionMetadata()).toThrow("absolute");
    directory = mkdtempSync(join(tmpdir(), "muxer-session-test-"));
    const contextFile = join(directory, "context.json");
    writeFileSync(contextFile, '{"schema":"not-delivery"}');
    process.env.RESULT_DELIVERY_CONTEXT = contextFile;
    expect(() => sessionMetadata()).toThrow();
  });
});
