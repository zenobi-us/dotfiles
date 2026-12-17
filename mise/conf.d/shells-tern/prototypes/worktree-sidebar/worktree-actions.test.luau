local actions = require("./worktree-actions")
local launcher = require("./launcher-model")
local function fixture(main)
    local state = { closed = {}, moved = {}, created = {}, focused = nil, prompt = nil, removal = nil, getChanges = 0 }
    local source = { key = "0:/repo.feature", path = "/repo.feature", branch = "feature", common = "0:/repo/.git", main = main,
        localHost = true, status = "Clean", host = 0, hostName = "Local", panes = {
            { id = 1, cwd = "/repo.feature", name = "One", sessionId = 1, session = "Dev", tabId = 11, tab = "Agents" },
            { id = 2, cwd = "/repo.feature/src", name = "Two", sessionId = 1, session = "Dev", tabId = 11, tab = "Agents" },
        } }
    local infos = {
        [1] = { pane = 1, cwd = "/repo.feature", tab = 11, kind = "terminal" },
        [2] = { pane = 2, cwd = "/repo.feature/src", tab = 11, kind = "terminal" },
    }
    local sessions = { { id = 1, name = "Dev", host = 0 }, { id = 2, name = "Review", host = 0 }, { id = 3, name = "Remote", host = 1 } }
    local encoded, serial = {}, 0
    local api = { ui = {}, plugin = { id = "worktree-sidebar-demo" }, now = function() return 1 end, json = {
        array = function(value) return value end,
        encode = function(value) serial += 1; local key = tostring(serial); encoded[key] = value; return key end,
        decode = function(value) return encoded[value] end,
    } }
    function api.ui.el(tag, props, children) return { k = "el", p = props, c = children } end
    local cx = { session = {}, sessions = {}, agents = {}, layout = {}, canvas = {}, hosts = {}, git = {} }
    function cx.session:focused() return 1 end
    function cx:run(_pane, text)
        local encoded = string.match(text, "^~worktree:(.*)\r$")
        state.configuration = api.json.decode(encoded).data
    end
    function cx.session:surface(id, _options)
        return if infos[id] and id == 90 then { surface = { role = "plugin.worktree-sidebar-demo.launcher" } } else nil
    end
    function cx:new_block(kind, _args, _how) infos[90] = { pane = 90, block = kind }; return 90 end
    function cx.layout:float(_pane, _over, _corner, _options) return true end
    function cx.git:branches(_path) error("Branch discovery must always use the host worker") end
    function cx.git:open(path, _options) state.browsed = path; return { next = function(_self, fn) fn(91, nil, cx) end } end
    function cx:pick(spec) state.pickSpec = spec; return { next = function(_self, fn) state.pick = fn end } end
    function cx.session:pane(id) return infos[id] end
    function cx.session:panes() local result = {}; for _, info in infos do table.insert(result, info) end; return result end
    function cx.session:read(id) return { dirty = infos[id].dirty } end
    function cx.sessions:list() return sessions end
    function cx.sessions:switch(id) state.session = id end
    function cx.sessions:create(spec) table.insert(state.created, spec); return { id = 20 } end
    function cx.hosts:switch(id) state.host = id end
    function cx.agents:list() return {} end
    function cx.canvas:get(_id) return nil end
    function cx.layout:focus(id) state.focused = id end
    function cx.layout:close(id) table.insert(state.closed, id); infos[id] = nil end
    function cx.layout:move_to_new_tab(id, session, options)
        table.insert(state.moved, { id = id, session = session, tab = 100, focus = options.focus }); infos[id].tab = 100; return 100
    end
    function cx.layout:move_to_tab(id, tab, options)
        table.insert(state.moved, { id = id, tab = tab, focus = options.focus }); infos[id].tab = tab; return true
    end
    function cx.layout:name_tab(id, name) state.tabName = name end
    function cx:toast(level, text, detail) state.toast = { level = level, text = text, detail = detail } end
    function cx:prompt(_spec) error("Launcher must not use a branch prompt") end
    local all = { source }
    local controller = actions.new(api, {
        get = function(key) return if key == source.key then source else nil end,
        all = function() return all end,
        changed = function(git) if git then state.getChanges += 1 end end,
        workers = {
            available = function() return true end,
            run = function() error("The fixture replaces operations before running commands") end,
        },
    })
    controller.ops = {
        available = function(_self, item) return item.localHost or state.remoteReady == true end,
        branches = function(_self, _source, done) state.workerBranches = true; done({ { name = "main" }, { name = "unopened" }, { name = "origin/remote", remote = "origin" } }, nil, cx) end,
        list = function(_self, _source, done)
            done({ source = { main = true }, items = { { root = source.path, branch = "main" }, { root = "/repo.other", branch = "other" } } }, nil, cx)
        end,
        open = function(_self, _source, path, done) done({ root = path, branch = "other" }, nil, cx) end,
        create = function(_self, _source, name, done, base) state.branch, state.base = name, base; done({ root = "/custom/new", branch = name }, nil, cx) end,
        checkout = function(_self, _source, name, done) state.checkout = name; done({ root = "/custom/existing", branch = name }, nil, cx) end,
        remove = function(_self, _source, done, guard) state.removal = { done = done, guard = guard } end,
    }
    function state.link(act, data, pane)
        local request = controller.request
        return controller:link({ pane = pane or request.launcher, url = "worktree-launcher://" .. request.token .. "/" .. act .. "/" .. launcher.encode(api.json.encode(data or {})) }, cx)
    end
    function state.choose(query, selected) return state.link("choose", { query = query, selected = selected or 1, base = controller.request.base }) end
    local function event(act, value) return controller:handle({ act = act, value = value }, cx) end
    return controller, source, cx, state, event, infos, sessions, all
