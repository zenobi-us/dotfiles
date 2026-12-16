-- Round trip: the window's git-agents asks the host's git-agent block to scan a remote path,
-- the block runs Git on its own host and answers with worktree-git:// links into the window cache.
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
local clock = 0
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
        array = function(value) return value end,
    },
    ui = { col = function(children) return children end, text = function(value) return value end },
    block = { define = function(id, def) assert(id == "git-agent"); definition = def end },
}

require("./git-agent").install(tern)
local gitData = require("./git-data")
local agentsModule = require("./git-agents")
assert(definition, "The host half must define the git-agent block")

local cache = gitData.new(tern)
local agents = agentsModule.new(tern)
local panes = { { pane = 10, cwd = "\\home\\me\\repo" } }
local hostPanes = { 10 }
local opened, parked, events, links = {}, {}, {}, {}
local state = definition.init({}, {}, nil)
local blockCx = {}
function blockCx:open(url, opts)
    table.insert(links, { url = url, window = opts and opts.window })
    assert(agents:link({ url = url }, cache), "Agent links must be handled")
end
local cx = { hosts = {}, session = {}, layout = {} }
function cx.hosts:list()
    return { { id = 1, kind = "remote", state = "connected", current = true, panes = hostPanes } }
end
function cx.session:panes() return panes end
function cx.session:event(pane, ev)
    table.insert(events, pane)
    definition.event(state, ev, blockCx)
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
    local directories = cache:refresh(cx, owned)
    agents:sync(cx, cache.wanted, force)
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
