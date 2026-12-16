--!strict
local model = require("./model")
local operations = require("./worktree-ops")
local launcher = require("./launcher-model")
type Worktree = model.Worktree
type Pane = model.Pane
type Checkout = model.Checkout
-- `remote` runs Git on remote hosts through their Git agents; without it only local worktrees get Git actions.
export type Hooks = { get: (string) -> Worktree?, all: () -> { Worktree }, changed: (boolean) -> (), remote: operations.Remote? }
type Request = { kind: string, source: Worktree, paneId: number?, choices: { Checkout }, sessions: { ManagedSession }, notice: string?, busy: boolean,
    launcher: number?, token: string?, branches: { launcher.Branch }?, base: string?, returnPane: number?, opened: Checkout?, loading: boolean? }
export type Controller = {
    api: typeof(tern), hooks: Hooks, ops: operations.Operations, request: Request?,
    menu: (self: Controller, source: Worktree, pane: Pane?) -> { any },
    repositoryMenu: (self: Controller, source: model.Repo, folded: boolean) -> { any },
    view: (self: Controller, source: Worktree) -> Node?,
    handle: (self: Controller, ev: CanvasAction, cx: WindowCx) -> boolean,
    link: (self: Controller, link: LinkRequest, cx: WindowCx) -> RouteDecision?,
}

local function menu(self: Controller, source: Worktree, pane: Pane?): { any }
    local prefix = if pane then "worktree-pane-" else "worktree-"
    local target = if pane then tostring(pane.id) else source.key
    local items: { any } = { { id = prefix .. "move=" .. target, label = "Move to session…" } }
    local gitReady = self.ops:available(source)
    local reason = if not source.common then "Git metadata is unavailable"
        elseif not gitReady then (if source.localHost then "Git operations are unavailable on this host" else "Waiting for this host's Git agent")
        else nil
    table.insert(items, { id = prefix .. "open=" .. target, label = "Open worktree…", disabled = reason })
    table.insert(items, { id = prefix .. "create=" .. target, label = "Create worktree…", disabled = reason })
    table.insert(items, "-")
    table.insert(items, { id = prefix .. "close=" .. target, label = "Close…", danger = true })
    local disabled = not gitReady or source.main ~= false or not source.common or source.status ~= "Clean"
    table.insert(items, { id = "worktree-remove=" .. source.key, label = "Remove worktree…", danger = not disabled, disabled = disabled })
    return items
end
local function repositoryMenu(self: Controller, repo: model.Repo, folded: boolean): { any }
    local items: { any } = { { id = "fold=" .. repo.key, label = if folded then "Expand" else "Collapse" } }
    local sources: { Worktree } = {}
    local included: { [string]: boolean } = {}
    for _, item in repo.worktrees do
        if not item.common or not self.ops:available(item) then continue end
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
    if not request or request.launcher or request.source.key ~= source.key then return nil end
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
    elseif request.kind == "open" or request.kind == "create" then
        line("Opening worktree launcher…")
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
        if not info or model.normalize(info.cwd or "") ~= pane.cwd or (info.tab or 0) ~= pane.tabId then return "Pane locations changed. Cancel and review the worktree again." end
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
            local path = model.normalize(pane.cwd or "")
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


local function paint(self: Controller, request: Request, cx: WindowCx)
    if not request.launcher or not cx.session:pane(request.launcher) then return end
    cx.session:event(request.launcher, { ev = "action", id = "main", act = "configure", value = self.api.json.encode({
        source = request.source.hostName .. " · " .. request.source.path,
        checkouts = self.api.json.array(request.choices), branches = self.api.json.array(request.branches or {}),
        busy = request.busy, loading = request.loading, browse = request.source.localHost, retry = request.opened ~= nil, notice = request.notice, existingOnly = request.kind == "open", base = request.base,
    }) })
end

local function dismiss(self: Controller, request: Request, cx: WindowCx)
    self.request = nil
    if request.launcher and cx.session:pane(request.launcher) then cx.layout:close(request.launcher) end
    if request.returnPane and cx.session:pane(request.returnPane) then cx.layout:focus(request.returnPane) end
end
local function result(self: Controller, request: Request, checkout: Checkout?, err: string?, cx: WindowCx?)
    self.hooks.changed(true)
    if err then
        if self.request == request then request.busy, request.notice = false, err end
        if cx then paint(self, request, cx) end
        if cx then cx:toast("error", "Worktree action failed", err) end
        return
    end
    if checkout and cx then
        local ok, failure = pcall(function(): boolean
            opened(self, request.source, checkout, cx)
            return true
        end)
        if not ok then
            request.busy, request.opened, request.notice = false, checkout, "Checkout exists. Retry opening its session: " .. tostring(failure)
            paint(self, request, cx)
            return
        end
    end
    self.request = nil
    if request.launcher and cx and cx.session:pane(request.launcher) then cx.layout:close(request.launcher) end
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


