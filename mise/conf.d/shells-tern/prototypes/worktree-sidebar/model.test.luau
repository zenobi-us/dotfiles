--!strict
local model = require("./model")
local cases = 0
local function expect(statuses: { string }, expected: string)
    local panes: { model.Pane } = {}
    for id, value in statuses do
        table.insert(panes, { id = id, name = "Agent", focused = false, agent = { name = "omp", status = value },
            cwd = "/repo", sessionId = 1, session = "Development", tabId = 11, tab = "Agents" })
    end
    local actual = model.activity(panes)
    assert(actual == expected, "Expected " .. expected .. ", got " .. actual)
    cases += 1
end
expect({}, "")
expect({ "Idle" }, "")
expect({ "Exited", "Idle" }, "")
expect({ "Idle", "Needs input" }, "1 needs input")
expect({ "Needs input", "Working" }, "1 needs input · 1 working")
expect({ "Working", "Needs input" }, "1 needs input · 1 working")
expect({ "Working", "Working", "Needs input" }, "1 needs input · 2 working")
assert(model.remoteKey("git@github.com:Owner/repo.git") == model.remoteKey("https://github.com/Owner/repo"))
assert(model.remoteKey("ssh://git@GitHub.com:22/Owner/repo.git/") == "github.com/Owner/repo")
assert(model.remoteKey("https://secret:token@github.com:443/Owner/repo.git") == "github.com/Owner/repo")
assert(model.remoteKey("git@other.test:Owner/repo.git") ~= model.remoteKey("git@github.com:Owner/repo.git"))
assert(model.remoteKey("git@github.com:Owner/fork.git") ~= model.remoteKey("git@github.com:Owner/repo.git"))

