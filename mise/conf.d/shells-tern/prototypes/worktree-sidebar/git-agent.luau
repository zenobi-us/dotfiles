--!strict
-- Host half: the Git agent block. A window half cannot run Git on a remote host, because its
-- processes start on the client machine. The window parks one agent block on each remote host and
-- sends it `scan` actions with `cx.session:event`. The agent runs Git and Worktrunk on its own host
-- and sends each directory back as a `worktree-git://` link, which the window's `tern.route.link`
-- takes. See docs: reference/api-host#uievent and #effect-cx, guides/routing#link-requests.
local gitData = require("./git-data")
local model = require("./model")
local codec = require("./launcher-model")
-- One request per window key: the latest scan that window asked for, and what it was sent.
type Request = { cx: BlockCx, host: number, window: string?, paths: { string }, sent: { [string]: string } }
type State = { requests: number }

-- Defines the git-agent block. `api` is the host half's `tern` module.
local function install(api: typeof(tern))
    local ui = api.ui
    -- The daemon does not read shell profiles, so its PATH can lack mise shims.
    local function programs(): { [string]: string }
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
                local body = api.json.encode({ key = key, directory = directory })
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

    cache = gitData.new(api, { programs = programs(), changed = schedule })

    api.block.define("git-agent", {
        init = function(_cx: BlockCx, _args: { string }, _saved: any): State
            return { requests = 0 }
        end,
        title = function() return "Worktree Git agent" end,
        view = function(state: State)
            return { main = ui.col({
                ui.text("Worktree Git agent"),
                ui.text("Runs Git for the worktree sidebar on this host. Requests: " .. state.requests),
            }) }
        end,
        event = function(state: State, ev: UiEvent, cx: BlockCx)
            if ev.ev ~= "action" or ev.act ~= "scan" or type(ev.value) ~= "string" then return end
            local ok, data = pcall(api.json.decode, ev.value)
            if not ok or type(data) ~= "table" or type(data.host) ~= "number" or type(data.paths) ~= "table" then return end
            local window = if type(data.window) == "string" then data.window else ev.window
            local slot = window or "any"
            local existing = requests[slot]
            local request: Request = if existing and existing.host == data.host then existing
                else { cx = cx, host = data.host, window = window, paths = {}, sent = {} }
            requests[slot] = request
            request.cx, request.paths = cx, {}
            for _, path in data.paths do
                if type(path) == "string" then table.insert(request.paths, path) end
            end
            if data.force then request.sent = {} end
            state.requests += 1
            publish(data.force == true)
        end,
    })
end

return { install = install }
