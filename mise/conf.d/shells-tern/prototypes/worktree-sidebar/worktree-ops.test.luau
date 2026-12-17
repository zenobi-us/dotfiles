local operations = require("./worktree-ops")
local pending, values, results = {}, {}, {}
local api = { process = {}, json = {} }
function api.process.run() error("Worktree operations must never start window-side processes") end
local ready = true
local workers = {
    available = function(host) return ready and host == 0 end,
    run = function(host, argv, cwd, timeout, callback)
        table.insert(pending, { host = host, argv = argv, options = { cwd = cwd, timeout_ms = timeout }, callback = callback })
    end,
}
function api.json.decode(text) assert(values[text], "invalid JSON"); return values[text] end
local source = { key = "0:/repo", path = "/repo", common = "0:/repo/.git", localHost = true, host = 0 }
local linked = { key = "0:/repo.feature", path = "/repo.feature", common = "0:/repo/.git", localHost = true, host = 0 }
local function done(checkout, err) table.insert(results, { checkout = checkout, error = err }) end
local function reply(status, stdout, stderr)
    local command = table.remove(pending, 1)
    assert(command, "No pending command")
    command.callback({ status = status, stdout = stdout or "", stderr = stderr or "", timed_out = status == -1 }, {})
    return command
end
values.normal = { schema = 2, items = {
    { branch = "main", worktree = { path = "/repo", main = true, changes = {} } },
    { branch = "feature", worktree = { path = "/repo.feature", main = false, changes = {} } },
    { branch = "spaces", worktree = { path = "/repo with spaces", main = false, changes = {} } },
} }
local function listing(value)
    reply(0, "/repo/.git\n")
    reply(0, value or "normal")
