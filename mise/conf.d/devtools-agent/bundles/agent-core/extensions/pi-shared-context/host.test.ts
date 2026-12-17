import { expect, test } from "bun:test";
import { ProjectFilter, matchesKey, viewport } from "./host";

test("navigation decodes legacy and Kitty keys without accepting key releases", () => {
  for (const [raw, chord] of [["\x1b[A", "up"], ["\x1b[Z", "shift+tab"], ["\r", "enter"], ["\x1b", "escape"], ["\x1b[5~", "pageUp"], ["\x1b[6~", "pageDown"], ["\x1b[13u", "return"]]) {
    expect(matchesKey(raw!, chord!)).toBe(true);
  }
  expect(matchesKey("\x1b[97;1:3u", "a")).toBe(false);
  expect(matchesKey("\x1b[97;1:1u", "a")).toBe(true);
  expect(matchesKey("\x1b[B", "up")).toBe(false);
});

test("project filtering edits at the cursor and clears with Ctrl+U", () => {
  const input = new ProjectFilter();
  for (const text of ["a", "b", "c"]) input.handleInput(text);
  input.handleInput("\x1b[D");
  input.handleInput("\x7f");
  input.handleInput("X");
  expect(input.getValue()).toBe("aXc");
  input.handleInput("\x05");
  input.handleInput("\x15");
  expect(input.getValue()).toBe("");
  input.handleInput("\x1b[200~project 界\x1b[201~");
  expect(input.getValue()).toBe("project 界");
  input.setValue("");
  expect(input.getValue()).toBe("");
});

test("native and Pi viewports follow live resizing", () => {
  const dimensions = { columns: 120, rows: 40 };
  expect(viewport({ size: () => dimensions })).toBe(dimensions);
  dimensions.rows = 24;
  expect(viewport({ size: () => dimensions }).rows).toBe(24);
  expect(viewport({ terminal: dimensions })).toBe(dimensions);
});

for (const version of ["19.4.9", "19.7.0"]) {
  test(`native ${version} public capabilities select native UI without Pi-only imports`, async () => {
    const script = `
      import { mock } from "bun:test";
      mock.module("@earendil-works/pi-coding-agent", () => ({ VERSION: ${JSON.stringify(version)}, settings: {} }));
      mock.module("@earendil-works/pi-tui", () => ({ Input: class { constructor() { throw new Error("Native host loaded Pi-only UI"); } } }));
      const { ProjectFilter, visibleWidth, matchesKey } = await import(${JSON.stringify(new URL("./host.ts", import.meta.url).href)});
      const filter = new ProjectFilter();
      filter.setValue("a👩‍💻");
      filter.handleInput("\\x7f");
      console.log(JSON.stringify({ value: filter.getValue(), columns: visibleWidth("界"), paged: matchesKey("\\x1b[5~", "pageUp") }));
    `;
    const child = Bun.spawn([process.execPath, "--eval", script], { stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, status] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    expect(status, stderr).toBe(0);
    expect(JSON.parse(stdout)).toEqual({ value: "a", columns: 2, paged: true });
  });
}
