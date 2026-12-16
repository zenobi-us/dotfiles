--!strict
local ui = tern.ui

local model = require("./model")
local tree = require("./rail-tree")
local replicaModel = require("./replicas")
local gitData = require("./git-data")
local gitAgentsModule = require("./git-agents")
local worktreeController = require("./worktree-actions")
type Worktree = model.Worktree

local repos: { model.Repo } = {}
local folded: { [string]: boolean } = {}
local pinned = false
local gitCache = gitData.new(tern)
local gitAgents = gitAgentsModule.new(tern)
-- Set by refresh actions: the next scan request asks remote agents to skip their cache.
local forceRemote = false
local nextDataAt = 0
local dataSignature = ""
local revision = 0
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
        if git then gitCache:invalidate(); forceRemote = true end
        nextDataAt = 0
        revision += 1
    end,
    remote = {
        available = function(host: number): boolean return gitAgents:available(host) end,
        run = function(host: number, argv: { string }, cwd: string, timeout: number, done: (ProcessResult, WindowCx?) -> ())
            gitAgents:run(host, argv, cwd, timeout, done)
        end,
    },
})

local function text(value: string, class: string): Node
    return ui.el("span", { text = value, class = class })
end

local function button(key: string, icon: string, title: string, action: string, pressed: boolean?): Node
    return ui.el("button", {
        key = key, class = "wt-tool" .. (if pressed then " on" else ""),
        title = title, aria = title, attrs = { ["aria-pressed"] = pressed },
        actions = { click = action },
    }, { ui.node("icon", { name = icon }) })
end

local paneTypes: { [string]: { label: string, icon: string } } = {
    terminal = { label = "Terminal", icon = "terminal" },
    agent = { label = "Agent", icon = "brain" },
    plugin = { label = "Plugin", icon = "puzzle" },
    browser = { label = "Browser", icon = "globe" },
    file = { label = "File", icon = "file" },
    git = { label = "Git", icon = "branch" },
    database = { label = "Database", icon = "database" },
    notebook = { label = "Notebook", icon = "note" },
    board = { label = "Board", icon = "kanban" },
    canvas = { label = "Canvas", icon = "canvas" },
    procs = { label = "Processes", icon = "activity" },
    screen = { label = "Screen", icon = "monitor" },
    profile = { label = "Profile", icon = "gauge" },
    carly = { label = "Carly", icon = "message" },
    workplane = { label = "Workplane", icon = "layers" },
}
local unknownType = { label = "Unknown", icon = "help" }


local function paneRows(worktree: Worktree): { Node }
    local rows: { Node } = {}
    for _, pane in worktree.panes do
        local agent = pane.agent
        local label = if pane.name ~= "" then pane.name else (if agent then agent.name else "Pane " .. pane.id)
        local paneType = paneTypes[pane.kind or ""] or unknownType
        local description = paneType.label .. ": " .. label
        local menu = worktreeActions:menu(worktree, pane)
        local head: { Node } = {
            ui.el("button", { key = "focus", class = "wt-select",
                title = description, aria = "Focus " .. description,
                attrs = { ["aria-pressed"] = pane.focused }, actions = { click = "pane=" .. pane.id, menu = menu, hold = menu } }, {
                    ui.el("span", { key = "kind", class = "wt-pane-icon" }, {
                        ui.node("icon", { name = paneType.icon }),
                    }),
                    ui.el("span", { key = "label", class = "wt-pane-label", text = label }),
                }),
        }
        if agent and (agent.status == "Working" or agent.status == "Needs input") then
            table.insert(head, text(agent.status, "wt-status " .. (if agent.status == "Needs input" then "attention" else "working")))
        end
        local children: { Node } = { ui.el("div", { key = "head", class = "wt-pane" }, head) }
        if pane.breadcrumb then
            table.insert(children, ui.el("div", { key = "context", class = "wt-breadcrumb", text = pane.breadcrumb, title = pane.breadcrumb }))
        end
        table.insert(rows, ui.el("section", { key = "pane-" .. pane.id,
            class = "wt-pane-item" .. (if pane.focused then " selected" else ""), aria = label, actions = { menu = menu, hold = menu } }, children))
    end
    return rows
end

