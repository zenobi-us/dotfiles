--!strict
export type Agent = { name: string, status: string }
export type Pane = {
    id: number, name: string, agent: Agent?, focused: boolean, cwd: string,
    kind: PaneKind?,
    sessionId: number, session: string, tabId: number, tab: string, breadcrumb: string?,
}
export type Checkout = { root: string, common: string, remote: string?, branch: string?, main: boolean?, locked: boolean?, status: string?, error: string? }
export type Directory = { checkout: Checkout?, error: string?, loading: boolean? }
export type Worktree = { key: string, path: string, branch: string, hint: string?, status: string?, activity: string?, main: boolean?, common: string?, localHost: boolean, host: number, hostName: string, panes: { Pane } }
export type SessionHost = { id: number, name: string }
export type Repo = { key: string, name: string, label: string, hosts: { SessionHost }, worktrees: { Worktree } }
export type Input = {
    panes: { PaneInfo }, tabs: { TabInfo }, sessions: { ManagedSession }, hosts: { ManagedHost },
    agents: { AgentBlock }, directories: { [string]: Directory },
    owned: { [number]: boolean }, focused: number?,
}

-- A Windows client reports some remote POSIX cwds with backslashes (\home\me).
-- Rewrites those to forward slashes. Leaves drive paths (C:\) and UNC paths (\\server) alone.
local function normalize(path: string): string
    if string.match(path, "^\\[^\\]") then return (string.gsub(path, "\\", "/")) end
    return path
end

local function location(host: number, path: string): string
    return tostring(host) .. ":" .. path
end

local function remoteKey(remote: string): string
    local scheme, authority, path = string.match(remote, "^(%a[%w+.-]*)://([^/]+)/(.*)$")
    if scheme and authority and path then
        authority = string.gsub(authority, "^.*@", "")
        authority = string.lower(authority)
        if scheme == "https" then authority = string.gsub(authority, ":443$", "")
        elseif scheme == "http" then authority = string.gsub(authority, ":80$", "")
        elseif scheme == "ssh" then authority = string.gsub(authority, ":22$", "") end
    else
        authority, path = string.match(remote, "^[^/@:]+@([^/:]+):(.+)$")
        if not authority then authority, path = string.match(remote, "^([^/:]+):(.+)$") end
        if authority then authority = string.lower(authority) end
    end
    if authority and path then
        path = string.gsub(path, "[?#].*$", "")
        path = string.gsub(path, "/+$", "")
        path = string.gsub(path, "%.git$", "")
        return authority .. "/" .. path
    end
    return remote
end

local function activity(panes: { Pane }): string
    local working, waiting = 0, 0
    for _, pane in panes do
        local agent = pane.agent
        if agent then
            if agent.status == "Working" then working += 1
            elseif agent.status == "Needs input" then waiting += 1 end
        end
    end
    local parts: { string } = {}
    if waiting > 0 then table.insert(parts, waiting .. " needs input") end
    if working > 0 then table.insert(parts, working .. " working") end
    return table.concat(parts, " · ")
end

local states: { [string]: string } = { working = "Working", waiting_input = "Needs input", idle = "Idle", exited = "Exited" }

local function checkout(item: any, common: string, remote: string?): Checkout?
    if type(item) ~= "table" or type(item.worktree) ~= "table" or type(item.worktree.path) ~= "string" then return nil end
    local worktree = item.worktree
    local changes = worktree.changes
    local status = if worktree.prunable then "Prunable"
        elseif worktree.operation then tostring(worktree.operation)
        elseif type(changes) ~= "table" then "Status unavailable"
        elseif changes.conflicted then "Conflicts"
        elseif changes.staged or changes.modified or changes.untracked or changes.renamed or changes.deleted then "Dirty"
        else "Clean"
    return {
        root = worktree.path, common = common, remote = remote,
        branch = if type(item.branch) == "string" then item.branch else "Detached HEAD",
        main = if type(worktree.main) == "boolean" then worktree.main else nil,
        locked = worktree.locked ~= nil, status = status,
    }
end

