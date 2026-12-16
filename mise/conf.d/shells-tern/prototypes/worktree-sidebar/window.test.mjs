import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = dirname(fileURLToPath(import.meta.url));
const prelude = String.raw`
local commands, handlers, timers, values = {}, {}, {}, {}
local panes = {
    [1] = { pane = 1, tab = 11, kind = "terminal", program = "sh", title = "Shell" },
    [2] = { pane = 2, tab = 22, kind = "terminal", program = "sh", title = "Shell" },
}
local layouts = {
    [11] = { root = { pane = 1 }, focus = 1 },
    [22] = { root = { pane = 2 }, focus = 2 },
}
local canvases, pending, allocated, closed = {}, {}, {}, {}
local focus, nextPane, earlyCloses, paints, clock = 1, 100, 0, 0, 0
local processes, responses, notices, moves = {}, {}, {}, {}
local switched, moveError = nil, nil
local agents = {}
local function encode(value)
    if type(value) ~= "table" then return tostring(value) end
    local keys, parts = {}, {}
    for key in value do table.insert(keys, key) end
    table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
    for _, key in keys do table.insert(parts, tostring(key) .. "=" .. encode(value[key])) end
    return "{" .. table.concat(parts, ",") .. "}"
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
local function remove(tree, pane)
    if not tree or tree.pane == pane then return nil end
    if tree.pane then return tree end
    tree[1], tree[2] = remove(tree[1], pane), remove(tree[2], pane)
    if not tree[1] then return tree[2] end
    if not tree[2] then return tree[1] end
    return tree
end
local cx = { session = {}, canvas = {}, layout = {}, sessions = {}, hosts = {}, agents = {} }
function cx:window_key() return "test" end
function cx:toast(level, text, detail) table.insert(notices, { level = level, text = text, detail = detail }) end
function cx.sessions:list()
    return { { id = 1, name = "Development", host = 0 }, { id = 2, name = "Review", host = 0 }, { id = 3, name = "Remote", host = 1 } }
end
function cx.sessions:switch(id) switched = id end
function cx.hosts:list()
    local ids = {}
    for id in panes do table.insert(ids, id) end
    return { { id = 0, name = "Local", kind = "local", panes = ids } }
end
function cx.agents:list() return agents end
function cx.layout:move_to_new_tab(pane, session, options)
    if moveError then return nil, moveError end
    table.insert(moves, { pane = pane, session = session, options = options })
    return 22
end
function cx.session:focused() return focus end
function cx.session:tab_of(pane) return if panes[pane] then panes[pane].tab else nil end
function cx.session:pane(pane) return panes[pane] end
function cx.session:panes() return array(panes) end
function cx.session:layout(tab) return layouts[tab] end
function cx.session:tabs()
    return { { id = 11, session = 1, position = 1, title = "Development", pane = layouts[11].focus }, { id = 22, session = 2, position = 1, title = "Review", pane = layouts[22].focus } }
end
function cx.canvas:list() return array(canvases) end
function cx.canvas:get(pane) return canvases[pane] end
function cx.canvas:open(spec)
    local pane = nextPane
    nextPane += 1
    local tab = panes[spec.target].tab
    pending[pane] = { tab = tab, spec = spec }
    table.insert(allocated, { pane = pane, tab = tab })
    return pane, nil
end
function cx.canvas:set(pane, change)
    assert(panes[pane], "Painting an unpublished pane")
    assert(canvases[pane], "Painting a pane before its native canvas state arrives")
    paints += 1
    canvases[pane] = { pane = pane, owner = "", title = "Canvas", about = "", view = change.view }
    panes[pane].title = "Canvas"
end
function cx.layout:focus(pane)
    assert(panes[pane], "Focusing an unpublished pane")
    focus = pane
    layouts[panes[pane].tab].focus = pane
end
function cx.layout:close(pane)
    table.insert(closed, pane)
    if pending[pane] then earlyCloses += 1; return end
    local info = panes[pane]
    if info then layouts[info.tab].root = remove(layouts[info.tab].root, pane) end
    panes[pane], canvases[pane] = nil, nil
end
function cx.layout:move(pane, _target, _dir, options)
    layouts[panes[pane].tab].focus = pane
    if not options or options.focus ~= false then focus = pane end
    return true
end
local function resizeBoundary(root, pane, cells)
    if not root then return false, false end
    if root.pane then return root.pane == pane, false end
    local found, resized = resizeBoundary(root[1], pane, cells)
    local side = 1
    if not found then found, resized = resizeBoundary(root[2], pane, cells); side = -1 end
    if found and not resized and root.split == "right" then
        root.ratio = math.clamp(root.ratio + side * cells / 180, 0.05, 0.95)
        return true, true
    end
    return found, resized
end
function cx.layout:resize(pane, direction, cells)
    assert(direction == "right", "Unexpected resize direction")
    local _, resized = resizeBoundary(layouts[panes[pane].tab].root, pane, cells)
    return resized
end
local tern = {
    plugin = { id = "worktree-sidebar-demo" },
    kv = {
        get = function(key) return clone(values[key]) end,
        set = function(key, value) values[key] = clone(value) end,
    },
    ui = {},
    runtime = { os = "linux" },
    json = { encode = encode, decode = function(text) assert(responses[text], "Invalid JSON"); return responses[text] end },
    process = { run = function(argv, options, callback) table.insert(processes, { argv = argv, options = options, callback = callback }) end },
    chrome = { refresh = function() end, widget = function() end },
    route = { link = function(_callback) end },
    timer = function(_delay, callback) table.insert(timers, callback) end,
    now = function() clock += 0.01; return clock end,
    command = function(spec) commands[spec.id] = spec.run end,
    on = function(event, callback)
        handlers[event] = handlers[event] or {}
        table.insert(handlers[event], callback)
    end,
}
function tern.ui.node(kind, props, children) return { k = kind, p = props, c = children } end
function tern.ui.el(tag, props, children)
    props = props or {}
    props.tag = tag
    return tern.ui.node("el", props, children)
end
function tern.ui.col(children) return tern.ui.node("col", nil, children) end
local function tick(count)
    for _ = 1, count do
        local callback = table.remove(timers, 1)
        if callback then callback(cx) end
    end
end
local function publish()
    for pane, item in pending do
        panes[pane] = { pane = pane, tab = item.tab, kind = "plugin", program = "tern.canvas", title = "Canvas" }
        canvases[pane] = { pane = pane, owner = "", title = "Canvas", about = "" }
        local layout = layouts[item.tab]
        layout.root = { split = "right", ratio = item.spec.ratio, { pane = pane }, layout.root }
        pending[pane] = nil
    end
end
local function counts()
    local result = {}
    for _, item in allocated do result[item.tab] = (result[item.tab] or 0) + 1 end
    return result
end
`;
const cases = String.raw`
loadPlugin()
tick(1)
assert(earlyCloses == 0, "Sidebar creation closes its pane before native publication, leaving an empty block")
tick(12)
local initial = counts()
assert(initial[11] == 1 and initial[22] == 1, "Repeated ticks create duplicate pending sidebars")
publish()
tick(12)
assert(#allocated == 2, "Missing canvas metadata causes replacement panes")
local delayedCanvas = canvases[100]
canvases[100] = nil
for _, callback in handlers.canvas_action do callback({ owner = tern.plugin.id, pane = 101, act = "pin" }, cx) end
tick(4)
assert(#allocated == 2, "Delayed canvas state replaces an existing sidebar")
canvases[100] = delayedCanvas
tick(4)
local originalRoot = layouts[11].root
panes[3] = { pane = 3, tab = 11, kind = "plugin", program = "tern.canvas", title = "Canvas" }
canvases[3] = { pane = 3, owner = "", title = "Canvas", about = "" }
layouts[11].root = {
    split = "right", ratio = 0.4,
    { split = "down", ratio = 0.5, { pane = 100 }, { pane = 3 } },
    { pane = 1 },
}
tick(4)
assert(math.abs(values["window:test"].ratio - 0.4) < 0.01, "Nested sidebar resizing is not remembered")
focus = 2
for _, callback in handlers.focus do callback({ pane = 2, tab = 22 }, cx) end
tick(4)
assert(math.abs(layouts[22].root.ratio - 0.4) < 0.01, "Nested sidebar width is not synchronized to another tab")
focus = 1
for _, callback in handlers.focus do callback({ pane = 1, tab = 11 }, cx) end
tick(4)
assert(math.abs(layouts[11].root.ratio - 0.4) < 0.01, "Switching tabs undoes a manual sidebar resize")
assert(#allocated == 2 and panes[3], "Resizing creates new panes or removes unrelated content")
layouts[11].root = originalRoot
panes[3], canvases[3] = nil, nil
tick(4)
for _, callback in handlers.canvas_action do
    callback({ owner = tern.plugin.id, pane = 100, act = "pin" }, cx)
end
tick(12)
assert(paints >= 2, "Tracked sidebars stop updating after metadata loss")
assert(#allocated == 2, "Updating sidebars creates extra panes")
for _ = 1, 20 do
    for pane = 1, 2 do
        focus = pane
        for _, callback in handlers.focus do callback({ pane = pane, tab = panes[pane].tab }, cx) end
        tick(1)
    end
end
assert(#allocated == 2, "Tab navigation creates extra sidebar panes")
commands, handlers, timers = {}, {}, {}
loadPlugin()
tick(12)
assert(#allocated == 2, "Reload forgets sidebars whose metadata is missing")
panes[99] = { pane = 99, tab = 11, kind = "plugin", program = "tern.canvas", title = "Canvas" }
canvases[99] = { pane = 99, owner = "", title = "Canvas", about = "" }
layouts[11].root = { split = "right", ratio = 0.5, layouts[11].root, { pane = 99 } }
commands.toggle(cx)
tick(3)
assert(panes[99], "Hiding the sidebar closes an unrelated ownerless canvas")
assert(not panes[100] and not panes[101], "Hide leaves metadata-lost sidebar panes open")
assert(#allocated == 2, "Hidden sidebars remount themselves")
commands.toggle(cx)
tick(12)
assert(#allocated == 4, "Show must allocate exactly one replacement per tab")
commands, handlers, timers = {}, {}, {}
loadPlugin()
tick(12)
assert(#allocated == 4, "Reload during publication creates duplicate sidebars")
publish()
tick(12)
assert(#allocated == 4, "Publication after reload creates duplicate sidebars")
for _, callback in handlers.pane_closed do callback({ pane = 100 }, cx) end
tick(3)
assert(#allocated == 4 and panes[102] and panes[103], "A stale close event discards a replacement sidebar")
commands.toggle(cx)
commands.toggle(cx)
tick(12)
assert(#allocated == 6, "Show allocates more than one pending pane per tab")
commands.toggle(cx)
tick(3)
assert(earlyCloses == 0, "Hiding during publication closes pending panes too early")
publish()
tick(12)
assert(not panes[104] and not panes[105], "Hidden pending panes survive publication")
for _, callback in handlers.pane_closed do callback({ pane = 100 }, cx) end
tick(3)
assert(#allocated == 6, "A stale close event starts a replacement mount")
panes[1], panes[2] = nil, nil
layouts[11] = { root = { pane = 99 }, focus = 99 }
panes[98] = { pane = 98, tab = 22, kind = "plugin", program = "tern.canvas", title = "Workspaces" }
canvases[98] = { pane = 98, owner = "workspaces-sidebar", title = "Workspaces", view = { k = "col", c = {} } }
layouts[22] = { root = { pane = 98 }, focus = 98 }
focus = 99
commands.toggle(cx)
tick(12)
assert(#allocated == 6, "Tabs containing only empty canvases or sidebars create new pane blocks")
assert(panes[99] and panes[98], "Cleanup removes unrelated canvases")
assert(earlyCloses == 0, "Pending panes are closed before publication")
print("Passed publication delay, metadata loss, repaint, reload, hide/show, stale close, empty tabs, and ownership cases")
`;