local function worktreeView(worktree: Worktree): Node
    local status = worktree.status
    local head: { Node } = {
        button("fold", if folded[worktree.key] then "chev-r" else "chev-up", "Toggle " .. worktree.branch, "fold=" .. worktree.key),
        ui.el("span", { class = "wt-name", text = worktree.branch, title = worktree.hostName .. " · " .. worktree.path }),
    }
    if status and status ~= "Clean" then
        table.insert(head, ui.el("span", { class = "wt-status", text = if string.sub(status, 1, 5) == "Stale" then "Stale" else status, title = status }))
    end
    local menu = worktreeActions:menu(worktree)
    local children: { Node } = { ui.el("div", { key = "head", class = "wt-row", actions = { menu = menu, hold = menu } }, head) }
    if worktree.hint then
        table.insert(children, ui.el("div", { key = "context", class = "wt-breadcrumb", text = worktree.hint, title = worktree.path }))
    end
    if folded[worktree.key] then
        local activity = model.activity(worktree.panes)
        if activity ~= "" then
            table.insert(children, ui.el("div", { key = "activity", class = "wt-activity", text = activity }))
        end
    else
        table.insert(children, ui.el("div", { key = "panes", class = "wt-panes" }, paneRows(worktree)))
    end
    local actionView = worktreeActions:view(worktree)
    if actionView then table.insert(children, actionView) end
    return ui.el("section", { key = worktree.key, class = "wt-worktree", aria = worktree.branch .. ", " .. worktree.path }, children)
end

local function sidebarView(): Node
    local body: { Node } = {}
    for _, repo in repos do
        local worktrees: { Node } = {}
        if not folded[repo.key] then
            for _, worktree in repo.worktrees do table.insert(worktrees, worktreeView(worktree)) end
        end
        local head: { Node } = {
            button("fold", if folded[repo.key] then "chev-r" else "chev-up", "Toggle " .. repo.name, "fold=" .. repo.key),
            ui.el("span", { class = "wt-name", text = repo.label, title = repo.name }),
        }
        for _, host in repo.hosts do
            table.insert(head, ui.el("span", { key = "host-" .. host.id, class = "wt-host-badge", text = host.name, title = "Session host: " .. host.name }))
        end
        local menu = worktreeActions:repositoryMenu(repo, folded[repo.key] == true)
        table.insert(body, ui.el("section", { key = repo.key, class = "wt-repo", aria = repo.name }, {
            ui.el("div", { key = "head", class = "wt-repo-head", actions = { menu = menu, hold = menu } }, head),
            ui.el("div", { key = "worktrees", class = "wt-worktrees" }, worktrees),
        }))
    end
    if #body == 0 then table.insert(body, text("No open worktree panes", "wt-path")) end
    return ui.el("aside", { key = "sidebar", class = "wt-sidebar" .. (if pinned then " pinned" else ""), aria = "Worktrees grouped by Git remote" }, {
        ui.el("header", { class = "wt-head" }, {
            text("Worktrees", "wt-title"),
            button("pin", "pin", "Keep controls visible", "pin", pinned),
            button("refresh", "refresh", "Refresh worktree data", "refresh"),
            button("collapse", "chev-r", "Collapse all groups", "collapse"),
            button("expand", "chev", "Expand all groups", "expand"),
            button("hide", "sidebar", "Hide worktree sidebar", "hide"),
        }),
        ui.el("nav", { key = "repos", class = "wt-repos", aria = "Git remotes, worktrees, and panes" }, body),
    })
end

local title = "Worktrees"
local enabled = true
local initialized = false
local stateKey = ""
local ratio = 0.22
local columns = 180
local opening = false
local scheduled = false
local painted: { [number]: number } = {}
local knownShares: { [number]: number } = {}
local widthTargets: { [number]: number } = {}
local terminals: { [number]: number } = {}
local replicas = replicaModel.new()

local function save()
    tern.kv.set(stateKey, { enabled = enabled, folded = folded, pinned = pinned, ratio = ratio, mounts = replicas:snapshot() })
end

local function initialize(cx: WindowCx)
    if initialized then return end
    stateKey = "window:" .. cx:window_key()
    local saved = tern.kv.get(stateKey)
    if type(saved) == "table" then
        enabled = saved.enabled ~= false
        folded = saved.folded or {}
        pinned = saved.pinned == true
        ratio = saved.ratio or ratio
        replicas = replicaModel.new(saved.mounts)
    end
    initialized = true
end

