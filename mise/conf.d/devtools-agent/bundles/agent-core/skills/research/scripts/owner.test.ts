// Regression checks exercise the installed CLI because Bun test does not auto-install versioned imports.
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("records.ts", import.meta.url));
const fixture = `---
schemaVersion: structured-research-record/v2
research:
  sources:
    - id: first
      url: https://example.invalid/primary
      accessDate: "2026-12-05"
      sourceType: official
      publisher: Source publisher
  claims:
    - id: result
      statement: Authored statement
      confidence: HIGH # authored comment
      sources: [first]
      contradictions: None known
      explanation: Independence was manually assessed
extensions:
  publisher: Spoofed publisher
  huge: 900719925474099312345
  custom: "évidence"
---
## Thinking
Reasoning
## Research
Authored citation https://example.invalid/primary
## Verification
Original verification
## Insights
Original conclusion
## Summary
Original summary
`;
const request = { schemaVersion: "research-synthesis-request/v1", insights: "New conclusion", summary: "New summary", reason: "Shared upstream data", confidence: [{ claim: "result", level: "LOW" }] };
function isolated(run: (directory: string, artifact: string, requestPath: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), "research-regression-"));
  const artifact = join(directory, "research-hash-parent-child.md");
  const requestPath = join(directory, "request.json");
  writeFileSync(artifact, fixture.replaceAll("\n", "\r\n"));
  writeFileSync(requestPath, JSON.stringify(request));
  try { run(directory, artifact, requestPath); } finally { rmSync(directory, { recursive: true }); }
}
function command(...args: string[]) {
  return Bun.spawnSync([cli, ...args], { cwd: tmpdir(), stdout: "pipe", stderr: "pipe" });
}

test("synthesis retains evidence, extension lexemes, CRLF offsets and previous conclusions", () => isolated((_directory, artifact, requestPath) => {
  const result = command("synthesize", "--artifact", artifact, "--request", requestPath);
  expect(new TextDecoder().decode(result.stderr)).toBe("");
  expect(result.exitCode).toBe(0);
  const persisted = readFileSync(artifact, "utf8");
  expect(persisted).toContain('confidence: "LOW" # authored comment\r\n');
  expect(persisted).toContain('publisher: Source publisher\r\n');
  expect(persisted).toContain('publisher: Spoofed publisher\r\n  huge: 900719925474099312345\r\n  custom: "évidence"');
  expect(persisted).toContain('Original conclusion\r\n\nNew conclusion');
  expect(persisted).toContain('Original summary\r\n\nNew summary');
  expect(persisted).toContain('"from":"HIGH","to":"LOW"');
  expect(persisted).toContain('Shared upstream data');
  const loaded = command("load", "--artifact", artifact);
  expect(loaded.exitCode).toBe(0);
  expect(Buffer.from(loaded.stdout)).toEqual(readFileSync(artifact));
}));

test("unknown, malformed and conflicting explicit identities refuse writes", () => isolated((_directory, artifact, requestPath) => {
  for (const identity of ['schemaVersion: future-research/v9', 'schemaVersion: null', 'schema: structured-research-record/v1\nschemaVersion: structured-research-record/v2']) {
    writeFileSync(artifact, fixture.replace('schemaVersion: structured-research-record/v2', identity));
    const before = readFileSync(artifact);
    expect(command("load", "--artifact", artifact).exitCode).not.toBe(0);
    expect(command("synthesize", "--artifact", artifact, "--request", requestPath).exitCode).not.toBe(0);
    expect(readFileSync(artifact)).toEqual(before);
  }
}));

test("invalid synthesis requests preserve retained output", () => isolated((_directory, artifact, requestPath) => {
  for (const invalid of [{ ...request, sources: [] }, { ...request, confidence: [{ claim: "missing", level: "HIGH" }] }, { ...request, insights: "## Research\nReplacement evidence" }]) {
    writeFileSync(requestPath, JSON.stringify(invalid));
    const before = readFileSync(artifact);
    expect(command("synthesize", "--artifact", artifact, "--request", requestPath).exitCode).not.toBe(0);
    expect(readFileSync(artifact)).toEqual(before);
  }
}));

test("unresolved citations and invalid calendar dates refuse creation", () => isolated((directory, artifact) => {
  const candidate = join(directory, "candidate.md");
  for (const invalid of [fixture.replace('sources: [first]', 'sources: [missing]'), fixture.replace('2026-12-05', '2026-02-30')]) {
    writeFileSync(candidate, invalid);
    const retained = readFileSync(artifact);
    expect(command("create", "--artifact", artifact, "--input", candidate).exitCode).not.toBe(0);
    expect(readFileSync(artifact)).toEqual(retained);
    expect(readFileSync(candidate, "utf8")).toBe(invalid);
  }
}));
