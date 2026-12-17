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
        writeFileSync(join(temporary, "host-messages.luau"), readFileSync(join(directory, "host-messages.luau"), "utf8"));
        // The module's final `return {}` would end the script early, so the test drops it.
        const source = readFileSync(join(directory, "launcher.luau"), "utf8").replace(/\n[^\n]*\nreturn \{\}\s*$/, "\n");
        writeFileSync(join(temporary, "model.luau"), readFileSync(join(directory, "model.luau"), "utf8"));
        const nativeSource = readFileSync(join(directory, "block.luau"), "utf8");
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
    decode = function(_value) return { act = "configure", data = config } end,
    array = function(value) return value end,
} }
local cx = { open = function(_self, value) sent.url = value end }
${source}
local state = definition.init(cx, { "request" }, nil)
definition.key(state, { name = "paste", text = "~worktree:configure-frame" }, cx)
assert(state.config.busy, "An incomplete configuration frame must not change the launcher")
definition.key(state, { name = "enter" }, cx)
assert(state.config == config and state.base == "main", "A complete host frame must configure the native launcher")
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
local nativeProgram = (function()
${nativeSource}
end)()
config.busy = false
local nodes = {}
local ui = {}
function ui.el(id, parent, tag) nodes[id] = { parent = parent, tag = tag, attrs = {} } end
function ui.text(id, value) nodes[id].text = value end
function ui.classes(id, value) nodes[id].class = value end
function ui.field(id, value) nodes[id].value = value end
function ui.attr(id, key, value) nodes[id].attrs[key] = value end
function ui.unset(id, key) nodes[id].attrs[key] = nil end
function ui.bind(_id, _name) end
function ui.shortcut(_id, _chord, _action) end
function ui.focus(id) assert(id == "search") end
function ui.scroll_into_view(id) assert(nodes[id]) end
function ui.remove(id) nodes[id] = nil end
function ui.send(_id, ev, value) definition.event(state, { ev = ev, value = value }, cx) end
nativeProgram.mount(ui, definition.model(state))
nativeProgram.event(ui, { key = "search", ev = "input", value = "fix/native" })
nativeProgram.update(ui, definition.model(state))
assert(state.query == "fix/native" and nodes.search.value == "fix/native" and nodes.choice1name.text == "Create fix/native",
    "Native input must update host-owned search and its choices")
sent = nil
nativeProgram.event(ui, { key = "launcher", ev = "shortcut", value = "accept" })
assert(state.confirm and sent == nil, "Native Enter must review creation before sending a command")
nativeProgram.update(ui, definition.model(state))
assert(nodes.accept.text == "Create worktree and session")
nativeProgram.event(ui, { key = "launcher", ev = "shortcut", value = "cancel" })
assert(not state.confirm and sent == nil, "Escape must leave native confirmation without a mutation")
nativeProgram.event(ui, { key = "choice1", ev = "click", value = "" })
assert(state.confirm and sent == nil, "A new-branch row press must also require review")
nativeProgram.event(ui, { key = "accept", ev = "click", value = "" })
assert(sent.query == "fix/native" and string.find(sent.url, "/choose/", 1, true), "Native confirmation must preserve the selected branch")
nativeProgram.event(ui, { key = "base", ev = "click", value = "" })
assert(string.find(sent.url, "/base/", 1, true), "The native base control must reach the window")
config.busy, config.loading = true, true
nativeProgram.update(ui, definition.model(state))
assert(nodes.accept.attrs.disabled and not nodes.cancel.attrs.disabled, "Loading must block submission but allow cancellation")
nativeProgram.event(ui, { key = "cancel", ev = "click", value = "" })
assert(string.find(sent.url, "/cancel/", 1, true))
nodes = {}
nativeProgram.mount(ui, { kind = "worker", requests = 7 })
assert(string.find(nodes.requests.text, "Requests: 7", 1, true), "The parked worker must expose its real request count")
print("Passed native launcher search, selection, review, confirmation, base selection, loading cancellation and worker status")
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