local function rails(cx: WindowCx): ({ [number]: number }, { [number]: boolean })
    local tabs: { [number]: number } = {}
    local owned: { [number]: boolean } = {}
    local changed = false
    for _, canvas in cx.canvas:list() do
        if canvas.owner == tern.plugin.id then
            local tab = cx.session:tab_of(canvas.pane)
            if tab then
                local existing = replicas.entries[tab]
                if not existing then
                    replicas:reserve(tab)
                    replicas:allocated(tab, canvas.pane)
                    changed = true
                elseif existing.pane ~= canvas.pane then
                    cx.layout:close(canvas.pane)
                end
            end
        end
    end
    for tab, entry in replicas.entries do
        local pane = entry.pane
        if pane then
            owned[pane] = true
            local present = cx.session:pane(pane) ~= nil
            local actualTab = if present then cx.session:tab_of(pane) else nil
            local state = replicas:observe(tab, present, actualTab)
            if state == "live" then
                tabs[tab] = pane
            elseif state == "misplaced" then
                cx.layout:close(pane)
                cx:toast("info", "This tab cannot hold a sidebar", "No replacement panes will be opened in this tab.")
                changed = true
            elseif state == "missing" then
                changed = true
            end
        end
    end
    if changed then save() end
    return tabs, owned
end

local function drain(cx: WindowCx)
    local changed = false
    for tab, entry in replicas.entries do
        local pane = entry.pane
        if pane and cx.session:pane(pane) then
            replicas:forget(tab)
            cx.layout:close(pane)
            changed = true
        elseif not pane or entry.published then
            replicas:forget(tab)
            changed = true
        end
    end
    if changed then save() end
end

local function isContent(cx: WindowCx, pane: number, owned: { [number]: boolean }): boolean
    if owned[pane] then return false end
    local info = cx.session:pane(pane)
    if not info then return false end
    if info.program ~= "tern.canvas" then return true end
    local canvas = cx.canvas:get(pane)
    if not canvas or canvas.owner == "workspaces-sidebar" or not canvas.view then return false end
    if canvas.view.k ~= "col" then return true end
    local children: { Node } = canvas.view.c or {}
    for _, child in children do
        if not child.p or child.p.key ~= "__canvas" then return true end
    end
    return false
end

local function findContent(cx: WindowCx, root: TabTree?, owned: { [number]: boolean }): number?
    if not root then return nil end
    if root.pane then return if isContent(cx, root.pane, owned) then root.pane else nil end
    return findContent(cx, root[1], owned) or findContent(cx, root[2], owned)
end

local function content(cx: WindowCx, tab: number, owned: { [number]: boolean }): number?
    local previous = terminals[tab]
    if previous and cx.session:tab_of(previous) == tab and isContent(cx, previous, owned) then return previous end
    local layout = cx.session:layout(tab)
    if layout and layout.focus and isContent(cx, layout.focus, owned) then return layout.focus end
    return if layout then findContent(cx, layout.root, owned) else nil
end

local function returnFocus(cx: WindowCx, pane: number, owned: { [number]: boolean })
    if not owned[pane] or cx.session:focused() ~= pane then return end
    local tab = cx.session:tab_of(pane)
    local target = if tab then content(cx, tab, owned) else nil
    if target then cx.layout:focus(target) end
end

local function refreshData(cx: WindowCx, owned: { [number]: boolean })
    if tern.now() < nextDataAt then return end
    nextDataAt = tern.now() + 1000
    local panes = cx.session:panes()
    local ignored = table.clone(owned)
    local request = worktreeActions.request
    if request and request.launcher then ignored[request.launcher] = true end
    for _, pane in panes do
        if not isContent(cx, pane.pane, owned) then ignored[pane.pane] = true end
    end
    for pane in gitAgents:panes(cx) do ignored[pane] = true end
    local directories = gitCache:refresh(cx, ignored)
    gitAgents:sync(cx, gitCache.wanted, forceRemote)
    forceRemote = false
    local snapshot = model.build({
        panes = panes, tabs = cx.session:tabs(), sessions = cx.sessions:list(), hosts = cx.hosts:list(),
        agents = cx.agents:list(), directories = directories,
        owned = ignored, focused = cx.session:focused(),
    })
    local signature = tern.json.encode(snapshot)
    if signature ~= dataSignature then
        dataSignature, repos = signature, snapshot
        revision += 1
    end
end

