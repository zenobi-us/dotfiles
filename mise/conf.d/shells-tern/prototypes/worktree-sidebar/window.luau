--!strict
-- The window owns host-qualified data and actions. Tern owns the sidebar's placement and lifetime.
local model = require("./model")
local gitAgentsModule = require("./git-agents")
local worktreeController = require("./worktree-actions")
type Worktree = model.Worktree

local PANEL = "worktrees"
local repos: { model.Repo } = {}
local folded: { [string]: boolean } = {}
local pinned = false
local enabled = true
local initialized = false
local mounted = false
local stateKey = ""
local scheduled = false
local nextDataAt = 0
local forceScan = false
local lastModel = ""
local gitAgents = gitAgentsModule.new(tern)
local worktreeActions = worktreeController.new(tern, {
    get = function(key: string): Worktree?
        for _, repo in repos do for _, item in repo.worktrees do if item.key == key then return item end end end
        return nil
    end,
    all = function(): { Worktree }
        local items: { Worktree } = {}
        for _, repo in repos do for _, item in repo.worktrees do table.insert(items, item) end end
        return items
    end,
    changed = function(git: boolean)
        if git then forceScan = true end
        nextDataAt = 0
    end,
    workers = {
        available = function(host: number): boolean return gitAgents:available(host) end,
        run = function(host: number, argv: { string }, cwd: string, timeout: number, done: (ProcessResult, WindowCx?) -> ())
            gitAgents:run(host, argv, cwd, timeout, done)
        end,
    },
})

local function save()
    tern.kv.set(stateKey, { enabled = enabled, folded = folded, pinned = pinned })
end

local function initialize(cx: WindowCx)
    if initialized then return end
    stateKey = "window:" .. cx:window_key()
    local saved = tern.kv.get(stateKey)
    if type(saved) == "table" then
        enabled = saved.enabled ~= false
        folded = saved.folded or {}
        pinned = saved.pinned == true
        -- Retire only this window's recorded canvas replicas during the native-panel cutover.
        for _, entry in saved.mounts or {} do
            local info = entry.pane and cx.session:pane(entry.pane)
            if info and info.program == "tern.canvas" then cx.layout:close(entry.pane) end
        end
    end
    initialized = true
    save()
end

local function refreshData(cx: WindowCx)
    if tern.now() < nextDataAt then return end
    nextDataAt = tern.now() + 1000
    local ignored = gitAgents:panes(cx)
    local request = worktreeActions.request
    if request and request.launcher then ignored[request.launcher] = true end
    -- Other plugins' canvases are window chrome, not occupied worktrees.
    for _, canvas in cx.canvas:list() do ignored[canvas.pane] = true end
    local directories = gitAgents:refresh(cx, ignored, forceScan)
    for pane in gitAgents:panes(cx) do ignored[pane] = true end
    forceScan = false
    repos = model.build({
        panes = cx.session:panes(), tabs = cx.session:tabs(), sessions = cx.sessions:list(), hosts = cx.hosts:list(),
        agents = cx.agents:list(), directories = directories, owned = ignored, focused = cx.session:focused(),
    })
end

local function panelModel(): any
    local menus: { [string]: { any } } = {}
    for _, repo in repos do
        menus[repo.key] = worktreeActions:repositoryMenu(repo, folded[repo.key] == true)
        for _, worktree in repo.worktrees do
            menus[worktree.key] = worktreeActions:menu(worktree)
            for _, pane in worktree.panes do menus["pane:" .. pane.id] = worktreeActions:menu(worktree, pane) end
        end
    end
    local action = nil
    local request = worktreeActions.request
    if request and not request.launcher then
        local names = {}
        for _, pane in request.source.panes do table.insert(names, pane.name) end
        action = { key = request.source.key, kind = request.kind, path = request.source.path, branch = request.source.branch,
            names = names, sessions = request.sessions, notice = request.notice, busy = request.busy }
    end
    return { repos = repos, folded = folded, pinned = pinned, menus = menus, action = action }