local sequence = 0
local function launch(self: Controller, request: Request, cx: WindowCx)
    request.returnPane = cx.session:focused()
    sequence += 1
    local token = tostring(sequence) .. "-" .. tostring(self.api.now())
    request.token = token
    request.busy, request.loading = true, true
    local pane = cx:new_block(self.api.plugin.id .. ".launcher", { token }, "beside")
    if not pane then request.busy, request.notice = false, "The worktree launcher block is unavailable"; return end
    request.launcher = pane
    if request.returnPane then cx.layout:float(pane, request.returnPane, "tr", { focus = true, size = { 90, 30 } }) end
    cx.layout:focus(pane)
    self.ops:list(request.source, function(snapshot, err, fresh)
        if self.request ~= request then return end
        if not snapshot or not fresh then
            request.busy, request.loading, request.notice = false, false, err or "Window context is no longer available"
            if fresh then paint(self, request, fresh) end
            return
        end
        request.choices = snapshot.items
        local function loaded(branches: { launcher.Branch }?, branchError: string?, latest: WindowCx?)
            if self.request ~= request then return end
            request.busy, request.loading, request.notice = false, false, branchError
            request.branches = branches or {}
            if latest then paint(self, request, latest) end
        end
        -- The git block engine reads only this machine, so remote checkouts list branches through their agent.
        if request.source.localHost then fresh.git:branches(request.source.path):next(loaded)
        else self.ops:branches(request.source, loaded) end
    end)
end

local function link(self: Controller, value: LinkRequest, cx: WindowCx): RouteDecision?
    local token, act, payload = string.match(value.url, "^worktree%-launcher://([^/]+)/([^/]+)/(%x*)$")
    if not token then return nil end
    local request = self.request
    if not request or request.token ~= token or request.launcher ~= value.pane then
        if act == "ready" and value.pane and (not request or request.launcher ~= value.pane) then
            local surface = cx.session:surface(value.pane, { nodes = 1 })
            if type(surface) == "table" and surface.surface.role == "plugin." .. self.api.plugin.id .. ".launcher" then cx.layout:close(value.pane) end
        end
        return { handled = true }
    end
    if act == "ready" then paint(self, request, cx)
    elseif act == "cancel" and request.loading then dismiss(self, request, cx)
    elseif not request.busy then
        if act == "cancel" then dismiss(self, request, cx)
        elseif act == "base" then
            local items: { PickItem } = {
                { label = "Current checkout HEAD", detail = request.source.path, revision = "@" },
                { label = "Repository default branch", revision = "^" },
            }
            local branches: { launcher.Branch } = request.branches or {}
            for _, branch in branches do table.insert(items, { label = branch.name, revision = branch.name }) end
            cx:pick({ items = items, placeholder = "Choose base branch", icon = "branch" }):next(function(item, _err, fresh)
                if self.request ~= request or not fresh then return end
                if item then request.base = item.revision end
                paint(self, request, fresh)
            end)
        elseif act == "browse" and not request.source.localHost then
            request.notice = "The Git block opens only checkouts on this machine"
            paint(self, request, cx)
        elseif act == "browse" then
            cx.git:open(request.source.path, { how = "beside" }):next(function(_pane, err, fresh)
                if self.request ~= request or not fresh then return end
                if err then request.notice = err; paint(self, request, fresh)
                else dismiss(self, request, fresh); if _pane then fresh.layout:focus(_pane) end end
            end)
        elseif act == "choose" and payload then
            local data = self.api.json.decode(launcher.decode(payload))
            local choice = launcher.choices(request.choices, request.branches or {}, data.query, request.kind == "open")[data.selected]
            if not choice and not request.opened then return { handled = true } end
            request.busy, request.notice = true, nil
            paint(self, request, cx)
            local function done(checkout: Checkout?, err: string?, fresh: WindowCx?)
                result(self, request, checkout, err, fresh)
            end
            if request.opened then done(request.opened, nil, cx)
            elseif choice and choice.kind == "open" and choice.path then self.ops:open(request.source, choice.path, done)
            elseif choice and choice.kind == "checkout" then self.ops:checkout(request.source, choice.name, done, choice.localName)
            elseif choice then self.ops:create(request.source, choice.name, done, request.base) end
        end
    end
    return { handled = true }
end
local function handle(self: Controller, ev: CanvasAction, cx: WindowCx): boolean
    if string.sub(ev.act, 1, 9) ~= "worktree-" then return false end
    if ev.act == "worktree-cancel" then
        if self.request and not self.request.busy then self.request = nil end
    elseif ev.act == "worktree-move-to" and ev.value then
        local request, destination = self.request, tonumber(ev.value)
        if request and request.kind == "move" and destination then move(self, request, destination, cx) end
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
        if self.request and self.request.launcher then dismiss(self, self.request, cx) end
        if kind == "open" or kind == "create" then
            if not source.common or not self.ops:available(source) then return true end
        elseif kind == "remove" then
            if source.main ~= false or not self.ops:available(source) then return true end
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
        elseif kind == "open" or kind == "create" then
            request.base = if fromRepo then "^" else "@"
            launch(self, request, cx)
        end
    else return false end
    self.hooks.changed(false)
    return true
end

return { new = function(api: typeof(tern), hooks: Hooks): Controller
    return { api = api, hooks = hooks, ops = operations.new(api, hooks.remote), menu = menu, repositoryMenu = repositoryMenu, view = view, handle = handle, link = link }
end }