local function focusPane(cx: WindowCx, pane: number)
    local tabId = cx.session:tab_of(pane)
    if tabId then
        for _, tab in cx.session:tabs() do
            if tab.id == tabId then cx.sessions:switch(tab.session); break end
        end
    end
    if cx.session:pane(pane) then cx.layout:focus(pane) end
end


local function mount(cx: WindowCx, tab: number, owned: { [number]: boolean })
    if opening or replicas.entries[tab] then return end
    local target = content(cx, tab, owned)
    if not target then return end
    if not replicas:reserve(tab) then return end
    save()
    opening = true
    local pane, err = cx.canvas:open({
        title = title, view = ui.col({ sidebarView() }), target = target, dir = "left", ratio = ratio, focus = false,
    })
    replicas:allocated(tab, pane)
    save()
    opening = false
    if not pane then
        cx:toast("error", "Could not mount worktree sidebar", err)
        return
    end
    terminals[tab] = target
end

local function syncWidth(cx: WindowCx, pane: number, tab: number)
    if widthTargets[pane] == ratio then return end
    local layout = cx.session:layout(tab)
    local current = if layout then tree.share(layout.root, pane) else nil
    if not current then return end
    for _ = 1, 4 do
        local difference = ratio - current
        if math.abs(difference) <= 0.01 then break end
        local cells = math.round(difference * columns)
        if cells == 0 or not cx.layout:resize(pane, "right", cells) then break end
        local after = cx.session:layout(tab)
        local actual = if after then tree.share(after.root, pane) else nil
        if not actual or math.abs(actual - current) <= 0.001 then break end
        columns = math.clamp(math.abs(cells / (actual - current)), 40, 600)
        current = actual
    end
    knownShares[pane] = current
    widthTargets[pane] = ratio
end

local backgroundCursor = 0

local function updateRail(cx: WindowCx, tab: number, pane: number, owned: { [number]: boolean }, active: number?, view: Node?): Node?
    if not cx.canvas:get(pane) then return view end
    local layout = cx.session:layout(tab)
    if not layout or not content(cx, tab, owned) then
        replicas:forget(tab)
        save()
        cx.layout:close(pane)
        painted[pane], knownShares[pane], widthTargets[pane] = nil, nil, nil
        return view
    end
    if tab ~= active and layout.focus and owned[layout.focus] then
        local target = content(cx, tab, owned)
        if target then cx.layout:move(target, pane, "right", { focus = false }) end
    end
    if painted[pane] ~= revision then
        local updated = view or sidebarView()
        view = updated
        cx.canvas:set(pane, { title = title, view = ui.col({ updated }) })
        painted[pane] = revision
    end
    syncWidth(cx, pane, tab)
    return view
end

local function sync(cx: WindowCx, premount: boolean)
    initialize(cx)
    if opening then return end
    if not enabled then drain(cx); return end
    local tabs, owned = rails(cx)
    local focused = cx.session:focused()
    refreshData(cx, owned)
    local active = if focused then cx.session:tab_of(focused) else nil
    if focused then returnFocus(cx, focused, owned) end
    local activePane = if active then tabs[active] else nil
    if activePane and active then
        local layout = cx.session:layout(active)
        local current = if layout then tree.share(layout.root, activePane) else nil
        local previous = knownShares[activePane]
        if current and previous and math.abs(current - previous) > 0.01 then
            ratio = current
            widthTargets[activePane] = ratio
            save()
        end
    end
    local started = tern.now()
    local view: Node? = nil
    if active and activePane then
        view = updateRail(cx, active, activePane, owned, active, view)
    elseif active and not replicas.entries[active] then
        mount(cx, active, owned)
        return
    end
    local allTabs = cx.session:tabs()
    for _ = 1, #allTabs do
        backgroundCursor = backgroundCursor % #allTabs + 1
        local tab = allTabs[backgroundCursor].id
        if tab ~= active then
            local pane = tabs[tab]
            if pane then
                view = updateRail(cx, tab, pane, owned, active, view)
            elseif premount and not replicas.entries[tab] then
                mount(cx, tab, owned)
                return
            end
            if tern.now() - started > 15 then return end
        end
    end
end

local function tick(cx: WindowCx?)
    scheduled = false
    if not cx then return end
    sync(cx, true)
    if enabled or next(replicas.entries) ~= nil then
        scheduled = true
        tern.timer(300, tick)
    end
end

local function schedule()
    if not scheduled then
        scheduled = true
        tern.timer(100, tick)
    end
