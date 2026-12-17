local data = require("./git-data")
local clock, pending, values = 0, {}, {}
local api = {
    runtime = { os = "linux" },
    now = function() return clock end,
    json = { decode = function(text) assert(values[text], "bad JSON"); return values[text] end },
    process = { run = function(argv, options, callback)
        table.insert(pending, { argv = argv, options = options, callback = callback })
    end },
}
local targets = {
    { host = 0, path = "/repo/sub dir", key = "0:/repo/sub dir" },
    { host = 0, path = "/repo/sub dir", key = "0:/repo/sub dir" },
}
local function reply(status, stdout, stderr)
    local process = table.remove(pending, 1)
    assert(process, "No pending process")
    process.callback({ status = status, stdout = stdout or "", stderr = stderr or "", timed_out = status == -1 })
    return process
end
local cache = data.new(api)
local directories = cache:scan(targets)
cache:scan(targets)
assert(#pending == 1, "The host cache must deduplicate paths and in-flight discovery")
local discovery = reply(0, "/repo\n/repo/.git\n")
assert(discovery.options.cwd == "/repo/sub dir", "Paths with spaces must remain one cwd argument")
reply(0, "git@github.com:Owner/repo.git\n")
values.good = { schema = 2, items = {
    { branch = "main", worktree = { path = "/repo", main = true, changes = {} } },
    { worktree = { path = "/repo.detached", main = false, changes = { conflicted = true } } },
} }
reply(0, "good")
local _, checkouts = cache:scan(targets)
assert(checkouts["0:/repo"].status == "Clean")
assert(checkouts["0:/repo"].main == true and checkouts["0:/repo.detached"].main == false)
assert(checkouts["0:/repo.detached"].branch == "Detached HEAD" and checkouts["0:/repo.detached"].status == "Conflicts")
assert(#pending == 0, "A completed snapshot must remain cached")
cache:invalidate()
cache:scan(targets)
cache:scan(targets)
assert(#pending == 2, "Invalidation overlaps a repository request")
reply(0, "/repo\n/repo/.git\n")
reply(0, "git@github.com:Owner/repo.git\n")
reply(-1, "", "deadline")
directories, checkouts = cache:scan(targets)
assert(checkouts["0:/repo"] and string.find(checkouts["0:/repo"].error, "Stale", 1, true), "A timeout must retain and label the last good snapshot")
cache:invalidate()
cache:scan(targets)
reply(0, "/repo\n/repo/.git\n")
reply(2, "", "No such remote origin")
reply(0, "good")
directories, checkouts = cache:scan(targets)
assert(checkouts["0:/repo"].remote == nil and checkouts["0:/repo"].error == nil, "No-origin repositories must recover into a local group")
cache:invalidate()
cache:scan(targets)
reply(0, "/repo\n/repo/.git\n")
reply(0, "https://github.com/Owner/repo\n")
reply(0, "invalid")
_, checkouts = cache:scan(targets)
assert(string.find(checkouts["0:/repo"].error, "Invalid Worktrunk", 1, true), "Malformed output must not imply empty or clean")
clock += 11000
cache:scan(targets)
local obsolete = table.remove(pending, 1)
local obsoleteRemote = table.remove(pending, 1)
targets = {}
cache:scan(targets)
obsolete.callback({ status = 0, stdout = "/old\n/old/.git\n", stderr = "" })
obsoleteRemote.callback({ status = 0, stdout = "git@github.com:Old/repo.git\n", stderr = "" })
_, checkouts = cache:scan(targets)
assert(next(checkouts) == nil and #pending == 0, "Late callbacks restore removed repositories")
targets = { { host = 0, path = "/plain", key = "0:/plain" } }
cache:scan(targets)
reply(128, "", "fatal: not a git repository (or any of the parent directories): .git")
directories = cache:scan(targets)
assert(not directories["0:/plain"].checkout and not directories["0:/plain"].error, "Non-Git directories must not become a failed repository")
-- Host agent: program overrides and change notices.
local notices = 0
local agentCache = data.new(api, { programs = { wt = "/shims/wt" }, changed = function() notices += 1 end })
pending = {}
agentCache:scan({ { host = 1, path = "/remote", key = "1:/remote" } })
reply(0, "/remote\n/remote/.git\n")
assert(notices == 1, "Discovery must notify the agent")
local remoteCall = reply(0, "git@github.com:Owner/repo.git\n")
values.remoteGood = { schema = 2, items = { { branch = "main", worktree = { path = "/remote", main = true, changes = {} } } } }
local wtCall = reply(0, "remoteGood")
assert(remoteCall.argv[1] == "git" and wtCall.argv[1] == "/shims/wt", "Program overrides must replace only the named program")
assert(notices == 2, "Repository answers must notify the agent")
local scanned = agentCache:scan({ { host = 1, path = "/remote", key = "1:/remote" } })
assert(scanned["1:/remote"].checkout.branch == "main" and scanned["1:/remote"].checkout.status == "Clean")
print("Passed host-cache single-flight, spaces, detached HEAD, conflicts, timeout, no remote, invalid output, late responses, non-Git directories, change notices and program overrides")
