import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = dirname(fileURLToPath(import.meta.url));
test("launcher searches branches, confirms creation, preserves prefixes, and cancels without mutation", () => {
    const temporary = mkdtempSync(join(tmpdir(), "worktree-launcher-"));
    try {
        writeFileSync(join(temporary, "launcher-model.luau"), readFileSync(join(directory, "launcher-model.luau"), "utf8"));
        // The module's final `return {}` would end the script early, so the test drops it.
        const source = readFileSync(join(directory, "launcher.luau"), "utf8").replace(/\n[^\n]*\nreturn \{\}\s*$/, "\n");
        writeFileSync(join(temporary, "model.luau"), readFileSync(join(directory, "model.luau"), "utf8"));
        const script = `
local model = require("./launcher-model")
local checkouts = { { root = "/repo", branch = "main" }, { root = "/repo.feature", branch = "feature/auth" } }
local branches = { { name = "main" }, { name = "feature/auth" }, { name = "available" }, { name = "origin/remote", remote = "origin" } }
local found = model.choices(checkouts, branches, "available", false)
assert(#found == 1 and found[1].kind == "checkout")
found = model.choices(checkouts, branches, "feature/auth", false)
assert(#found == 1 and found[1].kind == "open", "Checked-out branches must open their existing checkout")
found = model.choices(checkouts, branches, "remote", false)
assert(#found == 1 and found[1].kind == "checkout", "Exact remote branch names must not suggest creation")
local ranked = model.choices({ { root = "/remote/projects/repo", branch = "main" } }, branches, "remote", false)
assert(ranked[1].name == "origin/remote", "An exact remote branch must rank above a worktree path match")
found = model.choices(checkouts, branches, "Sidebar Search", false)
assert(#found == 3 and found[1].name == "sidebar-search" and found[2].name == "feat/sidebar-search" and found[3].name == "fix/sidebar-search")
found = model.choices(checkouts, branches, "fix/search", false)
assert(#found == 1 and found[1].name == "fix/search", "Explicit prefixes must not be doubled")
assert(#model.choices(checkouts, branches, "available", true) == 0, "Existing-only mode must not create checkouts")
assert(#model.choices(checkouts, branches, "", false) == 4, "An empty query must not offer branch creation")
assert(model.decode(model.encode("spaces / ü")) == "spaces / ü")
local definition, sent
local config = { checkouts = checkouts, branches = branches, busy = false, base = "main" }
local tern = { block = { define = function(_id, def) definition = def end }, ui = {}, json = {
    encode = function(value) sent = value; return "payload" end,
    decode = function(_value) return config end,
} }
local cx = { open = function(_self, value) sent.url = value end }
${source}
local state = definition.init(cx, { "request" }, nil)
definition.event(state, { ev = "action", act = "configure", value = "config" }, cx)
local function key(name, text) definition.key(state, { name = name, text = text, ctrl = false, alt = false, meta = false, shift = false }, cx) end
key("paste", "fix/new")
sent = nil
key("enter")
assert(state.confirm and sent == nil, "The first Enter must review creation without making a worktree")
key("escape")
assert(not state.confirm and sent == nil, "Escape must leave confirmation without creating")
key("enter")
key("enter")
assert(sent.query == "fix/new" and sent.base == "main" and string.find(sent.url, "/choose/", 1, true))
key("backspace")
assert(not state.confirm and state.query == "fix/ne", "Editing must clear creation confirmation")
key("tab")
assert(string.find(sent.url, "/base/", 1, true), "Tab must open the native base picker")
key("escape")
assert(string.find(sent.url, "/cancel/", 1, true))
definition.key(state, {name = "g", ctrl = true}, cx)
assert(string.find(sent.url, "/browse/", 1, true), "Ctrl+G must open the native Git block")
config.busy = true
sent = nil
key("enter")
assert(sent == nil, "Working state must not submit twice")
print("Passed branch search, exact and remote matches, prefixes, existing-only mode, confirmation, keyboard base selection, cancellation, and double-submit guards")
`;
        const path = join(temporary, "main.luau");
        writeFileSync(path, script);
        const result = spawnSync(process.env.LUAU_BIN || "luau", [path], { encoding: "utf8", timeout: 5000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
});
