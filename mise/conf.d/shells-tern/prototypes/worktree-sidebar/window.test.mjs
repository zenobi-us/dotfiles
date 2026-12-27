import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = dirname(fileURLToPath(import.meta.url));
const prelude = String.raw`
local commands, handlers, timers, values, stored = {}, {}, {}, {}, {}
local clock, mounts, unmounts, updates = 0, 0, 0, 0
local panel, program, surface, popup
local focus, switched, currentHost = 1, nil, 0
local closed, opened, events, notices, moves, workerChannels = {}, {}, {}, {}, {}, {}
local panes = {
    [1] = { pane = 1, tab = 11, kind = "terminal", program = "sh", title = "Shell", cwd = "/repo/src" },
    [2] = { pane = 2, tab = 22, kind = "terminal", program = "sh", title = "Shell", cwd = "/clone" },
}
local hostPanes = { [0] = { 1, 2 }, [1] = {} }
local agents = { { pane = 1, state = "waiting_input" }, { pane = 2, state = "working" } }
local function encode(value)
    if type(value) ~= "table" then return tostring(value) end
    local keys, parts = {}, {}
    for key in value do table.insert(keys, key) end
    table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
    for _, key in keys do table.insert(parts, tostring(key) .. "=" .. encode(value[key])) end
    local text = "{" .. table.concat(parts, ",") .. "}"
    stored[text] = value
    return text
end
local function clone(value)
    if type(value) ~= "table" then return value end
    local result = {}
    for key, child in value do result[key] = clone(child) end
    return result
end
local function array(map)
    local result = {}
    for _, value in map do table.insert(result, value) end
    return result
end
local cx = { session = {}, canvas = {}, layout = {}, sessions = {}, hosts = {}, agents = {} }
function cx:window_key() return "test" end
function cx:toast(level, text, detail) table.insert(notices, { level = level, text = text, detail = detail }) end
function cx.sessions:list() return { { id = 1, name = "Development", host = 0 }, { id = 2, name = "Review", host = 0 }, { id = 3, name = "Other host", host = 1 } } end
function cx.sessions:switch(id) switched = id end
function cx.hosts:list()
    return {
        { id = 0, name = "Local", kind = "local", state = "connected", current = currentHost == 0, panes = hostPanes[0] },
        { id = 1, name = "Remote", kind = "remote", state = "connected", current = currentHost == 1, panes = hostPanes[1] },
    }
end
function cx.agents:list() return agents end
function cx.session:focused() return focus end
function cx.session:tab_of(pane) return if panes[pane] then panes[pane].tab else nil end
function cx.session:pane(pane) return panes[pane] end
function cx.session:panes() return array(panes) end
function cx.session:tabs() return { { id = 11, session = 1, position = 1, title = "Development" }, { id = 22, session = 2, position = 1, title = "Review" }, { id = 33, session = 3, position = 1, title = "Remote" } } end
function cx:run(pane, text)
    local frame = stored[string.match(text, "^~worktree:(.*)\r$")]
    assert(frame and frame.act == "scan", "The panel fixture handles discovery only")
    table.insert(events, { pane = pane, data = frame.data })
    workerChannels[pane] = frame.data.channel
end
function cx.canvas:list() return {} end
function cx.canvas:open() error("Native panels must not allocate canvas panes") end
function cx.canvas:get() return nil end
function cx:new_block(kind, _args, _how, options)
    assert(kind == "worktree-sidebar-demo.git-agent" and options.focus == false)
    local id = 20 + currentHost
    panes[id] = { pane = id, title = "Git worker", cwd = "", block = kind, kind = "plugin" }
    table.insert(hostPanes[currentHost], id)
    table.insert(opened, id)
    return id
end
function cx.layout:park(_pane) end
function cx.layout:focus(pane) assert(panes[pane]); focus = pane end
function cx.layout:close(pane) table.insert(closed, pane); panes[pane] = nil end
function cx.layout:move_to_new_tab(pane, session, options) table.insert(moves, { pane = pane, session = session, options = options }); return 22 end
local link
local tern = {
    plugin = { id = "worktree-sidebar-demo" },
    kv = { get = function(key) return clone(values[key]) end, set = function(key, value) values[key] = clone(value) end },
    ui = {}, runtime = { os = "linux" },
    json = { encode = encode, decode = function(text) assert(stored[text], "Invalid JSON"); return stored[text] end, array = function(value) return value end },
    process = { run = function() error("The window must never run Git or Worktrunk") end },
    chrome = { refresh = function() end, widget = function() end },
    route = { link = function(callback) link = callback end },
    timer = function(_delay, callback) table.insert(timers, callback) end,
    now = function() return clock end,
    command = function(spec) commands[spec.id] = spec.run end,
    on = function(event, callback) handlers[event] = callback end,
}
local function tick(count)
    for _ = 1, count or 1 do
        clock += 1100
        local due = timers; timers = {}
        for _, callback in due do callback(cx) end
    end
end
local function emit(name, event) if handlers[name] then handlers[name](event or {}, cx) end end
local function native()
    local nodes = { [""] = { children = {}, attrs = {} } }
    local ui = { nodes = nodes }
    local function detach(key)
        for _, node in nodes do
            local index = table.find(node.children, key)
            if index then table.remove(node.children, index) end
        end
    end
    function ui.el(key, parent, tag)
        assert(#key > 0 and #key <= 128, "invalid UI key")
        assert(not nodes[key], "Duplicate native element " .. key)
        assert(nodes[parent], "Missing parent " .. parent)
        nodes[key] = { parent = parent, tag = tag, attrs = {}, children = {}, bound = {} }
        table.insert(nodes[parent].children, key)
    end
    function ui.text(key, text) nodes[key].text = text end
    function ui.classes(key, class) nodes[key].class = class end
    function ui.attr(key, name, value) nodes[key].attrs[name] = value end
    function ui.unset(key, name) nodes[key].attrs[name] = nil end
    function ui.bind(key, event) nodes[key].bound[event] = true end
    function ui.shortcut(key, _chord, action) nodes[key].shortcut = action end
    function ui.icon(key, name) nodes[key].icon = name end
    function ui.remove(key)
        assert(nodes[key], "Removing missing node " .. key)
        local children = table.clone(nodes[key].children)
        for _, child in children do ui.remove(child) end
        detach(key); nodes[key] = nil
    end
    function ui.insert(key, parent, before)
        assert(nodes[key] and nodes[parent], "Moving missing nodes")
        detach(key)
        local index = if before then table.find(nodes[parent].children, before) else nil
        if index then table.insert(nodes[parent].children, index, key) else table.insert(nodes[parent].children, key) end
        nodes[key].parent = parent
    end
    function ui.menu(key, rows, _opts) popup = { key = key, rows = rows } end
    function ui.send(key, event, value) panel.event({ key = key, ev = event, value = value }, cx) end
    return ui
end
function tern.ui.mount(id, spec)
    assert(id == "worktrees" and spec.slot == "sidebar.panel" and spec.ui == "sidebar")
    assert(not panel, "Mount replaced without unmount")
    mounts += 1; panel = spec; surface = native(); program = makeUI(); program.mount(surface, spec.model)
end
function tern.ui.update(_id, data) updates += 1; panel.model = data; program.update(surface, data) end
function tern.ui.unmount(_id) unmounts += 1; panel = nil; surface = nil; return true end
local function click(key) program.event(surface, { key = key, ev = "click", value = "" }) end
local function worktreeKey(path)
    for key, node in surface.nodes do
        if node.class == "wt-worktree" and string.sub(node.attrs["aria-label"], -#path - 2) == ", " .. path then return key end
    end
    return nil
end
local codec = require("./launcher-model")
local function answer(host, worker, path, root, common, remote, branch, main, status)
    local body = encode({ channel = workerChannels[worker], key = host .. ":" .. path, directory = { checkout = { root = root, common = host .. ":" .. common, remote = remote, branch = branch, main = main, status = status } } })
    link({ pane = worker, url = "worktree-git://" .. host .. "/" .. codec.encode(body) }, cx)
end
`;

