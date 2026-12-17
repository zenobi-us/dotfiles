-- Round trip: the window's git-agents asks the host's git-agent block to scan a remote path,
-- the block runs Git on its own host and answers with worktree-git:// links into the window cache.
for _, hostKind in { "local", "remote" } do
local stored = {}
-- Canonical text for a value, so equal values encode to equal ids, as real JSON text would.
local function canonical(value)
    if type(value) ~= "table" then return tostring(value) end
    local keys = {}
    for key in value do table.insert(keys, tostring(key)) end
    table.sort(keys)
    local parts = {}
    for _, key in keys do table.insert(parts, key .. "=" .. canonical(value[key] or value[tonumber(key)])) end
    return "{" .. table.concat(parts, ",") .. "}"
end
local pending, timers = {}, {}
local clock = 1.25
local definition
local tern = {
    plugin = { id = "p" },
    runtime = { os = "windows" },
    now = function() return clock end,
    getenv = function(name) return if name == "HOME" then "/h" else nil end,
    fs = { exists = function(path) return path == "/h/.local/share/mise/shims/wt" end },
    timer = function(_ms, fn) table.insert(timers, fn) end,
    process = { run = function(argv, options, callback) table.insert(pending, { argv = argv, options = options, callback = callback }) end },
    json = {
        encode = function(value) local id = canonical(value); stored[id] = value; return id end,
        decode = function(text) assert(stored[text], "bad JSON " .. text); return stored[text] end,
        array = function(value) return setmetatable(value, { __metatable = "json-array" }) end,
    },
    ui = { col = function(children) return children end, text = function(value) return value end },
    block = { define = function(id, def) assert(id == "git-agent"); definition = def end },
}

require("./git-agent").install(tern)
local agentsModule = require("./git-agents")
assert(definition, "The host half must define the git-agent block")

local agents = agentsModule.new(tern)
local panes = { { pane = 10, cwd = "\\home\\me\\repo" } }
local hostPanes = { 10 }
local opened, parked, events, links = {}, {}, {}, {}
local state = definition.init({}, {}, nil)
local blockCx = {}
function blockCx:open(url, opts)
    table.insert(links, { url = url, window = opts and opts.window })
    assert(agents:link({ url = url, pane = 999 }), "Channel-correlated replies must not depend on the focused pane")
end
local cx = { hosts = {}, session = {}, layout = {} }
function cx.hosts:list()
    return { { id = 1, kind = hostKind, state = "connected", current = true, panes = hostPanes } }
end
function cx.session:panes() return panes end
function cx.session:pane(id)
    for _, pane in panes do if pane.pane == id then return pane end end
    return nil
end
function cx:run(pane, text)
    table.insert(events, pane)
    for i = 1, #text do
        local char = string.sub(text, i, i)
        definition.key(state, { name = if char == "\r" then "enter" else char, text = if char == "\r" then nil else char }, blockCx)
    end
end
function cx.layout:park(pane) table.insert(parked, pane) end
function cx:new_block(kind, _args, _how, opts)
    assert(kind == "p.git-agent" and opts.focus == false, "The agent must open without focus")
    table.insert(opened, kind)
    table.insert(panes, { pane = 20, cwd = "", block = kind })
    table.insert(hostPanes, 20)
    return 20
end
function cx:window_key() return "w1" end
local function reply(status, stdout)
    local process = table.remove(pending, 1)
    assert(process, "No pending process")
    process.callback({ status = status, stdout = stdout, stderr = "", timed_out = false })
    return process
end
local function flush()
    local due = timers
    timers = {}
    for _, fn in due do fn() end
end
local function sync(force)
    local owned = agents:panes(cx)
    local directories = agents:refresh(cx, owned, force)
    return directories, owned
end