end
local ops = operations.new(api, workers)
ops:open(source, "/repo with spaces", done)
listing()
local command = reply(0)
assert(command.options.cwd == "/repo" and command.argv[#command.argv] == "/repo with spaces")
assert(results[#results].checkout.root == "/repo with spaces", "Opening must return the selected checkout, not the invoking cwd")
ops:open(linked, "/repo", done)
listing()
command = reply(0)
assert(command.options.cwd == linked.path and results[#results].checkout.root == "/repo", "Session entries must open worktrees from linked checkouts")
ops:open(source, "/missing", done)
listing()
assert(#pending == 0 and string.find(results[#results].error, "no longer available", 1, true))
ops:create(source, "", done)
assert(#pending == 0 and results[#results].error == "Enter a branch name")
ops:create(source, "feature/new", done)
listing()
reply(0, "feature/new\n")
command = reply(0)
assert(table.find(command.argv, "--create") and command.argv[#command.argv] == "feature/new")
values.created = { schema = 2, items = table.clone(values.normal.items) }
table.insert(values.created.items, { branch = "feature/new", worktree = { path = "/custom/new checkout", main = false, changes = {} } })
listing("created")
assert(results[#results].checkout.root == "/custom/new checkout", "Creation must use Worktrunk's actual path template")
ops:create(linked, "feature/child", done)
listing()
command = reply(0, "feature/child\n")
assert(command.options.cwd == linked.path, "Session branch validation must use its checkout")
command = reply(0)
assert(command.options.cwd == linked.path and table.find(command.argv, "--base=@"), "Session creation must branch from its own checkout")
values.sessionCreated = { schema = 2, items = table.clone(values.normal.items) }
table.insert(values.sessionCreated.items, { branch = "feature/child", worktree = { path = "/custom/session child", main = false, changes = {} } })
listing("sessionCreated")
assert(results[#results].checkout.root == "/custom/session child")
ops:create(source, "partial", done)
listing()
reply(0, "partial\n")
command = reply(1, "partial JSON", "Hook requires approval")
assert(not table.find(command.argv, "--yes") and not table.find(command.argv, "--no-hooks"), "Creation must preserve hook approvals")
assert(results[#results].checkout == nil and string.find(results[#results].error, "may already exist", 1, true), "A hook failure must not claim the checkout opened or was rolled back")
ops:create(source, "--force", done)
assert(#pending == 0 and results[#results].error, "Branch input must not become a Worktrunk flag")
ops:create(source, "invalid branch", done)
listing()
reply(1, "", "not a valid branch name")
assert(#pending == 0 and results[#results].error == "not a valid branch name")
ops:remove(source, done, function() return nil end)
listing()
assert(#pending == 0 and string.find(results[#results].error, "main worktree", 1, true), "Main checkout removal must be refused")
values.dirty = { schema = 2, items = table.clone(values.normal.items) }
values.dirty.items[2] = { branch = "feature", worktree = { path = "/repo.feature", main = false, changes = { untracked = true } } }
ops:remove(linked, done, function() return nil end)
listing("dirty")
assert(#pending == 0 and results[#results].error, "Dirty cached checkout data must never trigger removal")
values.locked = { schema = 2, items = table.clone(values.normal.items) }
values.locked.items[2] = { branch = "feature", worktree = { path = "/repo.feature", main = false, locked = { reason = "keep" }, changes = {} } }
ops:remove(linked, done, function() return nil end)
listing("locked")
assert(#pending == 0 and string.find(results[#results].error, "Unlock", 1, true))
ops:remove(linked, done, function() return nil end)
listing()
reply(0, "?? new file\000")
assert(#pending == 0 and string.find(results[#results].error, "untracked", 1, true), "Changes after list collection must stop removal")
ops:remove(linked, done, function() return "Agent started working" end)
listing()
reply(0, "")
assert(#pending == 0 and results[#results].error == "Agent started working", "Pane liveness must be rechecked immediately before removal")
ops:remove(linked, done, function() return nil end)
listing()
reply(0, "")
command = reply(0)
assert(command.options.cwd == "/repo" and command.argv[#command.argv] == "/repo.feature")
assert(table.find(command.argv, "--foreground") and table.find(command.argv, "--no-delete-branch"))
assert(not table.find(command.argv, "--force") and not table.find(command.argv, "--reap") and not table.find(command.argv, "--yes"))
assert(results[#results].checkout.root == "/repo.feature", "Successful removal must report the removed checkout")
ops:remove(linked, done, function() return nil end)
listing()
reply(0, "")
reply(1, "", "pre-remove hook needs approval")
assert(results[#results].checkout == nil and results[#results].error == "pre-remove hook needs approval")
ops:open(source, "/repo.feature", done)
reply(0, "/another/.git\n")
assert(#pending == 0 and string.find(results[#results].error, "repository at this path changed", 1, true), "Reused paths must not target another repository")
ops:create(source, "first", done)
ops:create(source, "second", done)
assert(#pending == 1 and results[#results].error == "Another action is running for this repository")
reply(-1, "", "deadline")
assert(next(ops.busy) == nil, "Failed actions must release the repository lock")
local remote = table.clone(source)
remote.localHost = false
remote.host = 1
ops:open(remote, "/repo.feature", done)
assert(#pending == 0 and results[#results].error, "Remote paths must never run local Git commands")
ops:create(source, "based", done, "origin/main")
listing()
reply(0, "based\n")
command = reply(1, "", "base missing")
assert(table.find(command.argv, "--base=origin/main"), "Creation must preserve an explicitly selected base")
ops:checkout(source, "feature", done)
listing()
assert(#pending == 0 and results[#results].checkout.root == "/repo.feature", "A branch with a checkout must be reused")
ops:checkout(source, "origin/new-remote", done, "new-remote")
listing()
command = reply(0)
assert(command.argv[#command.argv] == "origin/new-remote" and not table.find(command.argv, "--create"), "Remote checkout must not recreate the branch")
values.remoteCreated = { schema = 2, items = table.clone(values.normal.items) }
table.insert(values.remoteCreated.items, { branch = "new-remote", worktree = { path = "/custom/remote", main = false, changes = {} } })
listing("remoteCreated")
assert(results[#results].checkout.root == "/custom/remote", "Remote checkout must find the resulting local tracking branch")
ops:checkout(source, "missing", done)
listing()
reply(1, "", "branch missing")
assert(results[#results].error == "branch missing" and next(ops.busy) == nil)
print("Passed open/create/remove, custom paths, main/dirty/locked guards, raced changes, busy panes, approvals, stale identities, single-flight, and remote-host cases")

-- Remote hosts: commands go through the host's Git agent, never this machine's processes.
local sent, remoteReady = {}, false
local remoteOps = operations.new(api, {
    available = function(host) return remoteReady and host == 1 end,
    run = function(host, argv, cwd, timeout, callback) table.insert(sent, { host = host, argv = argv, cwd = cwd, timeout = timeout, callback = callback }) end,
})
local wsl = { key = "1:/home/me/repo.feature", path = "/home/me/repo.feature", common = "1:/home/me/repo/.git", localHost = false, host = 1 }
assert(not remoteOps:available(wsl), "A remote host without a Git agent must not offer Git actions")
remoteOps:open(wsl, "/home/me/repo", done)
assert(#sent == 0 and #pending == 0 and results[#results].error, "Without an agent remote actions must fail without running anything")
remoteReady = true
assert(remoteOps:available(wsl) and not remoteOps:available(source), "Every host needs its own worker, including the local host")
local function answer(status, stdout, stderr)
    local command = table.remove(sent, 1)
    assert(command, "No pending remote command")
    command.callback({ status = status, stdout = stdout or "", stderr = stderr or "", timed_out = false }, {})
    return command
end
values.wsl = { schema = 2, items = {
    { branch = "main", worktree = { path = "/home/me/repo", main = true, changes = {} } },
    { branch = "feature", worktree = { path = "/home/me/repo.feature", main = false, changes = {} } },
} }
remoteOps:remove(wsl, done, function() return nil end)
command = answer(0, "/home/me/repo/.git\n")
assert(command.host == 1 and command.cwd == "/home/me/repo.feature" and command.timeout == 4000)
answer(0, "wsl")
answer(0, "")
command = answer(0)
assert(command.argv[1] == "wt" and command.argv[2] == "remove" and command.cwd == "/home/me/repo" and command.timeout == 120000,
    "Remote removal must run Worktrunk on the host from the main checkout with the mutation timeout")
assert(#pending == 0 and results[#results].checkout.root == "/home/me/repo.feature", "Remote removal must never run local processes")
remoteOps:branches(wsl, function(items, err) results[#results + 1] = { branches = items, error = err } end)
command = answer(0, "refs/heads/main\nrefs/heads/feat/x\nrefs/remotes/origin/HEAD\nrefs/remotes/origin/main\nrefs/remotes/upstream/fix/y\n")
assert(command.argv[2] == "for-each-ref" and command.cwd == wsl.path)
local listed = results[#results].branches
assert(#listed == 4 and listed[1].name == "main" and listed[2].name == "feat/x" and not listed[2].remote, "Local branches must keep slashes")
assert(listed[3].name == "origin/main" and listed[3].remote == "origin" and listed[4].name == "upstream/fix/y" and listed[4].remote == "upstream",
    "Remote-tracking branches must skip HEAD and name their remote")
ready = false
assert(not ops:available(source), "The local host must wait for its worker too")
ops:open(source, "/repo.feature", done)
assert(#pending == 0 and results[#results].error, "A missing local worker must not fall back to window-side execution")
print("Passed all-host worker routing, missing local and remote workers, remote removal, and branch listing")
