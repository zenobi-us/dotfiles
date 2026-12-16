--!strict
-- Window half: keeps one parked Git agent block (git-agent.luau) on each remote host, asks it to scan
-- the remote panes' directories, and stores its `worktree-git://` answers in the Git cache.
local codec = require("./launcher-model")
local gitData = require("./git-data")

type Sent = { signature: string, at: number }
export type Agents = {
    api: typeof(tern), kind: string,
    -- Agent pane of each host id, from the last `panes` call.
    byHost: { [number]: number },
    sent: { [number]: Sent },
    retryAt: { [number]: number },
    panes: (self: Agents, cx: WindowCx) -> { [number]: boolean },
    sync: (self: Agents, cx: WindowCx, wanted: { [number]: { string } }, force: boolean?) -> (),
    link: (self: Agents, link: LinkRequest, cache: gitData.Cache) -> RouteDecision?,
}

-- Seconds between repeated scan requests for an unchanged path list. The agent caches for 10 s.
local RESEND_MS = 5000
-- Wait before opening an agent block on a host again, so a failing host does not open blocks in a loop.
local RETRY_MS = 30000

-- Finds the agent block of each host and returns all agent panes, so the sidebar can leave them out.
local function panes(self: Agents, cx: WindowCx): { [number]: boolean }
    local paneHosts: { [number]: number } = {}
    for _, host in cx.hosts:list() do
        for _, pane in host.panes do paneHosts[pane] = host.id end
    end
    local found: { [number]: boolean } = {}
    self.byHost = {}
    for _, pane in cx.session:panes() do
        if pane.block ~= self.kind then continue end
        found[pane.pane] = true
        local host = paneHosts[pane.pane]
        if host and not self.byHost[host] then self.byHost[host] = pane.pane end
    end
    return found
end

-- `cx:new_block` opens on the window's current host only, so an agent starts when its host is current.
local function open(self: Agents, cx: WindowCx, host: ManagedHost)
    local now = self.api.now()
    if (self.retryAt[host.id] or 0) > now then return end
    self.retryAt[host.id] = now + RETRY_MS
    local pane = cx:new_block(self.kind, {}, "beside", { focus = false })
    if not pane then return end
    cx.layout:park(pane)
    self.byHost[host.id] = pane
end

local function sync(self: Agents, cx: WindowCx, wanted: { [number]: { string } }, force: boolean?)
    local hosts: { [number]: ManagedHost } = {}
    for _, host in cx.hosts:list() do hosts[host.id] = host end
    local now = self.api.now()
    for id, paths in wanted do
        local host = hosts[id]
        if not host or host.kind ~= "remote" or host.state ~= "connected" then continue end
        if not self.byHost[id] and host.current then open(self, cx, host) end
        local agent = self.byHost[id]
        if not agent then continue end
        local signature = table.concat(paths, "\n")
        local last = self.sent[id]
        if not force and last and last.signature == signature and now - last.at < RESEND_MS then continue end
        self.sent[id] = { signature = signature, at = now }
        cx.session:event(agent, { ev = "action", id = "main", act = "scan", value = self.api.json.encode({
            host = id, window = cx:window_key(), paths = self.api.json.array(paths), force = force == true,
        }) })
    end
end

local function link(self: Agents, value: LinkRequest, cache: gitData.Cache): RouteDecision?
    local host, payload = string.match(value.url, "^worktree%-git://(%d+)/(%x*)$")
    if not host or not payload then return nil end
    local ok, data = pcall(self.api.json.decode, codec.decode(payload))
    if ok and type(data) == "table" and type(data.key) == "string" and type(data.directory) == "table" then
        cache:receive(tonumber(host) :: number, data.key, data.directory)
    end
    return { handled = true }
end

return { new = function(api: typeof(tern)): Agents
    return {
        api = api, kind = api.plugin.id .. ".git-agent", byHost = {}, sent = {}, retryAt = {},
        panes = panes, sync = sync, link = link,
    }
end }
