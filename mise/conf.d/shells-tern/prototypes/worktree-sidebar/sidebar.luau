--!strict
-- Restricted panel UI. The window supplies data and menus and handles every privileged action.
local previous: { [string]: any } = {}
local bindings: { [string]: { action: string?, menu: { any }? } } = {}
local nodeKeys: { [string]: string } = {}
local nextKey = 0

-- Native UI keys have a 128-byte limit; paths and remotes are unbounded model identities.
local function nodeKey(identity: string): string
    local key = nodeKeys[identity]
    if not key then
        nextKey += 1
        key = "item" .. nextKey
        nodeKeys[identity] = key
    end
    return key
end

local paneTypes = {
    terminal = { "Terminal", "terminal" }, agent = { "Agent", "brain" }, plugin = { "Plugin", "puzzle" },
    browser = { "Browser", "globe" }, file = { "File", "file" }, git = { "Git", "branch" },
    database = { "Database", "database" }, notebook = { "Notebook", "note" }, board = { "Board", "kanban" },
    canvas = { "Canvas", "canvas" }, procs = { "Processes", "activity" }, screen = { "Screen", "monitor" },
    profile = { "Profile", "gauge" }, carly = { "Carly", "message" }, workplane = { "Workplane", "layers" },
}

local function render(ui: PaneUI, data: any)
    local seen: { [string]: any } = {}
    local children: { [string]: { string } } = {}
    bindings = {}
    local function element(key: string, parent: string, tag: string, class: string?, text: string?, attrs: { [string]: any }?, action: string?, menu: { any }?): string
        local old = previous[key]
        if not old then ui.el(key, parent, tag) end
        local props: { [string]: any } = attrs or {}
        if not old or old.class ~= class then ui.classes(key, class or "") end
        if text ~= nil and (not old or old.text ~= text) then ui.text(key, text) end
        for name, value in props do
            if not old or old.attrs[name] ~= value then ui.attr(key, name, tostring(value)) end
        end
        if old then for name in old.attrs do if props[name] == nil then ui.unset(key, name) end end end
        if action or menu then
            bindings[key] = { action = action, menu = menu }
            if action and (not old or not old.action) then ui.bind(key, "click") end
            if menu and (not old or not old.menu) then
                ui.bind(key, "contextmenu")
                ui.shortcut(key, "shift+f10", "menu")
            end
        end
        local order = children[parent] or {}
        children[parent] = order
        table.insert(order, key)
        seen[key] = { parent = parent, class = class, text = text, attrs = props, action = action, menu = menu ~= nil }
        return key
    end
    local function icon(key: string, parent: string, name: string)
        element(key, parent, "span", "wt-pane-icon", nil, { ["aria-hidden"] = "true" })
        if not previous[key] or previous[key].icon ~= name then ui.icon(key, name) end
        seen[key].icon = name
    end
    local function button(key: string, parent: string, name: string, title: string, act: string, pressed: boolean?)
        element(key, parent, "button", "wt-tool" .. (if pressed then " on" else ""), nil,
            { title = title, ["aria-label"] = title, ["aria-pressed"] = if pressed ~= nil then tostring(pressed) else nil }, act)
        icon(key .. "/icon", key, name)
    end
    local function label(key: string, parent: string, text: string, class: string?)
        element(key, parent, "span", class, text)
    end
    local function actionView(worktree: any)
        local request = data.action
        if not request or request.key ~= worktree.key then return end
        local root = element("action", nodeKey(worktree.key), "div", "wt-worktree-action", nil, { ["aria-label"] = "Worktree action" })
        local line = 0
        local function notice(text: string)
            line += 1
            element(root .. "/line" .. line, root, "div", "wt-action-notice", text)
        end
        local function choice(key: string, text: string, act: string, danger: boolean?)
            element(root .. "/" .. key, root, "button", "wt-select wt-destination" .. (if danger then " wt-danger" else ""), text,
                if request.busy then { disabled = "true" } else {}, act)
        end
        if request.kind == "move" then
            notice("Move " .. #request.names .. " panes to session")
            for _, session in request.sessions do choice("session" .. session.id, session.name .. " · " .. session.id, "worktree-move-to=" .. session.id) end
        elseif request.kind == "open" or request.kind == "create" then notice("Opening worktree launcher…")
        elseif request.kind == "close" or request.kind == "remove" then
            notice(if request.kind == "close" then "Close " .. #request.names .. " panes?" else "Remove " .. request.branch .. "?")
            notice(request.path)
            notice(if request.kind == "close" then "Ends these panes' programs and discards unsaved pane edits. Files on disk and the Git checkout stay intact."
                else "Removes the checkout and closes its idle panes. Keeps the branch. Dirty checkouts and running work are refused; other processes are not stopped.")
            for _, name in request.names do notice(name) end
            choice("confirm", if request.kind == "close" then "Close panes" else "Remove worktree", "worktree-confirm", true)
        end
        if request.notice then notice(request.notice) end
        if request.busy then notice("Working…") else choice("cancel", "Cancel", "worktree-cancel") end
    end

    element("sidebar", "", "aside", "wt-sidebar" .. (if data.pinned then " pinned" else ""), nil, { ["aria-label"] = "Worktrees grouped by Git remote" })
    element("head", "sidebar", "header", "wt-head")
    label("title", "head", "Worktrees", "wt-title")
    button("pin", "head", "pin", "Keep controls visible", "pin", data.pinned)
    button("refresh", "head", "refresh", "Refresh worktree data", "refresh")
    button("collapse", "head", "chev-r", "Collapse all groups", "collapse")
    button("expand", "head", "chev", "Expand all groups", "expand")
    button("hide", "head", "sidebar", "Hide worktree panel", "hide")
    element("repos", "sidebar", "nav", "wt-repos", nil, { ["aria-label"] = "Git remotes, worktrees, and panes" })
    if #data.repos == 0 then label("empty", "repos", "No open worktree panes", "wt-path") end
    for _, repo in data.repos do
        local key = nodeKey(repo.key)
        element(key, "repos", "section", "wt-repo", nil, { ["aria-label"] = repo.name })
        element(key .. "/head", key, "div", "wt-repo-head", nil, { tabindex = "0" }, nil, data.menus[repo.key])
        button(key .. "/fold", key .. "/head", if data.folded[repo.key] then "chev-r" else "chev-up", "Toggle " .. repo.name, "fold=" .. repo.key)
        element(key .. "/name", key .. "/head", "span", "wt-name", repo.label, { title = repo.name })
        for _, host in repo.hosts do
            element(key .. "/host" .. host.id, key .. "/head", "span", "wt-host-badge", host.name, { title = "Session host: " .. host.name })
        end
        element(key .. "/worktrees", key, "div", "wt-worktrees")
        if data.folded[repo.key] then continue end
        for _, worktree in repo.worktrees do
            local wk = nodeKey(worktree.key)
            element(wk, key .. "/worktrees", "section", "wt-worktree", nil, { ["aria-label"] = worktree.branch .. ", " .. worktree.path })
            element(wk .. "/head", wk, "div", "wt-row", nil, { tabindex = "0" }, nil, data.menus[worktree.key])
            button(wk .. "/fold", wk .. "/head", if data.folded[worktree.key] then "chev-r" else "chev-up", "Toggle " .. worktree.branch, "fold=" .. worktree.key)
            element(wk .. "/name", wk .. "/head", "span", "wt-name", worktree.branch, { title = worktree.hostName .. " · " .. worktree.path })
            local status = worktree.status
            if status and status ~= "Clean" then
                element(wk .. "/status", wk .. "/head", "span", "wt-status", if string.sub(status, 1, 5) == "Stale" then "Stale" else status, { title = status })
            end
            if worktree.hint then element(wk .. "/hint", wk, "div", "wt-breadcrumb", worktree.hint, { title = worktree.path }) end
            if data.folded[worktree.key] then
                if worktree.activity and worktree.activity ~= "" then element(wk .. "/activity", wk, "div", "wt-activity", worktree.activity) end
            else
                element(wk .. "/panes", wk, "div", "wt-panes")
                for _, pane in worktree.panes do
                    local pk = "pane:" .. pane.id
                    local agent = pane.agent
                    local name = if pane.name ~= "" then pane.name else (if agent then agent.name else "Pane " .. pane.id)
                    local kind = paneTypes[pane.kind or ""] or { "Unknown", "help" }
                    local description = kind[1] .. ": " .. name
                    element(pk, wk .. "/panes", "section", "wt-pane-item" .. (if pane.focused then " selected" else ""), nil, { ["aria-label"] = name })
                    element(pk .. "/head", pk, "div", "wt-pane")
                    element(pk .. "/focus", pk .. "/head", "button", "wt-select", nil,
                        { title = description, ["aria-label"] = "Focus " .. description, ["aria-pressed"] = tostring(pane.focused) }, "pane=" .. pane.id, data.menus[pk])
                    icon(pk .. "/icon", pk .. "/focus", kind[2])
                    label(pk .. "/name", pk .. "/focus", name, "wt-pane-label")
                    if agent and (agent.status == "Working" or agent.status == "Needs input") then
                        label(pk .. "/status", pk .. "/head", agent.status, "wt-status " .. (if agent.status == "Needs input" then "attention" else "working"))
                    end
                    if pane.breadcrumb then element(pk .. "/hint", pk, "div", "wt-breadcrumb", pane.breadcrumb, { title = pane.breadcrumb }) end
                end
            end
            actionView(worktree)
        end
    end
    for parent, order in children do
        local old = previous[parent] and previous[parent].children or {}
        local same = #old == #order
        if same then for i, key in order do if old[i] ~= key then same = false; break end end end
        if not same then
            local before = nil
            for i = #order, 1, -1 do ui.insert(order[i], parent, before); before = order[i] end
        end
        if seen[parent] then seen[parent].children = order end
    end
    -- Move surviving keyed nodes before removing their former parents.
    for key, old in previous do
        if not seen[key] and (old.parent == "" or seen[old.parent]) then ui.remove(key) end
    end
    for identity, key in nodeKeys do
        if not seen[key] then nodeKeys[identity] = nil end
    end
    previous = seen
end

return {
    mount = render,
    update = render,
    event = function(ui: PaneUI, ev: PaneEvent)
        local binding = bindings[ev.key]
        if not binding then return end
        if ev.ev == "contextmenu" or (ev.ev == "shortcut" and ev.value == "menu") then
            if not binding.menu then return end
            local rows = {}
            for _, item in binding.menu do
                table.insert(rows, if type(item) == "string" then item else {
                    id = item.id, label = item.label, disabled = item.disabled ~= nil and item.disabled ~= false, destructive = item.danger == true,
                })
            end
            ui.menu(ev.key, rows, if ev.ev == "contextmenu" then { x = ev.clientX, y = ev.clientY } else nil)
        elseif ev.ev == "menu" then
            local items: { any } = binding.menu or {}
            for _, item in items do
                if type(item) == "table" and item.id == ev.value and not item.disabled then ui.send("action", "action", item.id); break end
            end
        elseif ev.ev == "click" and binding.action then ui.send("action", "action", binding.action) end
    end,
}