end

local sync: (WindowCx) -> ()
local schedule: () -> ()

local function toggle(cx: WindowCx)
    initialize(cx)
    enabled = not enabled
    save()
    sync(cx)
    if enabled then schedule() end
    tern.chrome.refresh()
end

local function action(ev: { key: string, ev: string, value: string, [string]: any }, cx: WindowCx)
    if ev.ev ~= "action" then return end
    initialize(cx)
    local matched, value = string.match(ev.value, "^([^=]+)=(.*)$")
    local act: string = matched or ev.value
    if string.sub(act, 1, 9) == "worktree-" then
        nextDataAt = 0
        refreshData(cx)
        if not worktreeActions:handle({ act = act, value = value }, cx) then return end
        local request = worktreeActions.request
        if request then
            for _, repo in repos do
                for _, worktree in repo.worktrees do
                    if worktree.key == request.source.key then folded[repo.key] = nil end
                end
            end
        end
    elseif act == "hide" then toggle(cx); return
    elseif act == "pin" then pinned = not pinned
    elseif act == "fold" and value then folded[value] = not folded[value]
    elseif act == "collapse" or act == "expand" then
        for _, repo in repos do
            folded[repo.key] = act == "collapse"
            for _, worktree in repo.worktrees do folded[worktree.key] = act == "collapse" end
        end
    elseif act == "pane" and value then
        local pane = tonumber(value)
        if pane and cx.session:pane(pane) then
            local tabId = cx.session:tab_of(pane)
            for _, tab in cx.session:tabs() do
                if tab.id == tabId then cx.sessions:switch(tab.session); break end
            end
            cx.layout:focus(pane)
        end
        nextDataAt = 0
    elseif act == "refresh" then forceScan, nextDataAt = true, 0
    else return end
    save()
    sync(cx)
    schedule()
end

sync = function(cx: WindowCx)
    initialize(cx)
    if not enabled then
        if mounted then tern.ui.unmount(PANEL); mounted = false; lastModel = "" end
        return
    end
    refreshData(cx)
    local data = panelModel()
    local encoded = tern.json.encode(data)
    if not mounted then
        mounted = true
        lastModel = encoded
        tern.ui.mount(PANEL, {
            ui = "sidebar", slot = "sidebar.panel", model = data, event = action,
            closed = function(reason, err, fresh)
                mounted, enabled, lastModel = false, false, ""
                save()
                if reason == "failed" then fresh:toast("error", "Worktree panel failed", err) end
                tern.chrome.refresh()
            end,
        })
    elseif encoded ~= lastModel then
        lastModel = encoded
        tern.ui.update(PANEL, data)
    end
end

local function tick(cx: WindowCx?)
    scheduled = false
    if not cx then return end
    sync(cx)
    if enabled then schedule() end
end
schedule = function()
    if scheduled then return end
    scheduled = true
    tern.timer(300, tick)
end

tern.route.link(function(link, cx)
    local received = gitAgents:link(link, cx)
    if received then
        nextDataAt = 0
        if enabled then schedule() end
        return received
    end
    return worktreeActions:link(link, cx)
end)
for _, event in { "focus", "tab_created", "tab_closed", "pane_created", "pane_closed", "cwd", "title", "agent_state", "agent_finished", "session_ended" } do
    tern.on(event, function(_ev, _cx)
        nextDataAt = 0
        if enabled then schedule() end
    end)
end
tern.on("command_finished", function(_ev, _cx)
    forceScan, nextDataAt = true, 0
    if enabled then schedule() end
end)
tern.command({ id = "toggle", title = "Toggle worktree panel", icon = "sidebar", run = toggle })
tern.chrome.widget("toggle", {
    name = "Worktrees", description = "Browse live worktrees grouped by Git remote", icon = "branch",
    render = function(_pane)
        return { text = "Worktrees", title = "Toggle worktree panel", command = "plugin.worktree-sidebar-demo.toggle" }
    end,
})
schedule()
