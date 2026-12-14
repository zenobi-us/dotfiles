local data = require("./git-data")
local model = require("./model")
local clock, pending, values = 0, {}, {}
local api = {
    runtime = { os = "linux" },
    now = function() return clock end,
    json = { decode = function(text) assert(values[text], "bad JSON"); return values[text] end },
    process = { run = function(argv, options, callback)
        table.insert(pending, { argv = argv, options = options, callback = callback })
    end },
}
local panes = { { pane = 1, cwd = "/repo/sub dir" }, { pane = 2, cwd = "/repo/sub dir" }, { pane = 3, cwd = "/remote" } }
local cx = { hosts = {}, session = {} }
function cx.hosts:list()
    return { { id = 0, kind = "local", panes = { 1, 2 } }, { id = 1, kind = "remote", panes = { 3 } } }
end
function cx.session:panes() return panes end
local function reply(status, stdout, stderr)
    local process = table.remove(pending, 1)
    assert(process, "No pending process")
    process.callback({ status = status, stdout = stdout or "", stderr = stderr or "", timed_out = status == -1 })
    return process
end
local cache = data.new(api)
local directories = cache:refresh(cx, {})
assert(#pending == 1, "Same directory launches duplicate Git discovery, or a remote path runs locally")
assert(directories["1:/remote"].error == "Git data unavailable on this host")
cache:refresh(cx, {})
assert(#pending == 1, "Refresh overlaps in-flight discovery")
local discovery = reply(0, "/repo\n/repo/.git\n")
assert(discovery.options.cwd == "/repo/sub dir", "Paths with spaces must remain one cwd argument")
reply(0, "git@github.com:Owner/repo.git\n")
values.good = { schema = 2, items = {
    { branch = "main", worktree = { path = "/repo", main = true, changes = {} } },
    { worktree = { path = "/repo.detached", main = false, changes = { conflicted = true } } },
} }
reply(0, "good")
local _, checkouts = cache:refresh(cx, {})
assert(checkouts["0:/repo"].status == "Clean")
assert(checkouts["0:/repo"].main == true and checkouts["0:/repo.detached"].main == false)
assert(checkouts["0:/repo.detached"].branch == "Detached HEAD" and checkouts["0:/repo.detached"].status == "Conflicts")
assert(#pending == 0, "A completed snapshot must remain cached")
cache:invalidate()
cache:refresh(cx, {})
cache:refresh(cx, {})
assert(#pending == 2, "Invalidation overlaps a repository request")
reply(0, "/repo\n/repo/.git\n")
reply(0, "git@github.com:Owner/repo.git\n")
reply(-1, "", "deadline")
directories, checkouts = cache:refresh(cx, {})
assert(checkouts["0:/repo"] and string.find(checkouts["0:/repo"].error, "Stale", 1, true), "A timeout must retain and label the last good snapshot")
cache:invalidate()
cache:refresh(cx, {})
reply(0, "/repo\n/repo/.git\n")
reply(2, "", "No such remote origin")
reply(0, "good")
directories, checkouts = cache:refresh(cx, {})
assert(checkouts["0:/repo"].remote == nil and checkouts["0:/repo"].error == nil, "No-origin repositories must recover into a local group")
cache:invalidate()
cache:refresh(cx, {})
reply(0, "/repo\n/repo/.git\n")
reply(0, "https://github.com/Owner/repo\n")
reply(0, "invalid")
_, checkouts = cache:refresh(cx, {})
assert(string.find(checkouts["0:/repo"].error, "Invalid Worktrunk", 1, true), "Malformed output must not imply empty or clean")
clock += 11000
cache:refresh(cx, {})
local obsolete = table.remove(pending, 1)
local obsoleteRemote = table.remove(pending, 1)
panes = {}
cache:refresh(cx, {})
obsolete.callback({ status = 0, stdout = "/old\n/old/.git\n", stderr = "" })
obsoleteRemote.callback({ status = 0, stdout = "git@github.com:Old/repo.git\n", stderr = "" })
_, checkouts = cache:refresh(cx, {})
assert(next(checkouts) == nil and #pending == 0, "Late callbacks restore removed repositories")
panes = { { pane = 1, cwd = "/plain" } }
cache:refresh(cx, {})
reply(128, "", "fatal: not a git repository (or any of the parent directories): .git")
directories = cache:refresh(cx, {})
assert(not directories["0:/plain"].checkout and not directories["0:/plain"].error, "Non-Git directories must not become a failed repository")
print("Passed single-flight, spaces, remote-host isolation, detached HEAD, conflicts, timeout, no remote, invalid output, late responses, and non-Git directory cases")
