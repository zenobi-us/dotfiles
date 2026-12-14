--!strict
local model = require("./model")
local operations = require("./worktree-ops")
type Worktree = model.Worktree
type Pane = model.Pane
type Checkout = model.Checkout
export type Hooks = { get: (string) -> Worktree?, all: () -> { Worktree }, changed: (boolean) -> () }
type Request = { kind: string, source: Worktree, paneId: number?, choices: { Checkout }, sessions: { ManagedSession }, notice: string?, busy: boolean }
export type Controller = {
    api: typeof(tern), hooks: Hooks, ops: operations.Operations, request: Request?,
    menu: (self: Controller, source: Worktree, pane: Pane?) -> { any },
    repositoryMenu: (self: Controller, source: model.Repo, folded: boolean) -> { any },
    view: (self: Controller, source: Worktree) -> Node?,
    handle: (self: Controller, ev: CanvasAction, cx: WindowCx) -> boolean,
}

local function menu(_self: Controller, source: Worktree, pane: Pane?): { any }
    local prefix = if pane then "worktree-pane-" else "worktree-"
    local target = if pane then tostring(pane.id) else source.key
    local items: { any } = { { id = prefix .. "move=" .. target, label = "Move to session…" } }
    if source.main == true or pane then
        local reason = if not source.localHost then "Git operations are unavailable on this host"
            elseif not source.common then "Git metadata is unavailable" else nil
        table.insert(items, { id = prefix .. "open=" .. target, label = "Open worktree…", disabled = reason })
        table.insert(items, { id = prefix .. "create=" .. target, label = "Create worktree…", disabled = reason })
    end
    table.insert(items, "-")
    table.insert(items, { id = prefix .. "close=" .. target, label = "Close…", danger = true })
    local disabled = not source.localHost or source.main ~= false or not source.common or source.status ~= "Clean"
    table.insert(items, { id = "worktree-remove=" .. source.key, label = "Remove worktree…", danger = not disabled, disabled = disabled })
    return items
end
local function repositoryMenu(_self: Controller, repo: model.Repo, folded: boolean): { any }
    local items: { any } = { { id = "fold=" .. repo.key, label = if folded then "Expand" else "Collapse" } }
    local sources: { Worktree } = {}
    local included: { [string]: boolean } = {}
    for _, item in repo.worktrees do
        if not item.localHost or not item.common then continue end
        local key = model.location(item.host, item.common)
        if not included[key] then included[key] = true; table.insert(sources, item) end
    end
    if #sources > 0 then table.insert(items, "-") end
    for _, source in sources do
        local suffix = if #sources > 1 then " · " .. source.hostName .. " · " .. source.path else ""
        table.insert(items, { id = "worktree-repo-open=" .. source.key, label = "Open worktree…" .. suffix })
        table.insert(items, { id = "worktree-repo-create=" .. source.key, label = "Create worktree…" .. suffix })
    end
    return items
end

local function scoped(source: Worktree?, paneId: number?): Worktree?
    if not source or not paneId then return source end
    for _, pane in source.panes do
        if pane.id == paneId then
            local selected = table.clone(source)
            selected.panes = { pane }
            return selected
        end
    end
    return nil
end


