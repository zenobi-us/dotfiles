--!strict
-- Host half: the Git agent block. The window never runs Git itself, even for local checkouts.
-- The window parks one agent block on each host and
-- sends framed requests through host-messages.luau. The agent runs Git and Worktrunk on its own host
-- and sends each directory back as a `worktree-git://` link, which the window's `tern.route.link`
-- takes. See docs: reference/api-host#uievent and #effect-cx, guides/routing#link-requests.
-- The `run` action runs one worktree command for worktree-ops.luau and answers with a
-- `worktree-run://` link. It accepts only the Git and Worktrunk commands that module sends.
local gitData = require("./git-data")
local model = require("./model")
local codec = require("./launcher-model")
local messages = require("./host-messages")
-- One request per window key: the latest scan that window asked for, and what it was sent.
type Request = { cx: BlockCx, host: number, window: string?, channel: string, paths: { string }, sent: { [string]: string } }
type State = { requests: number, inbox: { string } }

-- Git subcommands worktree-ops.luau runs.
local GIT_COMMANDS = { ["rev-parse"] = true, ["check-ref-format"] = true, status = true, ["for-each-ref"] = true }
-- Worktrunk subcommands worktree-ops.luau runs.
local WT_COMMANDS = { list = true, switch = true, remove = true }

-- True when argv is a command worktree-ops.luau sends. Refuses Git options before the subcommand
-- (such as `-c`), and Worktrunk config overrides other than the `list.*` ones it uses.
local function allowed(argv: { string }): boolean
    for _, value in argv do if type(value) ~= "string" then return false end end
    if argv[1] == "git" then return GIT_COMMANDS[argv[2] or ""] == true end
    if argv[1] ~= "wt" then return false end
    local at = 2
    while argv[at] == "--config-set" do
        if string.sub(argv[at + 1] or "", 1, 5) ~= "list." then return false end
        at += 2
    end
    return WT_COMMANDS[argv[at] or ""] == true
end

-- Defines the git-agent block. `api` is the host half's `tern` module.
local function install(api: typeof(tern))
    -- The daemon does not read shell profiles, so its PATH can lack mise shims.
    local function findPrograms(): { [string]: string }
        local found: { [string]: string } = {}
        local home = api.getenv("HOME")
        if not home then return found end
        for _, name in { "wt", "git" } do
            for _, directory in { home .. "/.local/share/mise/shims", home .. "/.local/bin", home .. "/.cargo/bin" } do
                local path = directory .. "/" .. name
                if api.fs.exists(path) then found[name] = path; break end
            end
        end
        return found
    end


    local requests: { [string]: Request } = {}
    local publishing = false
    local cache: gitData.Cache

    -- Scans the paths of every window together, because the cache forgets paths a scan leaves out.
    -- Then sends each window the directories it asked for that changed since its last send.
    local function publish(force: boolean?)
        local list: { gitData.Target } = {}
        for _, request in requests do
            for _, path in request.paths do
                table.insert(list, { host = request.host, path = path, key = model.location(request.host, path) })
            end
        end
        local directories = cache:scan(list, force)
        for _, request in requests do
            for _, path in request.paths do
                local key = model.location(request.host, path)
                local directory = directories[key]
                if not directory then continue end
                local body = api.json.encode({ key = key, directory = directory, channel = request.channel })
                if request.sent[key] ~= body then
                    request.sent[key] = body
                    request.cx:open("worktree-git://" .. request.host .. "/" .. codec.encode(body), { window = request.window })
                end
            end
        end
    end

    -- Several Git answers often arrive together, so one short timer sends them as one batch.
    local function schedule()
        if publishing then return end
        publishing = true
        api.timer(50, function()
            publishing = false
            publish()
        end)
    end

    local programs = findPrograms()
    cache = gitData.new(api, { programs = programs, changed = schedule })

    local definition = {
        init = function(_cx: BlockCx, _args: { string }, _saved: any): State
            return { requests = 0, inbox = {} }
        end,
        title = function() return "Worktree Git agent" end,
        model = function(state: State)
            return { kind = "worker", requests = state.requests }
        end,
        event = function(state: State, ev: UiEvent, cx: BlockCx)
            if ev.ev ~= "action" or type(ev.value) ~= "string" then return end
            if ev.act == "run" then
                local ok, data = pcall(api.json.decode, ev.value)
                if not ok or type(data) ~= "table" or type(data.id) ~= "string" or type(data.channel) ~= "string" or not string.match(data.id, "^[%w%-]+$") then return end
                local window = if type(data.window) == "string" then data.window else ev.window
                local function reply(result: ProcessResult)
                    local body = api.json.encode({ status = result.status, stdout = result.stdout, stderr = result.stderr, timed_out = result.timed_out, channel = data.channel })
                    cx:open("worktree-run://" .. data.id .. "/" .. codec.encode(body), { window = window })
                end
                local argv = data.argv
                if type(argv) ~= "table" or type(data.cwd) ~= "string" or not allowed(argv) then
                    reply({ status = -1, stdout = "", stderr = "The Git agent refused this command", timed_out = false })
                    return
                end
                argv[1] = programs[argv[1]] or argv[1]
                local timeout = if type(data.timeout) == "number" then math.clamp(data.timeout, 1000, 120000) else 4000
                state.requests += 1
                local started, err = pcall(function()
                    api.process.run(argv, { cwd = data.cwd, timeout_ms = timeout, env = { LC_ALL = "C", GIT_OPTIONAL_LOCKS = "0" } }, reply)
                end)
                if not started then reply({ status = -1, stdout = "", stderr = tostring(err), timed_out = false }) end
                return
            end
            if ev.act ~= "scan" then return end
            local ok, data = pcall(api.json.decode, ev.value)
            if not ok or type(data) ~= "table" or type(data.host) ~= "number" or type(data.paths) ~= "table" or type(data.channel) ~= "string" then return end
            local window = if type(data.window) == "string" then data.window else ev.window
            local slot = window or "any"
            local existing = requests[slot]
            local request: Request = if existing and existing.host == data.host and existing.channel == data.channel then existing
                else { cx = cx, host = data.host, window = window, channel = data.channel, paths = {}, sent = {} }
            requests[slot] = request
            request.cx, request.paths = cx, {}
            for _, path in data.paths do
                if type(path) == "string" then table.insert(request.paths, path) end
            end
            if data.force then request.sent = {} end
            state.requests += 1
            publish(data.force == true)
        end,
    }
    definition.key = function(state: State, key: Key, cx: BlockCx): boolean
        local message = messages.receive(api, state.inbox, key)
        if not message then return false end
        definition.event(state, { ev = "action", act = message.act, value = api.json.encode(message.data) }, cx)
        return true
    end
    api.block.define("git-agent", definition)
end

return { install = install }