local directories = sync()
assert(directories["1:/home/me/repo"].error == "Waiting for Git data from this host")
assert(#opened == 1 and parked[1] == 20, "A remote host without an agent must get one parked agent block")
assert(#events == 1 and events[1] == 20, "The window must send the scan to the agent")
local discovery = reply(0, "/home/me/repo\n/home/me/repo/.git\n")
assert(discovery.options.cwd == "/home/me/repo" and discovery.argv[1] == "git", "The agent must run Git at the normalized path")
flush()
assert(#links >= 1 and links[#links].window == "w1", "Answers must go to the window that asked")
reply(0, "git@github.com:Owner/repo.git\n")
stored.list = { schema = 2, items = { { branch = "main", worktree = { path = "/home/me/repo", main = true, changes = {} } } } }
local wt = reply(0, "list")
assert(wt.argv[1] == "/h/.local/share/mise/shims/wt", "The agent must find wt outside the daemon PATH")
flush()
local owned
directories, owned = sync()
assert(owned[20], "The agent pane must stay out of the sidebar")
local checkout = directories["1:/home/me/repo"].checkout
assert(checkout and checkout.branch == "main" and checkout.remote == "git@github.com:Owner/repo.git", "Remote Git data must reach the sidebar")
assert(#opened == 1 and #events == 1, "Unchanged paths must not open agents or resend within the resend window")
local sentLinks = #links
clock += 6000
sync()
assert(#events == 2, "The window must repeat the scan after the resend window")
assert(#links == sentLinks and #pending == 0, "Cached, unchanged answers must not be sent or rescanned again")
sync(true)
assert(#events == 3, "A forced refresh must resend the scan")
assert(#links == sentLinks + 1, "A forced scan must resend the current answer at once")
assert(#pending == 2, "A forced scan must rediscover the directory and its repository")
print("Passed agent open and park, scan request, host-side Git, wt lookup, window-targeted answers, resend throttling, and unchanged-answer suppression")

-- Worktree commands: the window sends `run` to the agent, which runs it on its host and answers by link.
function cx.session:pane(id) return if id == 20 then { pane = 20, block = "p.git-agent" } else nil end
local answers = {}
function blockCx:open(url, opts)
    table.insert(links, { url = url, window = opts and opts.window })
    assert(agents:link({ url = url, pane = 999 }, cx), "Run answers must be correlated by their channel")
end
local function flushWith(context)
    local due = timers
    timers = {}
    for _, fn in due do fn(context) end
end
local function run(argv, timeout)
    agents:run(1, argv, "/home/me/repo", timeout or 4000, function(result, fresh) table.insert(answers, { result = result, cx = fresh }) end)
    flushWith(cx)
end
assert(agents:available(1) and not agents:available(2), "Only hosts with an agent can run commands")
pending = {}
run({ "wt", "--config-set", "list.json-schema=2", "list", "--format=json" })
local process = table.remove(pending, 1)
assert(process and process.argv[1] == "/h/.local/share/mise/shims/wt" and process.argv[4] == "list", "The agent must run wt from its own PATH lookup")
assert(process.options.cwd == "/home/me/repo" and process.options.timeout_ms == 4000)
process.callback({ status = 0, stdout = "listed", stderr = "", timed_out = false })
assert(#answers == 1 and answers[1].result.stdout == "listed" and answers[1].cx == cx, "The answer must reach the caller with the window context")
assert(links[#links].window == "w1", "The answer must go to the window that asked")
for _, argv in { { "sh", "-c", "id" }, { "git", "-c", "core.sshCommand=x", "fetch" }, { "git", "push" }, { "wt", "--config-set", "post-create=x", "list" }, { "wt", "step" } } do
    run(argv)
    assert(#pending == 0, "The agent must refuse " .. table.concat(argv, " "))
    assert(answers[#answers].result.status == -1 and string.find(answers[#answers].result.stderr, "refused", 1, true))
end
run({ "wt", "remove", "--foreground", "--", "/home/me/repo.x" }, 120000)
process = table.remove(pending, 1)
assert(process and process.options.timeout_ms == 120000, "Mutations keep their long timeout on the host")
local before = #answers
clock += 120000 + 15000
flushWith(cx)
assert(#answers == before + 1 and answers[#answers].result.timed_out, "A command the agent never answers must fail after its deadline")
process.callback({ status = 0, stdout = "late", stderr = "", timed_out = false })
assert(#answers == before + 1, "A late answer must not finish the command twice")
agents.byHost[1] = nil
run({ "git", "status" })
assert(#pending == 0 and string.find(answers[#answers].result.stderr, "not running", 1, true), "Without an agent the command must fail at once")
print("Passed " .. hostKind .. " host worker routing, wt lookup, refused commands, deadlines, late answers, and missing agents")
end