local function build(input: Input): { Repo }
    local repos: { Repo } = {}
    local byRepo: { [string]: Repo } = {}
    local byWorktree: { [string]: Worktree } = {}
    local sessions: { [number]: ManagedSession } = {}
    local tabs: { [number]: TabInfo } = {}
    local hosts: { [number]: ManagedHost } = {}
    local paneHosts: { [number]: number } = {}
    local agents: { [number]: AgentBlock } = {}
    for _, session in input.sessions do sessions[session.id] = session end
    for _, tab in input.tabs do tabs[tab.id] = tab end
    for _, host in input.hosts do
        hosts[host.id] = host
        for _, pane in host.panes do paneHosts[pane] = host.id end
    end
    for _, agent in input.agents do agents[agent.pane] = agent end

    for _, pane in input.panes do
        if input.owned[pane.pane] then continue end
        local tab = if pane.tab then tabs[pane.tab] else nil
        local session = if tab then sessions[tab.session] else nil
        local host = if session then session.host else paneHosts[pane.pane]
        if not host then continue end
        local cwd = normalize(pane.cwd or "")
        local directory = input.directories[location(host, cwd)]
        local checkout = if directory then directory.checkout else nil
        local path = if checkout then checkout.root else cwd
        local remote = if checkout and checkout.remote then remoteKey(checkout.remote) else nil
        local repoKey = if remote then "remote:" .. remote
            elseif checkout then "local:" .. location(host, checkout.common)
            else "unresolved:" .. tostring(host)
        local name = remote or (if checkout then checkout.common else "Outside Git / unresolved")
        local repo: Repo = byRepo[repoKey] or {
            key = repoKey, name = name, label = if remote then string.match(remote, "^[^/]+/(.+)$") or remote else name,
            hosts = {}, worktrees = {},
        }
        if not byRepo[repoKey] then byRepo[repoKey] = repo; table.insert(repos, repo) end
        local key = location(host, path)
        local item: Worktree = byWorktree[key] or {
            key = key, path = path, branch = if checkout then checkout.branch or "Branch unavailable" else "Unresolved directory",
            status = if checkout then checkout.error or checkout.status
                elseif directory then directory.error or (if directory.loading then "Loading…" else "Not a Git checkout") else "Git data unavailable",
            main = if checkout then checkout.main else nil, common = if checkout then checkout.common else nil,
            localHost = hosts[host] ~= nil and hosts[host].kind == "local",
            host = host, hostName = if hosts[host] then hosts[host].name else "Unknown host", panes = {},
        }
        if not byWorktree[key] then byWorktree[key] = item; table.insert(repo.worktrees, item) end
        local sourceAgent = agents[pane.pane]
        local agent: Agent? = nil
        if sourceAgent then
            agent = { name = if type(sourceAgent.command) == "string" then sourceAgent.command else "Agent",
                status = states[sourceAgent.state] or "Unknown" }
        end
        table.insert(item.panes, {
            id = pane.pane, name = pane.title, agent = agent, focused = input.focused == pane.pane, cwd = cwd,
            kind = if sourceAgent and (pane.kind == nil or pane.kind == "terminal") then "agent" else pane.kind,
            sessionId = if session then session.id else 0, session = if session then session.name else "Parked panes",
            tabId = if tab then tab.id else 0, tab = if tab then tab.name or tab.title else "Parked",
        })
    end
    local labels: { [string]: number } = {}
    for _, repo in repos do labels[repo.label] = (labels[repo.label] or 0) + 1 end
    table.sort(repos, function(a: Repo, b: Repo) return a.name < b.name end)
    for _, repo in repos do
        if labels[repo.label] > 1 then repo.label = repo.name end
        local included: { [number]: boolean } = {}
        for _, item in repo.worktrees do
            if not included[item.host] then
                included[item.host] = true
                table.insert(repo.hosts, { id = item.host, name = item.hostName })
            end
        end
        table.sort(repo.hosts, function(a: SessionHost, b: SessionHost)
            return if a.name == b.name then a.id < b.id else a.name < b.name
        end)
        local branches: { [string]: number } = {}
        for _, item in repo.worktrees do branches[item.branch] = (branches[item.branch] or 0) + 1 end
        table.sort(repo.worktrees, function(a: Worktree, b: Worktree) return a.key < b.key end)
        for _, item in repo.worktrees do
            item.activity = activity(item.panes)
            if branches[item.branch] > 1 then item.hint = item.hostName .. " · " .. item.path end
            local names: { [string]: number } = {}
            for _, pane in item.panes do names[pane.name] = (names[pane.name] or 0) + 1 end
            for _, pane in item.panes do
                if names[pane.name] > 1 then pane.breadcrumb = pane.session .. " / " .. pane.tab .. " · " .. pane.id end
            end
            table.sort(item.panes, function(a: Pane, b: Pane)
                if a.sessionId ~= b.sessionId then return a.sessionId < b.sessionId end
                local aPosition = if tabs[a.tabId] then tabs[a.tabId].position else 0
                local bPosition = if tabs[b.tabId] then tabs[b.tabId].position else 0
                if aPosition ~= bPosition then return aPosition < bPosition end
                return a.id < b.id
            end)
        end
    end
    return repos
end

return { activity = activity, remoteKey = remoteKey, location = location, normalize = normalize, checkout = checkout, build = build }
