--!strict
local model = require("./model")
type Checkout = model.Checkout
type Directory = model.Directory

type Repository = { host: number, root: string, remote: string?, checkouts: { Checkout }, error: string?, updated: number, loading: boolean }
type Entry = { directory: Directory, repository: string?, updated: number, loading: boolean }
export type Cache = {
    directories: { [string]: Entry }, repositories: { [string]: Repository },
    api: typeof(tern),
    refresh: (self: Cache, cx: WindowCx, owned: { [number]: boolean }, force: boolean?) -> ({ [string]: Directory }, { [string]: Checkout }),
    invalidate: (self: Cache) -> (),
}

local function trim(text: string): string
    return (string.gsub(text, "%s+$", ""))
end

local function run(self: Cache, argv: { string }, cwd: string, done: (ProcessResult) -> ())
    local ok, err = pcall(function()
        self.api.process.run(argv, { cwd = cwd, timeout_ms = 4000, env = { LC_ALL = "C", GIT_OPTIONAL_LOCKS = "0" } }, function(result) done(result) end)
    end)
    if not ok then done({ status = -1, stdout = "", stderr = tostring(err), timed_out = false }) end
end

local function finishRepository(self: Cache, key: string, repo: Repository, error: string?)
    if self.repositories[key] ~= repo then return end
    repo.loading, repo.updated, repo.error = false, self.api.now(), error
end

local function refreshRepository(self: Cache, key: string, repo: Repository)
    repo.loading = true
    run(self, { "git", "remote", "get-url", "origin" }, repo.root, function(remote)
        if self.repositories[key] ~= repo then return end
        if remote.status ~= 0 and remote.status ~= 2 then
            finishRepository(self, key, repo, "Remote unavailable: " .. trim(remote.stderr))
            return
        end
        local url = if remote.status == 0 then trim(remote.stdout) else nil
        repo.remote = url
        run(self, { "wt", "--config-set", "list.json-schema=2", "--config-set", "list.full=false", "list", "--format=json" }, repo.root, function(result)
            if self.repositories[key] ~= repo then return end
            if result.status ~= 0 then
                finishRepository(self, key, repo, "Worktrunk unavailable: " .. trim(result.stderr))
                return
            end
            local ok, response = pcall(self.api.json.decode, result.stdout)
            if not ok or type(response) ~= "table" or response.schema ~= 2 or type(response.items) ~= "table" then
                finishRepository(self, key, repo, "Invalid Worktrunk response; refresh to retry")
                return
            end
            local checkouts: { Checkout } = {}
            for _, item in response.items do
                local checkout = model.checkout(item, key, url)
                if checkout then table.insert(checkouts, checkout) end
            end
            repo.remote, repo.checkouts = url, checkouts
            finishRepository(self, key, repo, nil)
        end)
    end)
end

local function discover(self: Cache, host: number, path: string, key: string, entry: Entry)
    entry.loading, entry.directory.loading = true, true
    run(self, { "git", "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir" }, path, function(result)
        if self.directories[key] ~= entry then return end
        entry.loading, entry.directory.loading, entry.updated = false, false, self.api.now()
        if result.status ~= 0 then
            if string.find(result.stderr, "not a git repository", 1, true) then
                entry.directory = {}
                entry.repository = nil
            else
                entry.directory.error = "Git unavailable: " .. trim(result.stderr)
            end
            return
        end
        local root, common = string.match(result.stdout, "^([^\r\n]+)\r?\n([^\r\n]+)")
        if not root or not common then entry.directory.error = "Invalid Git checkout response"; return end
        local repoKey = model.location(host, common)
        entry.repository = repoKey
        local repo: Repository = self.repositories[repoKey] or {
            host = host, root = root, checkouts = {}, updated = -math.huge, loading = false,
        }
        if not self.repositories[repoKey] then
            self.repositories[repoKey] = repo
        end
        entry.directory = { checkout = { root = root, common = repoKey, remote = repo.remote, branch = "Branch unavailable" }, loading = repo.loading }
        if not repo.loading and self.api.now() - repo.updated >= 10000 then refreshRepository(self, repoKey, repo) end
    end)
end

local function refresh(self: Cache, cx: WindowCx, owned: { [number]: boolean }, force: boolean?): ({ [string]: Directory }, { [string]: Checkout })
    local localPanes: { [number]: boolean } = {}
    local paneHosts: { [number]: number } = {}
    for _, host in cx.hosts:list() do
        for _, pane in host.panes do
            paneHosts[pane] = host.id
            if host.kind == "local" and self.api.runtime.os ~= "ios" then localPanes[pane] = true end
        end
    end
    local used: { [string]: boolean } = {}
    local activeRepositories: { [string]: boolean } = {}
    local directories: { [string]: Directory } = {}
    local checkouts: { [string]: Checkout } = {}
    for _, pane in cx.session:panes() do
        if owned[pane.pane] then continue end
        local host = paneHosts[pane.pane]
        if not host then continue end
        local path = pane.cwd or ""
        local key = model.location(host, path)
        if used[key] then continue end
        used[key] = true
        if not localPanes[pane.pane] then
            directories[key] = { error = "Git data unavailable on this host" }
            continue
        end
        if path == "" then directories[key] = { error = "Directory unavailable" }; continue end
        local entry: Entry = self.directories[key] or {
            directory = { loading = true }, updated = -math.huge, loading = false,
        }
        if not self.directories[key] then
            self.directories[key] = entry
        end
        if not entry.loading and (force or self.api.now() - entry.updated >= 10000) then discover(self, host, path, key, entry) end
        local repoKey = entry.repository
        local repo = if repoKey then self.repositories[repoKey] else nil
        if repo and repoKey then
            activeRepositories[repoKey] = true
            if not repo.loading and (force or self.api.now() - repo.updated >= 10000) then refreshRepository(self, repoKey, repo) end
            for _, checkout in repo.checkouts do
                checkout.error = if repo.error then "Stale · " .. repo.error else nil
                checkouts[model.location(host, checkout.root)] = checkout
                local current = entry.directory.checkout
                if current and current.root == checkout.root then entry.directory.checkout = checkout end
            end
            entry.directory.loading = repo.loading and #repo.checkouts == 0
            entry.directory.error = repo.error
            local current = entry.directory.checkout
            if current then
                current.remote = repo.remote
                current.error = if repo.error then "Stale · " .. repo.error else nil
            end
        end
        directories[key] = entry.directory
    end
    for key in self.directories do if not used[key] then self.directories[key] = nil end end
    for key in self.repositories do
        local referenced = activeRepositories[key]
        if not referenced then
            for _, entry in self.directories do if entry.repository == key then referenced = true; break end end
        end
        if not referenced then self.repositories[key] = nil end
    end
    return directories, checkouts
end

local function invalidate(self: Cache)
    for _, entry in self.directories do entry.updated = -math.huge end
    for _, repo in self.repositories do repo.updated = -math.huge end
end

return { new = function(api: typeof(tern)): Cache
    return { api = api, directories = {}, repositories = {}, refresh = refresh, invalidate = invalidate }
end }