test("sidebar mounting does not leak empty panes when publication is delayed or metadata is lost", () => {
    const temporary = mkdtempSync(join(tmpdir(), "worktree-sidebar-regression-"));
    try {
        for (const name of ["model.luau", "rail-tree.luau", "replicas.luau", "git-data.luau", "git-agents.luau", "worktree-ops.luau", "worktree-actions.luau", "launcher-model.luau"]) {
            writeFileSync(join(temporary, name), readFileSync(join(directory, name), "utf8"));
        }
        const source = readFileSync(join(directory, "window.luau"), "utf8");
        const script = join(temporary, "main.luau");
        writeFileSync(script, `${prelude}\nlocal function loadPlugin()\n${source}\nend\n${cases}`);
        const result = spawnSync(process.env.LUAU_BIN || "luau", [script], { encoding: "utf8", timeout: 5000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
});

test("live sidebar groups remotes, follows focus, and offers only same-host session moves", () => {
    const temporary = mkdtempSync(join(tmpdir(), "worktree-sidebar-live-"));
    try {
        for (const name of ["model.luau", "rail-tree.luau", "replicas.luau", "git-data.luau", "git-agents.luau", "worktree-ops.luau", "worktree-actions.luau", "launcher-model.luau"]) {
            writeFileSync(join(temporary, name), readFileSync(join(directory, name), "utf8"));
        }
        const source = readFileSync(join(directory, "window.luau"), "utf8");
        const script = join(temporary, "main.luau");
        writeFileSync(script, `${prelude}\nlocal function loadPlugin()\n${source}\nend\n${liveCases}`);
        const result = spawnSync(process.env.LUAU_BIN || "luau", [script], { encoding: "utf8", timeout: 5000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
});

const liveCases = String.raw`
panes[1].cwd, panes[2].cwd = "/repo/src", "/clone"
agents = { { pane = 1, state = "waiting_input", last_message = "Approve?" }, { pane = 2, state = "working" } }
loadPlugin()
tick(3)
assert(#processes == 2, "Concurrent refresh duplicates Git discovery")
local first, second = table.remove(processes, 1), table.remove(processes, 1)
first.callback({ status = 0, stdout = "/repo\n/repo/.git\n", stderr = "" })
second.callback({ status = 0, stdout = "/clone\n/clone/.git\n", stderr = "" })
local remoteA, remoteB = table.remove(processes, 1), table.remove(processes, 1)
remoteA.callback({ status = 0, stdout = "git@github.com:Owner/repo.git\n", stderr = "" })
remoteB.callback({ status = 0, stdout = "https://github.com/Owner/repo\n", stderr = "" })
responses.a = { schema = 2, items = {
    { branch = "main", worktree = { path = "/repo", main = true, changes = { modified = true } } },
    { branch = "unused-branch", worktree = { path = "/repo.unused", main = false, changes = {} } },
} }
responses.b = { schema = 2, items = { { branch = "main", worktree = { path = "/clone", main = false, changes = {} } } } }
table.remove(processes, 1).callback({ status = 0, stdout = "a", stderr = "" })
table.remove(processes, 1).callback({ status = 0, stdout = "b", stderr = "" })
publish()
clock += 1100
tick(6)
local function texts(node, result)
    if not node then return result end
    if node.p and node.p.text then table.insert(result, node.p.text) end
    for _, child in node.c or {} do texts(child, result) end
    return result
end
local displayed = texts(canvases[100].view, {})
local remoteCount = 0
for _, text in displayed do if text == "Owner/repo" then remoteCount += 1 end end
assert(remoteCount == 1, "Equivalent SSH and HTTPS remotes appear in separate groups")
assert(not table.find(displayed, "unused-branch"), "A worktree without a content pane must not appear")
assert(table.find(displayed, "Needs input") and table.find(displayed, "Working") and table.find(displayed, "Dirty"))
local function action(act, value)
    for _, callback in handlers.canvas_action do callback({ owner = tern.plugin.id, pane = 100, act = act, value = value }, cx) end
end
local function byClass(node, class, found)
    found = found or {}
    if node.p and node.p.class and string.find(" " .. node.p.class .. " ", " " .. class .. " ", 1, true) then table.insert(found, node) end
    for _, child in node.c or {} do byClass(child, class, found) end
    return found
end
local view = canvases[100].view
assert(#byClass(view, "wt-pane-item") == 2 and #byClass(view, "wt-session") == 0 and #byClass(view, "wt-tab") == 0,
    "Session and tab containers must not duplicate the pane hierarchy")
assert(not table.find(displayed, "GIT REMOTE / WORKTREE / SESSION"), "Hierarchy caption still occupies a row")
assert(#byClass(view, "wt-details") == 0, "Focusing a pane must not expand a metadata block")
assert(#byClass(view, "wt-activity") == 0, "Expanded worktrees repeat activity aggregates")
local icons = byClass(view, "wt-pane-icon")
assert(#icons == 2 and icons[1].c[1].p.name == "brain" and icons[2].c[1].p.name == "brain",
    "Recognised agents need stable type icons, independent of their activity")
local savedAgents = agents
agents = {}
for _, sample in {
    { "terminal", "terminal", "Terminal" }, { "browser", "globe", "Browser" },
    { "file", "file", "File" }, { "git", "branch", "Git" },
    { "database", "database", "Database" }, { "notebook", "note", "Notebook" },
    { "plugin", "puzzle", "Plugin" }, { "canvas", "canvas", "Canvas" },
    { "board", "kanban", "Board" }, { "procs", "activity", "Processes" },
    { "screen", "monitor", "Screen" }, { "profile", "gauge", "Profile" },
    { "carly", "message", "Carly" }, { "workplane", "layers", "Workplane" },
    { "agent", "brain", "Agent" }, { false, "help", "Unknown" },
} do
    panes[1].kind = sample[1] or nil
    action("pane", "1")
    local item
    for _, candidate in byClass(canvases[100].view, "wt-pane-item") do
        if byClass(candidate, "wt-select")[1].p.actions.click == "pane=1" then item = candidate; break end
    end
    assert(item, "The pane must retain its navigation identity across type changes")
    assert(byClass(item, "wt-pane-icon")[1].c[1].p.name == sample[2],
        "Wrong type icon for " .. sample[3] .. ": " .. byClass(item, "wt-pane-icon")[1].c[1].p.name)
    assert(byClass(item, "wt-select")[1].p.aria == "Focus " .. sample[3] .. ": Shell",
        "The focus target must announce its pane type without changing the title")
end
panes[1].kind, agents = "terminal", savedAgents
action("pane", "1")
local function disclosure(key)
    for _, tool in byClass(canvases[100].view, "wt-tool") do
        if tool.p.actions.click == "fold=" .. key then return tool.c[1].p.name end
    end
    error("Missing disclosure for " .. key)
end
assert(disclosure("0:/repo") == "chev-up", "Expanded worktrees must show the upward chevron")
action("fold", "0:/repo")
view = canvases[100].view
assert(#byClass(view, "wt-pane-item") == 1 and texts(byClass(view, "wt-activity")[1], {})[1] == "1 needs input",
    "Collapsed worktrees must replace pane rows with activity counts")
assert(disclosure("0:/repo") == "chev-r", "Collapsed worktrees must keep the rightward chevron")
action("fold", "0:/repo")
assert(disclosure("0:/repo") == "chev-up", "Reopening a worktree must restore the upward chevron")
agents = { { pane = 1, state = "idle" }, { pane = 2, state = "working" } }
for _, callback in handlers.agent_state do callback({ pane = 1, new = "idle" }, cx) end
tick(2)
local badges = byClass(canvases[100].view, "wt-status")
for _, badge in badges do
    assert(badge.p.text ~= "Idle" and badge.p.text ~= "Clean", "Routine idle and clean badges clutter primary rows")
end
action("pane", "2")
assert(switched == 2 and focus == 2, "Clicking a pane does not switch to its real session and focus it")
assert(#byClass(canvases[100].view, "wt-details") == 0, "Changing focus must not restore metadata")
assert(#byClass(canvases[100].view, "wt-pane-actions") == 0 and #byClass(canvases[100].view, "wt-move-options") == 0,
    "Hover and focus must not expose a duplicate Move to session action")
action("worktree-pane-move", "1")
local options = texts(byClass(canvases[100].view, "wt-worktree-action")[1], {})
assert(table.find(options, "Review · 2") and not table.find(options, "Other host · 3"), "Pane menus must offer only same-host session destinations")
action("worktree-cancel")
assert(#byClass(canvases[100].view, "wt-worktree-action") == 0 and #moves == 0, "Cancelling a context move must leave its pane unchanged")
action("worktree-pane-move", "999")
assert(notices[#notices].text == "Pane is no longer available")
action("refresh")
clock += 1100
tick(3)
assert(#processes == 4, "Refresh does not revalidate both directories and repositories")
view = canvases[100].view
local badge = byClass(view, "wt-host-badge")
assert(#badge == 1 and badge[1].p.text == "Local", "Remote names must expose the session host, not the remote domain")
local mainMenu, linkedMenu
local function menus(node)
    if node.p and node.p.class == "wt-row" and node.p.actions and node.p.actions.menu then
        local entries = {}
        for _, item in node.p.actions.menu do if type(item) == "table" and item.label then entries[item.label] = item end end
        if entries["Remove worktree…"].disabled then mainMenu = entries else linkedMenu = entries end
    end
    for _, child in node.c or {} do menus(child) end
end
menus(view)
assert(mainMenu["Create worktree…"] and mainMenu["Remove worktree…"].disabled)
assert(linkedMenu["Move to session…"] and linkedMenu["Close…"] and linkedMenu["Open worktree…"] and not linkedMenu["Remove worktree…"].disabled,
    "Linked worktrees must offer repository actions without enabling main checkout removal")
local repoHeads, paneItems = byClass(view, "wt-repo-head"), byClass(view, "wt-pane-item")
assert(repoHeads[1].p.actions.menu and #repoHeads[1].p.actions.menu > 1, "Remote headers must have repository context menus")
for _, pane in paneItems do
    local menu = {}
    for _, item in pane.p.actions.menu do if type(item) == "table" then menu[item.label] = item end end
    assert(menu["Open worktree…"] and menu["Create worktree…"] and menu["Move to session…"] and menu["Close…"],
        "Every pane/session entry must expose context actions")
end
action("worktree-close", "0:/clone")
assert(panes[2] and #byClass(canvases[100].view, "wt-worktree-action") == 1, "Close must first show an in-place confirmation")
action("worktree-cancel")
assert(panes[2], "Cancelling Close must leave its panes open")
action("worktree-close", "0:/clone")
action("worktree-confirm")
assert(not panes[2] and panes[1] and #processes == 4, "Close must remove only the selected worktree's panes and never run Git mutations")
print("Passed live grouping, agent status, navigation, same-host moves, cancellation, missing panes, move errors, and refresh")
`;