local a: model.Checkout = { root = "/repo", common = "/repo/.git", remote = "git@github.com:Owner/repo.git", branch = "main" }
local b: model.Checkout = { root = "/repo.feature", common = "/repo/.git", remote = "https://github.com/Owner/repo", branch = "main" }
local clone: model.Checkout = { root = "/clone", common = "/clone/.git", remote = "https://github.com/Owner/repo.git", branch = "Detached HEAD" }
local input: model.Input = {
    panes = {
        { pane = 1, title = "Implementation", kind = "terminal", cwd = "/repo/src", tab = 11 },
        { pane = 2, title = "Review", cwd = "/repo.feature", tab = 11 },
        { pane = 3, title = "Independent session", cwd = "/repo", tab = 22 },
        { pane = 4, title = "Detached checkout", kind = "browser", cwd = "/clone/deep/path", tab = 22 },
        { pane = 99, title = "Sidebar", cwd = "/repo", tab = 11 },
    },
    tabs = { { id = 11, session = 1, title = "Mixed", position = 1 }, { id = 22, session = 2, title = "Review", position = 1 } },
    sessions = { { id = 1, name = "Development", host = 0 }, { id = 2, name = "Review", host = 0 } },
    hosts = { { id = 0, name = "Local", kind = "local", panes = { 1, 2, 3, 4, 99 } } },
    agents = { { pane = 1, state = "working" }, { pane = 2, state = "waiting_input", last_message = "Approve?" } },
    directories = { ["0:/repo/src"] = { checkout = a }, ["0:/repo.feature"] = { checkout = b }, ["0:/repo"] = { checkout = a }, ["0:/clone/deep/path"] = { checkout = clone } },
    owned = { [99] = true }, focused = 2,
}
local repos = model.build(input)
assert(#repos == 1 and repos[1].name == "github.com/Owner/repo" and repos[1].label == "Owner/repo")
assert(#repos[1].hosts == 1 and repos[1].hosts[1].name == "Local", "The pill must show the session host, not the Git remote domain")
assert(#repos[1].worktrees == 3, "Same branch names and separate clones must retain distinct worktrees")
local main, feature, detached
for _, item in repos[1].worktrees do
    if item.path == "/repo" then main = item elseif item.path == "/repo.feature" then feature = item else detached = item end
end
assert(main and feature and detached)
assert(#main.panes == 2, "Panes from both real sessions must appear directly under their checkout")
assert(main.panes[1].session == "Development" and main.panes[1].tab == "Mixed" and main.panes[1].cwd == "/repo/src")
assert(main.panes[2].sessionId == 2 and main.panes[2].tabId == 22, "Flattening must preserve navigation metadata")
assert(not main.panes[1].breadcrumb and not main.panes[2].breadcrumb, "Unique pane names must not repeat session and tab names")
assert(feature.panes[1].id == 2 and feature.panes[1].focused and model.activity(feature.panes) == "1 needs input")
assert(detached.branch == "Detached HEAD" and #detached.panes == 1, "A pane in a detached checkout subdirectory must appear")
assert(main.panes[1].kind == "agent", "Recognised agents in terminal panes must use the agent type")
assert(main.panes[2].kind == nil, "Missing kinds must remain unknown, not become terminals")
assert(detached.panes[1].kind == "browser", "Native block kinds must survive checkout grouping")
assert(main.hint and feature.hint, "Same branch names must retain checkout context")
input.panes[3].title = "Implementation"
local duplicated = model.build(input)[1].worktrees[2].panes
assert(duplicated[1].breadcrumb == "Development / Mixed · 1" and duplicated[2].breadcrumb == "Review / Review · 3")
input.tabs[1].position = 2
assert(model.build(input)[1].worktrees[2].panes[1].id == 1, "Tab reordering must retain pane identity")
input.panes[4].tab = 33
table.insert(input.tabs, { id = 33, session = 3, title = "Remote review", position = 1 })
table.insert(input.sessions, { id = 3, name = "Remote session", host = 1 })
table.insert(input.hosts, { id = 1, name = "RemoteBox", kind = "remote", panes = { 4 } })
table.insert(input.hosts, { id = 2, name = "Unused", kind = "remote", panes = {} })
input.directories["1:/clone/deep/path"] = { checkout = clone }
repos = model.build(input)
assert(#repos == 1 and #repos[1].hosts == 2 and repos[1].hosts[1].name == "Local" and repos[1].hosts[2].name == "RemoteBox",
    "One remote spanning session hosts must show one pill per contributing host")
input.panes[4].tab = 22
table.remove(input.tabs)
table.remove(input.sessions)
table.remove(input.hosts)
table.remove(input.hosts)
assert(#model.build(input)[1].hosts == 1, "Hosts without remaining worktree panes must lose their pill")
clone.remote = "https://gitlab.com/Owner/repo.git"
repos = model.build(input)
assert(#repos == 2 and repos[1].label == repos[1].name and repos[2].label == repos[2].name,
    "Identical repo paths on different Git hosts must retain distinguishable remote labels")
a.remote, b.remote, clone.remote = nil, nil, nil
repos = model.build(input)
assert(#repos == 2, "Unrelated local repositories must not merge into one no-remote group")
input.directories = {}
repos = model.build(input)
assert(#repos == 1 and repos[1].name == "Outside Git / unresolved")
assert(repos[1].worktrees[1].status == "Git data unavailable", "Missing metadata must not imply clean or idle")
input.panes = {}
assert(#model.build(input) == 0, "Closing all content panes must remove every remote and worktree group")
print("Passed " .. cases .. " activity-count cases and flat panes, remote grouping, duplicate labels, selected context, stable IDs, and occupied-worktree cases")
local parsed = model.checkout({ branch = "main", worktree = { path = "/repo", main = true, changes = {} } }, "0:/repo/.git", nil)
assert(parsed.main == true and parsed.status == "Clean", "Main worktree identity must come from Git metadata, not branch spelling")
local secondary = model.checkout({ branch = "main", worktree = { path = "/linked", main = false, changes = {} } }, "0:/repo/.git", nil)
assert(secondary.main == false, "A linked worktree named main must not gain main-worktree actions")