end

local function toggle(cx: WindowCx)
    initialize(cx)
    enabled = not enabled
    save()
    if enabled then
        for tab, entry in replicas.entries do
            if entry.blocked and (not entry.pane or not cx.session:pane(entry.pane)) then replicas:forget(tab) end
        end
        sync(cx, false)
        schedule()
    else
        local _, owned = rails(cx)
        local focused = cx.session:focused()
        if focused then returnFocus(cx, focused, owned) end
        drain(cx)
        painted, knownShares, widthTargets = {}, {}, {}
        if next(replicas.entries) ~= nil then schedule() end
    end
    tern.chrome.refresh()
end

tern.route.link(function(link, cx)
    local received = gitAgents:link(link, gitCache, cx)
    if received then
        nextDataAt = 0
        if enabled then schedule() end
        return received
    end
    return worktreeActions:link(link, cx)
end)

tern.on("canvas_action", function(ev, cx)
    if ev.owner ~= tern.plugin.id then return false end
    initialize(cx)
    local _, owned = rails(cx)
    returnFocus(cx, ev.pane, owned)
    if string.sub(ev.act, 1, 9) == "worktree-" then
        nextDataAt = 0
        refreshData(cx, owned)
        if worktreeActions:handle(ev, cx) then
            local request = worktreeActions.request
            if request then
                for _, repo in repos do
                    for _, worktree in repo.worktrees do
                        if worktree.key == request.source.key then folded[repo.key] = nil end
                    end
                end
            end
            save()
            sync(cx, false)
            schedule()
            return true
        end
    end
    if ev.act == "hide" or ev.act == "toggle" then toggle(cx); return true
    elseif ev.act == "pin" then pinned = not pinned
    elseif ev.act == "fold" and ev.value then folded[ev.value] = not folded[ev.value]
    elseif ev.act == "collapse" or ev.act == "expand" then
        local collapsed = ev.act == "collapse"
        for _, repo in repos do
            folded[repo.key] = collapsed
            for _, worktree in repo.worktrees do
                folded[worktree.key] = collapsed
            end
        end
    elseif ev.act == "pane" and ev.value then
        local pane = tonumber(ev.value)
        if pane and not owned[pane] then focusPane(cx, pane) end
        nextDataAt = 0
    elseif ev.act == "refresh" then
        gitCache:invalidate()
        forceRemote = true
        nextDataAt = 0
    else return false end
    revision += 1
    save()
    sync(cx, false)
    schedule()
    tern.chrome.refresh()
    return true
end)

tern.on("focus", function(ev, cx)
    initialize(cx)
    local _, owned = rails(cx)
    local tab = cx.session:tab_of(ev.pane)
    if tab and not owned[ev.pane] then terminals[tab] = ev.pane end
    nextDataAt = 0
    returnFocus(cx, ev.pane, owned)
    sync(cx, false)
    if enabled then schedule() end
end)
tern.on("tab_created", function(_ev, cx)
    sync(cx, false)
    if enabled then schedule() end
end)
tern.on("pane_closed", function(ev, cx)
    nextDataAt = 0
    initialize(cx)
    if replicas:closed(ev.pane) then save() end
    painted[ev.pane], knownShares[ev.pane] = nil, nil
    widthTargets[ev.pane] = nil
    if enabled or next(replicas.entries) ~= nil then schedule() end
end)
tern.on("tab_closed", function(ev, cx)
    initialize(cx)
    replicas:forget(ev.tab)
    terminals[ev.tab] = nil
    save()
end)
for _, event in { "pane_created", "cwd", "title", "agent_state", "agent_finished", "session_ended" } do
    tern.on(event, function(_ev, _cx)
        nextDataAt = 0
        if enabled then schedule() end
    end)
end
tern.on("command_finished", function(_ev, _cx)
    gitCache:invalidate()
    forceRemote = true
    nextDataAt = 0
    if enabled then schedule() end
end)
tern.command({ id = "toggle", title = "Toggle worktree sidebar in every tab", icon = "sidebar", run = toggle })
schedule()
tern.chrome.widget("toggle", {
    name = "Worktrees", description = "Browse live worktrees grouped by Git remote", icon = "branch",
    render = function(_pane)
        return { text = "Worktrees", title = "Toggle live worktree sidebar in every session and tab", command = "plugin.worktree-sidebar-demo.toggle" }
    end,
})