end
local function labels(items)
    local result = {}
    for _, item in items do if type(item) == "table" and item.label then result[item.label] = item end end
    return result
end
local controller, source, cx, state, event, infos, sessions, all = fixture(true)
local menu = labels(controller:menu(source))
assert(menu["Move to session…"] and menu["Open worktree…"] and menu["Create worktree…"] and menu["Close…"] and menu["Remove worktree…"])
assert(menu["Remove worktree…"].disabled == true and menu["Remove worktree…"].danger == false, "Blocked removal must be grey, disabled, and have no reason tooltip")
source.main = false
menu = labels(controller:menu(source))
assert(menu["Open worktree…"] and menu["Create worktree…"] and menu["Remove worktree…"].disabled == false and menu["Remove worktree…"].danger == true)
source.status = "Dirty"
assert(labels(controller:menu(source))["Remove worktree…"].disabled == true and labels(controller:menu(source))["Remove worktree…"].danger == false)
source.status = "Clean"
event("worktree-move", source.key)
assert(#controller.request.sessions == 1 and controller.request.sessions[1].id == 2, "Move choices must exclude other hosts and no-op destinations")
event("worktree-move-to", "2")
assert(#state.moved == 2 and state.moved[1].tab == state.moved[2].tab and state.moved[1].focus == false and state.tabName == "Agents", "Moving a worktree must keep its panes together without restarting them")
assert(not state.session and not state.focused, "Moving a background worktree must not steal focus")
controller, source, cx, state, event = fixture(false)
source.panes[2].focused = true
event("worktree-move", source.key)
event("worktree-move-to", "2")
assert(state.session == 2 and state.focused == 2, "Moving the active worktree must follow its focused pane before its empty sidebar closes")
controller, source, cx, state, event = fixture(false)
source.panes[1].focused = true
function cx.layout:move_to_tab(_id, _tab, _options) return false, "locked" end
event("worktree-move", source.key)
event("worktree-move-to", "2")
assert(state.session == 2 and state.focused == 1 and string.find(controller.request.notice, "1 panes moved", 1, true),
    "A later move failure must not strand focus in the emptied source session")
controller, source, cx, state, event, infos, sessions = fixture(false)
event("worktree-close", source.key)
assert(#state.closed == 0, "Opening Close must not close anything")
event("worktree-cancel")
assert(#state.closed == 0 and not controller.request)
event("worktree-close", source.key)
sessions[1].locked = true
event("worktree-confirm")
assert(#state.closed == 0 and string.find(controller.request.notice, "Unlock", 1, true))
sessions[1].locked = false
event("worktree-confirm")
assert(#state.closed == 2 and not controller.request and state.getChanges == 0, "Close must close panes but never mutate Git")
controller, source, cx, state, event, infos = fixture(false)
event("worktree-close", source.key)
local updated = table.clone(source)
updated.panes = { source.panes[1] }
controller.hooks.get = function() return updated end
event("worktree-confirm")
assert(#state.closed == 0 and string.find(controller.request.notice, "pane list changed", 1, true), "Changed pane sets require a new confirmation")
controller, source, cx, state, event, infos = fixture(false)
event("worktree-remove", source.key)
infos[1].busy = true
event("worktree-confirm")
assert(not state.removal and #state.closed == 0 and string.find(controller.request.notice, "Stop running", 1, true))
infos[1].busy = false
infos[1].kind, infos[1].dirty = "file", true
event("worktree-confirm")
assert(not state.removal and string.find(controller.request.notice, "Save pane", 1, true), "Unsaved native buffers must block checkout removal")
infos[1].dirty = false
event("worktree-confirm")
assert(state.removal and #state.closed == 0, "Pane closure must wait for actual checkout removal success")
infos[2].busy = true
assert(state.removal.guard(cx), "Work that starts during Git checks must still block removal")
infos[2].busy = false
state.removal.done(nil, "Hook approval required", cx)
assert(#state.closed == 0 and controller.request.notice == "Hook approval required", "A removal failure must leave panes open")
event("worktree-confirm")
assert(state.removal.guard(cx) == nil)
state.removal.done({ root = source.path }, nil, cx)
assert(#state.closed == 2 and not controller.request)
controller, source, cx, state, event, infos = fixture(false)
event("worktree-remove", source.key)
infos[3] = { pane = 3, cwd = "/repo.feature/new", tab = 12, kind = "terminal" }
event("worktree-confirm")
assert(not state.removal and string.find(controller.request.notice, "New panes", 1, true), "New worktree panes must not be silently removed")
controller, source, cx, state, event, infos, sessions, all = fixture(true)
event("worktree-open", source.key)
assert(#controller.request.choices == 2 and controller.request.choices[2].root == "/repo.other")
state.choose("does-not-exist")
assert(#state.created == 0, "Open must reject missing choices")
state.choose("other")
assert(#state.created == 1 and state.created[1].cwd == "/repo.other" and state.host == 0, "Opening a checkout must create a real session on its host")
event("worktree-create", source.key)
state.link("cancel")
assert(not state.branch and not controller.request, "Cancelling the launcher must not create a checkout")
event("worktree-create", source.key)
state.choose("feature/new")
assert(state.branch == "feature/new" and state.created[#state.created].cwd == "/custom/new")
table.insert(all, { host = 0, path = "/repo.other", panes = { { id = 50, sessionId = 2 } } })
event("worktree-open", source.key)
state.choose("other")
assert(state.focused == 50 and state.session == 2 and #state.created == 2, "Already-open checkouts must be focused rather than duplicated")
controller, source, cx, state, event, infos = fixture(false)
local paneMenu = labels(controller:menu(source, source.panes[2]))
assert(paneMenu["Open worktree…"] and paneMenu["Create worktree…"], "Session entries in linked checkouts must offer repository actions")
assert(paneMenu["Remove worktree…"].id == "worktree-remove=" .. source.key, "Removal must target the whole checkout, never just one pane")
event("worktree-pane-close", "2")
assert(#controller.request.source.panes == 1 and controller.request.source.panes[1].id == 2)
event("worktree-confirm")
assert(#state.closed == 1 and state.closed[1] == 2 and infos[1], "A pane context menu must close only that pane")
controller, source, cx, state, event = fixture(false)
event("worktree-pane-move", "2")
event("worktree-move-to", "2")
assert(#state.moved == 1 and state.moved[1].id == 2, "A pane context menu must move only that pane")
controller, source, cx, state, event = fixture(false)
event("worktree-pane-open", "2")
state.choose("other")
assert(#state.created == 1, "Session context menus must open linked worktrees")
event("worktree-pane-create", "2")
state.choose("feature/child")
assert(state.branch == "feature/child", "Session context menus must create worktrees")
event("worktree-pane-close", "999")
assert(state.toast.text == "Pane is no longer available")
controller, source, cx, state, event = fixture(false)
local remote = { key = "remote", worktrees = { source } }
local remoteMenu = labels(controller:repositoryMenu(remote, false))
assert(remoteMenu.Collapse and remoteMenu["Open worktree…"] and remoteMenu["Create worktree…"])
event("worktree-repo-open", source.key)
state.choose("other")
assert(#state.created == 1, "Remote context menus must open a checkout even when its main worktree has no panes")
event("worktree-repo-create", source.key)
state.choose("feature/remote")
assert(state.branch == "feature/remote")
local same = table.clone(source)
same.key, same.path = "0:/repo.other", "/repo.other"
local other = table.clone(source)
other.key, other.path, other.common = "0:/clone", "/clone", "0:/clone/.git"
remote.worktrees = { source, same, other }
local opens = 0
for _, item in controller:repositoryMenu(remote, true) do
    if type(item) == "table" and string.sub(item.id, 1, 19) == "worktree-repo-open=" then opens += 1 end
end
assert(opens == 2 and labels(controller:repositoryMenu(remote, true)).Expand, "Remote menus must distinguish clones without repeating each linked worktree")
controller, source, cx, state, event = fixture(false)
event("worktree-create", source.key)
state.choose("unopened")
assert(state.checkout == "unopened" and not state.branch and state.created[1].cwd == "/custom/existing", "Existing branches need a checkout, not branch creation")
event("worktree-create", source.key)
state.choose("remote")
assert(state.checkout == "origin/remote" and not state.branch, "Remote branches must retain their remote identity")
event("worktree-repo-create", source.key)
state.link("base")
state.pick({ revision = "main" }, nil, cx)
state.choose("fix/new")
assert(state.base == "main", "Creation must use the base selected in Tern's native picker")
event("worktree-create", source.key)
state.choose("forged", 1)
assert(state.branch == "forged")
event("worktree-create", source.key)
state.link("browse")
assert(state.browsed == source.path and not controller.request, "Browse must open the native Git block and close the launcher")
event("worktree-create", source.key)
local oldBranch = state.branch
controller:link({ pane = 999, url = "worktree-launcher://wrong-token/choose/" .. launcher.encode(controller.api.json.encode({ query = "other-name", selected = 1 })) }, cx)
assert(state.branch == oldBranch, "Links without the active launcher token must not create worktrees")
controller, source, cx, state, event = fixture(false)
event("worktree-create", source.key)
local createSession = cx.sessions.create
function cx.sessions:create(_spec) error("session refused") end
state.choose("fix/retry")
assert(controller.request.opened and controller.request.notice:find("Checkout exists", 1, true), "Session failure must preserve the checkout")
local createdBranch = state.branch
controller.ops.create = function() error("A session retry must not create the checkout again") end
cx.sessions.create = createSession
state.choose("fix/retry")
assert(not controller.request and state.branch == createdBranch and state.created[1].cwd == "/custom/new")
controller, source, cx, state, event, infos = fixture(false)
local listed
controller.ops.list = function(_self, _source, callback) listed = callback end
event("worktree-create", source.key)
state.link("cancel")
assert(not controller.request and not infos[90] and not state.branch, "Loading cancellation must close the launcher without a mutation")
listed(nil, "late error", cx)
assert(not controller.request, "Cancelled discovery must not restore an old launcher")
infos[90] = { pane = 90 }
controller:link({ pane = 90, url = "worktree-launcher://old/ready/7b7d" }, cx)
assert(not infos[90] and infos[1], "A reloaded launcher must close its stale block, not the user's terminal")
print("Passed context menu visibility, grouped moves, close confirmation/cancellation, locks, changed panes, safe removal, native buffers, failures, open/create, and session reuse")

-- Remote hosts: Git actions wait for the host's Git agent, then work like local ones.
controller, source, cx, state, event, infos = fixture(false)
source.localHost, source.host, source.hostName = false, 1, "wsl-docker"
menu = labels(controller:menu(source))
assert(menu["Open worktree…"].disabled == "Waiting for this host's Git agent" and menu["Create worktree…"].disabled, "Remote Git actions must wait for an agent")
assert(menu["Remove worktree…"].disabled == true, "Remote removal must wait for an agent")
assert(not labels(controller:repositoryMenu({ key = "remote", worktrees = { source } }, false))["Open worktree…"])
event("worktree-create", source.key)
assert(not controller.request, "A remote action without an agent must not start")
state.remoteReady = true
menu = labels(controller:menu(source))
assert(not menu["Open worktree…"].disabled and menu["Remove worktree…"].disabled == false, "An agent must enable remote Git actions")
function cx.git:branches(_path) error("The git block engine must not read remote checkouts") end
event("worktree-create", source.key)
assert(state.workerBranches and controller.request.branches[3].name == "origin/remote", "All branches must come from the worker")
assert(state.configuration.browse == false, "The launcher must disable Git block browsing for remote checkouts")
state.link("browse")
assert(not state.browsed and string.find(controller.request.notice, "this machine", 1, true), "Browse must refuse remote checkouts")
state.choose("feature/wsl")
assert(state.branch == "feature/wsl" and state.host == 1, "A remote checkout must open a session on its own host")
controller, source, cx, state, event, infos = fixture(false)
source.localHost, source.host, state.remoteReady = false, 1, true
infos[1].cwd, infos[2].cwd = "\\repo.feature", "\\repo.feature\\src"
source.path, source.panes[1].cwd, source.panes[2].cwd = "/repo.feature", "/repo.feature", "/repo.feature/src"
event("worktree-remove", source.key)
event("worktree-confirm")
assert(state.removal, "Backslash cwds from a Windows client must match their normalized remote paths")
print("Passed remote agent gating, remote branches, remote browse refusal, remote sessions, and backslash pane paths")
