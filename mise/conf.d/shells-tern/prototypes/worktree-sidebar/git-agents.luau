--!strict
-- The window routes discovery and commands through one parked Git worker on each host.
local codec = require("./launcher-model")
local model = require("./model")
local messages = require("./host-messages")

type Sent = { signature: string, at: number }
type RunDone = (ProcessResult, WindowCx?) -> ()
-- A command sent to an agent and not answered yet. `deadline` fails it if the agent never answers.
type Run = { host: number, done: RunDone, deadline: number }
export type Agents = {
    api: typeof(tern), kind: string,
    -- Agent pane of each host id, from the last `panes` call.
    byHost: { [number]: number },
    sent: { [number]: Sent },
    retryAt: { [number]: number },
    runs: { [string]: Run }, serial: number,
    directories: { [string]: model.Directory },
    wanted: { [number]: { [string]: boolean } },
    channels: { [number]: string },
    panes: (self: Agents, cx: WindowCx) -> { [number]: boolean },
    refresh: (self: Agents, cx: WindowCx, owned: { [number]: boolean }, force: boolean?) -> { [string]: model.Directory },
    link: (self: Agents, link: LinkRequest, cx: WindowCx?) -> RouteDecision?,
    -- True when this host has a Git agent that can run commands.
    available: (self: Agents, host: number) -> boolean,
    -- Runs a worktree command on the host through its agent. `done` gets a fresh window context.
    run: (self: Agents, host: number, argv: { string }, cwd: string, timeout: number, done: RunDone) -> (),
}

-- Seconds between repeated scan requests for an unchanged path list. The agent caches for 10 s.
local RESEND_MS = 5000
-- Wait before opening an agent block on a host again, so a failing host does not open blocks in a loop.
local RETRY_MS = 30000
-- Extra wait past a command's own timeout for the agent's answer to arrive.
local ANSWER_MS = 15000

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

local function channel(self: Agents, host: number): string
    local value = self.channels[host]
    if not value then
        value = tostring(self.api.now()) .. "-" .. tostring(math.random(1, 2147483647)) .. "-" .. tostring(host)
        self.channels[host] = value
    end
    return value
end

local function refresh(self: Agents, cx: WindowCx, owned: { [number]: boolean }, force: boolean?): { [string]: model.Directory }
    local paneHosts: { [number]: number } = {}
    for _, host in cx.hosts:list() do for _, pane in host.panes do paneHosts[pane] = host.id end end
    local wanted: { [number]: { string } } = {}
    local keys: { [number]: { [string]: boolean } } = {}
    local directories: { [string]: model.Directory } = {}
    for _, pane in cx.session:panes() do
        if owned[pane.pane] then continue end
        local host = paneHosts[pane.pane]
        if not host then continue end
        local path = model.normalize(pane.cwd or "")
        local key = model.location(host, path)
        if path == "" then directories[key] = { error = "Directory unavailable" }; continue end
        local hostKeys = keys[host] or {}
        keys[host] = hostKeys
        if hostKeys[key] then continue end
        hostKeys[key] = true
        local paths = wanted[host] or {}
        wanted[host] = paths
        table.insert(paths, path)
        directories[key] = self.directories[key] or { error = "Waiting for Git data from this host" }
    end
    for key in self.directories do if not directories[key] then self.directories[key] = nil end end
    self.wanted = keys
    local hosts: { [number]: ManagedHost } = {}
    for _, host in cx.hosts:list() do hosts[host.id] = host end
    local now = self.api.now()
    for id, paths in wanted do
        local host = hosts[id]
        table.sort(paths)
        if not host or host.state ~= "connected" then continue end
        if not self.byHost[id] and host.current then open(self, cx, host) end
        local agent = self.byHost[id]
        if not agent then continue end
        local signature = table.concat(paths, "\n")
        local last = self.sent[id]
        if not force and last and last.signature == signature and now - last.at < RESEND_MS then continue end
        self.sent[id] = { signature = signature, at = now }
        messages.send(self.api, cx, agent, self.kind, "scan", {
            host = id, window = cx:window_key(), channel = channel(self, id), paths = self.api.json.array(paths), force = force == true,
        })
    end
    for id in self.sent do if not wanted[id] then self.sent[id] = nil end end
    return directories