local function view(self: Controller, source: Worktree): Node?
    local request = self.request
    if not request or request.source.key ~= source.key then return nil end
    local ui = self.api.ui
    local children: { Node } = {}
    local function line(value: string)
        table.insert(children, ui.el("div", { class = "wt-action-notice", text = value }))
    end
    local function button(key: string, label: string, act: string, danger: boolean?)
        table.insert(children, ui.el("button", { key = key, text = label, class = "wt-select wt-destination" .. (if danger then " wt-danger" else ""),
            attrs = { disabled = request.busy }, actions = { click = act } }))
    end
    if request.kind == "move" then
        line("Move " .. #request.source.panes .. " panes to session")
        for _, session in request.sessions do button("session-" .. session.id, session.name .. " · " .. session.id, "worktree-move-to=" .. session.id) end
    elseif request.kind == "open" then
        line(if request.busy then "Loading worktrees…" else "Open worktree")
        for _, item in request.choices do button(item.root, (item.branch or item.root) .. " · " .. item.root, "worktree-open-path=" .. item.root) end
    elseif request.kind == "create" then
        line(if request.busy then "Creating worktree…" else "Enter a branch name in the prompt")
    elseif request.kind == "close" or request.kind == "remove" then
        line(if request.kind == "close" then "Close " .. #request.source.panes .. " panes?" else "Remove " .. source.branch .. "?")
        line(source.path)
        if request.kind == "close" then
            line("Ends these panes' programs and discards unsaved pane edits. Files on disk and the Git checkout stay intact.")
        else
            line("Removes the checkout and closes its idle panes. Keeps the branch. Dirty checkouts and running work are refused; other processes are not stopped.")
        end
        for _, pane in request.source.panes do line(pane.name) end
        button("confirm", if request.kind == "close" then "Close panes" else "Remove worktree", "worktree-confirm", true)
    end
    if request.notice then line(request.notice) end
    if request.busy then line("Working…") else button("cancel", "Cancel", "worktree-cancel") end
    return ui.el("div", { key = "worktree-action", class = "wt-worktree-action", aria = "Worktree action" }, children)
end

local function checkPanes(source: Worktree, cx: WindowCx, idle: boolean): string?
    local sessions: { [number]: ManagedSession } = {}
    for _, session in cx.sessions:list() do sessions[session.id] = session end
    local agents: { [number]: AgentBlock } = {}
    if idle then for _, agent in cx.agents:list() do agents[agent.pane] = agent end end
    local expected: { [number]: boolean } = {}
    for _, pane in source.panes do
        expected[pane.id] = true
        local info = cx.session:pane(pane.id)
        if not info or (info.cwd or "") ~= pane.cwd or (info.tab or 0) ~= pane.tabId then return "Pane locations changed. Cancel and review the worktree again." end
        if sessions[pane.sessionId] and sessions[pane.sessionId].locked then return "Unlock the affected session first." end
        if idle then
            local agent = agents[pane.id]
            if info.busy or (agent and agent.state ~= "idle" and agent.state ~= "exited") then return "Stop running work before removing this worktree." end
            if info.kind == "file" or info.kind == "database" or info.kind == "notebook" or info.kind == "board" then
                local state = cx.session:read(pane.id)
                if type(state) == "table" and state.dirty then return "Save pane changes before removing this worktree." end
            end
        end
    end
    if idle then
        for _, pane in cx.session:panes() do
            local path = pane.cwd or ""
            local inside = path == source.path or string.sub(path, 1, #source.path + 1) == source.path .. "/"
            if inside and not expected[pane.pane] and not cx.canvas:get(pane.pane) then return "New panes appeared in this worktree. Cancel and review it again." end
        end
    end
    return nil
end

local function samePanes(a: Worktree, b: Worktree): boolean
    if #a.panes ~= #b.panes then return false end
    for i, pane in a.panes do if pane.id ~= b.panes[i].id or pane.cwd ~= b.panes[i].cwd or pane.tabId ~= b.panes[i].tabId then return false end end
    return true
end

local function opened(self: Controller, source: Worktree, checkout: Checkout, cx: WindowCx)
    for _, item in self.hooks.all() do
        if item.host == source.host and item.path == checkout.root and #item.panes > 0 then
            local pane = item.panes[1]
            if pane.sessionId ~= 0 then cx.sessions:switch(pane.sessionId) end
            cx.layout:focus(pane.id)
            return
        end
    end
    cx.hosts:switch(source.host)
    cx.sessions:create({ name = checkout.branch or "Worktree", cwd = checkout.root })
end

local function result(self: Controller, request: Request, checkout: Checkout?, err: string?, cx: WindowCx?)
    self.hooks.changed(true)
    if err then
        if self.request == request then request.busy, request.notice = false, err end
        if cx then cx:toast("error", "Worktree action failed", err) end
        return
    end
    self.request = nil
    if checkout and cx then opened(self, request.source, checkout, cx) end
end

local function move(self: Controller, request: Request, destination: number, cx: WindowCx)
    local target: ManagedSession? = nil
    for _, session in cx.sessions:list() do if session.id == destination and session.host == request.source.host then target = session; break end end
    if not target then request.notice = "Destination session is no longer available"; return end
    local err = checkPanes(request.source, cx, false)
    if err then request.notice = err; return end
    local tabs: { [string]: number } = {}
    local moved = 0
    for _, pane in request.source.panes do
        if pane.sessionId == destination then continue end
        local key = pane.sessionId .. ":" .. pane.tabId
        local tab = tabs[key]
        local ok, value, reason = pcall(function(): (number?, string?)
            if tab then
                local moved, err = cx.layout:move_to_tab(pane.id, tab, { focus = false })
                return if moved then tab else nil, err
            end
            return cx.layout:move_to_new_tab(pane.id, destination, { focus = false })
        end)
        if not ok or not value then
            request.notice = moved .. " panes moved; " .. (if ok then reason or "move refused" else tostring(value))
            return
        end
        if not tab and type(value) == "number" then tabs[key] = value; cx.layout:name_tab(value, pane.tab) end
        moved += 1
        if pane.focused then
            cx.sessions:switch(destination)
            cx.layout:focus(pane.id)
        end
    end
    self.request = nil
end

local function handle(self: Controller, ev: CanvasAction, cx: WindowCx): boolean
    if string.sub(ev.act, 1, 9) ~= "worktree-" then return false end
    if ev.act == "worktree-cancel" then
        if self.request and not self.request.busy then self.request = nil end
    elseif ev.act == "worktree-move-to" and ev.value then
        local request, destination = self.request, tonumber(ev.value)
        if request and request.kind == "move" and destination then move(self, request, destination, cx) end
    elseif ev.act == "worktree-open-path" and ev.value then
        local request = self.request
        if request and request.kind == "open" and not request.busy then
            local offered = false
            for _, item in request.choices do if item.root == ev.value then offered = true; break end end
            if offered then
                request.busy = true
                self.ops:open(request.source, ev.value, function(checkout, err, fresh) result(self, request, checkout, err, fresh) end)
            end
        end
    elseif ev.act == "worktree-confirm" then
        local request = self.request
        if request and not request.busy and (request.kind == "close" or request.kind == "remove") then
            local current = scoped(self.hooks.get(request.source.key), request.paneId)
            if not current then self.request = nil
            elseif not samePanes(request.source, current) then
                request.source, request.notice = current, "The pane list changed. Review it and confirm again."
            else
                local err = checkPanes(request.source, cx, request.kind == "remove")
                if err then request.notice = err
                elseif request.kind == "close" then
                    for _, pane in request.source.panes do cx.layout:close(pane.id) end
                    self.request = nil
                else
                    request.busy = true
                    self.ops:remove(request.source, function(checkout, error, fresh)
                        if error then result(self, request, nil, error, fresh)
                        else
                            self.hooks.changed(true)
                            if fresh then for _, pane in request.source.panes do if fresh.session:pane(pane.id) then fresh.layout:close(pane.id) end end end
                            self.request = nil
                        end
                    end, function(fresh) return if fresh then checkPanes(request.source, fresh, true) else "Window context is no longer available" end)
                end
            end
        end
    elseif ev.value then
        local kind = string.sub(ev.act, 10)
        local fromPane, fromRepo = string.sub(kind, 1, 5) == "pane-", string.sub(kind, 1, 5) == "repo-"
        if fromPane or fromRepo then kind = string.sub(kind, 6) end
        if kind ~= "move" and kind ~= "open" and kind ~= "create" and kind ~= "close" and kind ~= "remove" then return false end
        local paneId = if fromPane then tonumber(ev.value) else nil
        local source: Worktree? = nil
        if fromPane then
            if paneId then
                for _, item in self.hooks.all() do
                    source = scoped(item, paneId)
                    if source then break end
                end
            end
        else source = self.hooks.get(ev.value) end
        if not source then cx:toast("error", if fromPane then "Pane is no longer available" else "Worktree is no longer available"); return true end
        if self.request and self.request.busy then cx:toast("info", "A worktree action is already running"); return true end
        if kind == "open" or kind == "create" then
            if not fromPane and not fromRepo and source.main ~= true then return true end
        elseif kind == "remove" then
            if source.main ~= false or not source.localHost then return true end
        end
        local request: Request = { kind = kind, source = source, paneId = paneId, choices = {}, sessions = {}, busy = false }
        self.request = request
        if kind == "move" then
            for _, session in cx.sessions:list() do
                if session.host ~= source.host then continue end
                local needed = false
                for _, pane in source.panes do if pane.sessionId ~= session.id then needed = true; break end end
                if needed then table.insert(request.sessions, session) end
            end
            if #request.sessions == 0 then request.notice = "No other session on this host" end
        elseif kind == "open" then
            request.busy = true
            self.ops:list(source, function(snapshot, err, _fresh)
                if self.request ~= request then return end
                request.busy, request.notice = false, err
                if snapshot then
                    for _, item in snapshot.items do if item.root ~= source.path then table.insert(request.choices, item) end end
                    if #request.choices == 0 then request.notice = "No other worktrees" end
                end
                self.hooks.changed(false)
            end)
        elseif kind == "create" then
            cx:prompt({ placeholder = "New worktree branch name", icon = "branch", action = "create worktree" }):next(function(branch, _err, fresh)
                if self.request ~= request or not fresh then return end
                if branch == nil then self.request = nil
                else
                    request.busy = true
                    self.ops:create(source, branch, function(checkout, err, latest) result(self, request, checkout, err, latest) end)
                end
                self.hooks.changed(false)
            end)
        end
    else return false end
    self.hooks.changed(false)
    return true
end

return { new = function(api: typeof(tern), hooks: Hooks): Controller
    return { api = api, hooks = hooks, ops = operations.new(api), menu = menu, repositoryMenu = repositoryMenu, view = view, handle = handle }
end }