function run(cases) {
    const temporary = mkdtempSync(join(tmpdir(), "worktree-native-panel-"));
    try {
        for (const name of ["model.luau", "git-agents.luau", "worktree-ops.luau", "worktree-actions.luau", "launcher-model.luau", "host-messages.luau"]) {
            writeFileSync(join(temporary, name), readFileSync(join(directory, name), "utf8"));
        }
        const ui = readFileSync(join(directory, "sidebar.luau"), "utf8");
        const source = readFileSync(join(directory, "window.luau"), "utf8");
        const script = join(temporary, "main.luau");
        writeFileSync(script, `local makeUI\n${prelude}\nmakeUI = function()\n${ui}\nend\nlocal function loadPlugin()\n${source}\nend\n${cases}`);
        const result = spawnSync(process.env.LUAU_BIN || "luau", [script], { encoding: "utf8", timeout: 5000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
}

test("native panel preserves content panes through navigation, hide/show, reload and replica migration", () => run(String.raw`
values["window:test"] = { enabled = true, pinned = false, folded = {}, mounts = { { pane = 90 }, { pane = 91 } } }
panes[90] = { pane = 90, title = "Old sidebar", program = "tern.canvas" }
panes[91] = { pane = 91, title = "Unrelated terminal", program = "sh" }
loadPlugin(); tick()
assert(mounts == 1 and panel and focus == 1, "The panel must open without stealing terminal focus")
assert(not panes[90] and panes[91] and #closed == 1, "Migration must close only recorded canvas replicas")
assert(#opened == 1 and opened[1] == 20, "The local host must get a parked worker, not a canvas")
assert(not values["window:test"].mounts, "Persisted state must drop obsolete canvas ownership")
for _ = 1, 10 do focus = 2; emit("focus", { pane = 2 }); tick(); focus = 1; emit("focus", { pane = 1 }); tick() end
assert(mounts == 1 and #opened == 1 and focus == 1, "Tab changes must not allocate panels or workers")
click("pin")
assert(values["window:test"].pinned and surface.nodes.sidebar.class == "wt-sidebar pinned")
click("hide"); tick()
assert(not panel and unmounts == 1 and panes[1] and panes[2] and panes[20], "Hiding must not close work or its worker")
commands.toggle(cx); tick()
assert(panel and mounts == 2 and #opened == 1 and surface.nodes.sidebar.class == "wt-sidebar pinned")
-- The SDK drops mounts on plugin reload; the plugin restores display state, not layout replicas.
tern.ui.unmount("worktrees"); commands, handlers, timers = {}, {}, {}; loadPlugin(); tick()
assert(panel and mounts == 3 and #opened == 1 and focus == 1, "Reload must reuse the worker and restore one panel")
panel.closed("failed", "UI fault", cx); panel = nil; tick()
assert(not panel and notices[#notices].text == "Worktree panel failed", "A failed UI must report the error without remounting in a loop")
commands.toggle(cx); tick()
assert(panel and mounts == 4, "An explicit toggle must reopen a failed panel")
print("Passed native panel lifetime, focus, migration, reload and failure recovery")
`));

test("native panel preserves grouping, activity, menus, focus and safe close through host worker data", () => run(String.raw`
loadPlugin(); tick()
answer(0, 20, "/repo/src", "/repo", "/repo/.git", "git@github.com:Owner/repo.git", "main", true, "Dirty")
answer(0, 20, "/clone", "/clone", "/clone/.git", "https://github.com/Owner/repo", "main", false, "Clean")
tick()
assert(#panel.model.repos == 1 and #panel.model.repos[1].worktrees == 2, "Equivalent Git remotes must share a group without merging checkouts")
assert(surface.nodes["pane:1/status"].text == "Needs input" and surface.nodes["pane:2/status"].text == "Working")
local repoKey, cloneKey = worktreeKey("/repo"), worktreeKey("/clone")
assert(surface.nodes["pane:1/icon"].icon == "brain" and surface.nodes[repoKey .. "/status"].text == "Dirty")
assert(not surface.nodes[cloneKey .. "/status"], "Clean status must stay quiet")
click(repoKey .. "/fold")
assert(not surface.nodes["pane:1"] and surface.nodes[repoKey .. "/activity"].text == "1 needs input", "Folding must replace pane rows with aggregate activity")
click(repoKey .. "/fold")
assert(surface.nodes["pane:1"] and not surface.nodes[repoKey .. "/activity"], "Unfolding must restore pane rows without stale activity")
click("pane:2/focus")
assert(switched == 2 and focus == 2, "A pane press must select its real session and pane")
program.event(surface, { key = "pane:1/focus", ev = "shortcut", value = "menu" })
assert(popup and popup.rows[1].label == "Move to session…", "Keyboard users must reach the same context menu")
program.event(surface, { key = "pane:1/focus", ev = "menu", value = popup.rows[1].id })
assert(surface.nodes["action/session2"].text == "Review · 2" and not surface.nodes["action/session3"], "Move choices must stay on the source host")
click("action/cancel")
assert(not surface.nodes.action and #moves == 0)
program.event(surface, { key = repoKey .. "/head", ev = "contextmenu", value = "", clientX = 10, clientY = 10 })
local disabled
for _, row in popup.rows do if type(row) == "table" and row.label == "Remove worktree…" then disabled = row end end
assert(disabled.disabled and not disabled.destructive, "The main checkout must not offer removal")
program.event(surface, { key = repoKey .. "/head", ev = "menu", value = disabled.id })
assert(not surface.nodes.action, "A forged disabled menu choice must not reach the controller")
program.event(surface, { key = cloneKey .. "/head", ev = "contextmenu", value = "", clientX = 10, clientY = 10 })
local close
for _, row in popup.rows do if type(row) == "table" and row.label == "Close…" then close = row end end
program.event(surface, { key = cloneKey .. "/head", ev = "menu", value = close.id })
assert(panes[2] and surface.nodes["action/confirm"], "Close must require confirmation")
click("action/cancel"); assert(panes[2])
program.event(surface, { key = cloneKey .. "/head", ev = "menu", value = close.id })
click("action/confirm")
assert(not panes[2] and panes[1] and panes[20], "Confirmed Close must preserve other work and the worker")
local before = #events
click("refresh"); tick()
assert(#events > before and events[#events].data.force, "Refresh must force a host scan")
print("Passed native grouping, activity, folds, focus, keyboard menus, disabled actions and close confirmation")
`));

test("long worktree paths and remotes retain distinct nodes and route folds and menus", () => run(String.raw`
local prefix = "/projects/" .. string.rep("long-directory/", 20)
local first, second = prefix .. "first", prefix .. "second"
local remote = "https://example.test/" .. string.rep("long-namespace/", 20)
panes[1].cwd, panes[2].cwd = first, second
loadPlugin(); tick()
answer(0, 20, first, first, first .. "/.git", remote .. "first.git", "first", false, "Dirty")
answer(0, 20, second, second, second .. "/.git", remote .. "second.git", "second", false, "Clean")
tick()
local firstKey, secondKey = worktreeKey(first), worktreeKey(second)
assert(firstKey and secondKey and firstKey ~= secondKey, "Long common prefixes must not merge worktree nodes")
local firstNode = surface.nodes[firstKey]
click(firstKey .. "/fold")
assert(panel.model.folded["0:" .. first] and not surface.nodes["pane:1"] and surface.nodes["pane:2"], "Fold must route the full identity to the correct worktree")
click(firstKey .. "/fold")
assert(surface.nodes["pane:1"] and surface.nodes[firstKey] == firstNode, "Updates must preserve the surviving native node")
program.event(surface, { key = secondKey .. "/head", ev = "contextmenu", value = "" })
local close
for _, row in popup.rows do if type(row) == "table" and row.label == "Close…" then close = row end end
assert(close, "Long worktree identities must retain their context menus")
program.event(surface, { key = secondKey .. "/head", ev = "menu", value = close.id })
assert(surface.nodes["action/confirm"] and surface.nodes.action.parent == secondKey, "The action must mount under the selected worktree")
click("action/cancel")
click("collapse")
assert(not worktreeKey(first) and not worktreeKey(second), "Collapsing repositories must retire their worktree nodes")
click("expand")
assert(worktreeKey(first) and worktreeKey(second) and surface.nodes["pane:1"] and surface.nodes["pane:2"], "Expanding must restore both long identities")
panes[1].cwd = "/short"
emit("cwd", { pane = 1 }); tick()
assert(not worktreeKey(first) and worktreeKey("/short") and worktreeKey(second), "Removing a long identity must preserve unrelated rows")
print("Passed long paths and remotes, distinct identities, stable nodes, folds, menus and removal")
`));

test("one native panel keeps local and remote identities while both hosts use workers", () => run(String.raw`
panes[3] = { pane = 3, tab = 33, kind = "terminal", program = "sh", title = "Remote shell", cwd = "\\home\\me\\repo" }
hostPanes[1] = { 3 }
loadPlugin(); tick()
assert(#opened == 1 and opened[1] == 20, "Do not change hosts to bootstrap a worker")
currentHost = 1; focus = 3; emit("focus", { pane = 3 }); tick()
assert(#opened == 2 and opened[2] == 21 and mounts == 1, "Visiting the remote host must open its worker without another panel")
answer(0, 20, "/repo/src", "/repo", "/repo/.git", "git@github.com:Owner/repo.git", "main", true, "Clean")
answer(0, 20, "/clone", "/clone", "/clone/.git", "https://github.com/Owner/repo", "main", false, "Clean")
answer(1, 21, "/home/me/repo", "/home/me/repo", "/home/me/repo/.git", "https://github.com/Owner/repo", "main", true, "Clean")
tick()
local repo = panel.model.repos[1]
assert(#repo.hosts == 2 and #repo.worktrees == 3, "A shared remote must retain distinct host-qualified checkouts")
assert(worktreeKey("/repo") and worktreeKey("/home/me/repo"), "Local and remote data must reach the same panel")
assert(not surface.nodes["pane:20"] and not surface.nodes["pane:21"], "Workers must never appear as content")
-- A different pane cannot inject a scan result into another host's requested directory.
answer(1, 20, "/home/me/repo", "/wrong", "/wrong/.git", "https://example.test/wrong", "wrong", false, "Clean")
tick()
assert(worktreeKey("/home/me/repo") and not worktreeKey("/wrong"), "Scan results must belong to the answering host worker")
print("Passed local and remote workers, host-qualified identity, normalized paths and reply provenance")
`));