end

local function failed(message: string): ProcessResult
    return { status = -1, stdout = "", stderr = message, timed_out = false }
end

local function available(self: Agents, host: number): boolean
    return self.byHost[host] ~= nil
end

-- Fails a command whose agent did not answer in time. Checks the clock, so an early timer does nothing.
local function expire(self: Agents, id: string, cx: WindowCx?)
    local pending = self.runs[id]
    if not pending then return end
    local remaining = pending.deadline - self.api.now()
    if remaining > 0 then
        self.api.timer(remaining, function(fresh) expire(self, id, fresh) end)
        return
    end
    self.runs[id] = nil
    pending.done({ status = -1, stdout = "", stderr = "The Git agent on this host did not answer", timed_out = true }, cx)
end

-- A window `cx` is valid only during its call, so the command goes out from a timer, which gets a fresh one.
local function run(self: Agents, host: number, argv: { string }, cwd: string, timeout: number, done: RunDone)
    self.api.timer(0, function(cx)
        local agent = self.byHost[host]
        if not cx then done(failed("Window context is no longer available"), nil); return end
        if not agent or not cx.session:pane(agent) then done(failed("The Git agent on this host is not running"), cx); return end
        self.serial += 1
        local id = tostring(self.serial)
        self.runs[id] = { host = host, done = done, deadline = self.api.now() + timeout + ANSWER_MS }
        local ok, err = pcall(function()
            messages.send(self.api, cx, agent, self.kind, "run", {
                id = id, argv = self.api.json.array(argv), cwd = cwd, timeout = timeout, window = cx:window_key(), channel = channel(self, host),
            })
        end)
        if not ok then
            self.runs[id] = nil
            done(failed("Could not reach the Git agent: " .. tostring(err)), cx)
            return
        end
        self.api.timer(timeout + ANSWER_MS, function(fresh) expire(self, id, fresh) end)
    end)
end

local function link(self: Agents, value: LinkRequest, cx: WindowCx?): RouteDecision?
    local id, answer = string.match(value.url, "^worktree%-run://([%w%-]+)/(%x*)$")
    if id and answer then
        local pending = self.runs[id]
        if not pending then return { handled = true } end
        local ok, data = pcall(self.api.json.decode, codec.decode(answer))
        if not ok or type(data) ~= "table" or data.channel ~= self.channels[pending.host] then return { handled = true } end
        self.runs[id] = nil
        if type(data.status) ~= "number" then
            pending.done(failed("Invalid answer from the Git agent"), cx)
        else
            pending.done({ status = data.status, stdout = tostring(data.stdout or ""), stderr = tostring(data.stderr or ""), timed_out = data.timed_out == true }, cx)
        end
        return { handled = true }
    end
    local host, payload = string.match(value.url, "^worktree%-git://(%d+)/(%x*)$")
    if not host or not payload then return nil end
    local hostId = tonumber(host) :: number
    -- Host effects report the focused pane, not the worker. Correlate replies with the window's host channel.
    local ok, data = pcall(self.api.json.decode, codec.decode(payload))
    local wanted = self.wanted[hostId]
    if ok and type(data) == "table" and data.channel == self.channels[hostId] and self.channels[hostId]
        and type(data.key) == "string" and type(data.directory) == "table" and wanted and wanted[data.key] then
        self.directories[data.key] = data.directory
    end
    return { handled = true }
end

return { new = function(api: typeof(tern)): Agents
    return {
        api = api, kind = api.plugin.id .. ".git-agent", byHost = {}, sent = {}, retryAt = {}, runs = {}, serial = 0,
        directories = {}, wanted = {}, channels = {},
        panes = panes, refresh = refresh, link = link, available = available, run = run,
    }
end }
