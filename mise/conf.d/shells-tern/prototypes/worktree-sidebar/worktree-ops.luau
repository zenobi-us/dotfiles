--!strict
local model = require("./model")
type Worktree = model.Worktree
type Checkout = model.Checkout
export type Snapshot = { items: { Checkout }, source: Checkout, main: Checkout }
type ListDone = (Snapshot?, string?, WindowCx?) -> ()
type Done = (Checkout?, string?, WindowCx?) -> ()
export type Branch = { name: string, remote: string? }
-- Runs Git and Worktrunk on a remote host through that host's Git agent block (git-agents.luau).
export type Remote = {
    available: (host: number) -> boolean,
    run: (host: number, argv: { string }, cwd: string, timeout: number, done: (ProcessResult, WindowCx?) -> ()) -> (),
}
export type Operations = {
    api: typeof(tern), busy: { [string]: boolean }, remote: Remote?,
    -- True when Git can run for this worktree: on this machine, or through its host's Git agent.
    available: (self: Operations, source: Worktree) -> boolean,
    branches: (self: Operations, source: Worktree, done: (({ Branch })?, string?, WindowCx?) -> ()) -> (),
    list: (self: Operations, source: Worktree, done: ListDone) -> (),
    open: (self: Operations, source: Worktree, path: string, done: Done) -> (),
    create: (self: Operations, source: Worktree, branch: string, done: Done, base: string?) -> (),
    checkout: (self: Operations, source: Worktree, branch: string, done: Done, localName: string?) -> (),
    remove: (self: Operations, source: Worktree, done: Done, guard: (WindowCx?) -> string?) -> (),
}

local function trim(value: string): string
    return (string.gsub(value, "%s+$", ""))
end

local function available(self: Operations, source: Worktree): boolean
    if source.localHost then return true end
    local remote = self.remote
    return remote ~= nil and remote.available(source.host)
end

local function run(self: Operations, source: Worktree, argv: { string }, cwd: string, mutation: boolean, done: (ProcessResult, WindowCx?) -> ())
    local timeout = if mutation then 120000 else 4000
    local remote = self.remote
    local ok, err = pcall(function()
        if source.localHost then
            self.api.process.run(argv, { cwd = cwd, timeout_ms = timeout,
                env = { LC_ALL = "C", GIT_OPTIONAL_LOCKS = "0" } }, done)
        elseif remote then
            remote.run(source.host, argv, cwd, timeout, done)
        else
            error("Git operations are unavailable on this host")
        end
    end)
    if not ok then done({ status = -1, stdout = "", stderr = tostring(err), timed_out = false }, nil) end
end

local function failure(result: ProcessResult): string
    local message = trim(result.stderr)
    return if message ~= "" then message else (if result.timed_out then "Worktrunk timed out" else "Worktrunk exited " .. result.status)
end

local function list(self: Operations, source: Worktree, done: ListDone)
    if not source.common or not available(self, source) then done(nil, "Git operations are unavailable on this host or directory", nil); return end
    run(self, source, { "git", "rev-parse", "--path-format=absolute", "--git-common-dir" }, source.path, false, function(identity, cx)
        if identity.status ~= 0 then done(nil, failure(identity), cx); return end
        if model.location(source.host, trim(identity.stdout)) ~= source.common then
            done(nil, "The repository at this path changed. Refresh the sidebar.", cx); return
        end
        run(self, source, { "wt", "--config-set", "list.json-schema=2", "--config-set", "list.full=false", "list", "--format=json" }, source.path, false, function(result, fresh)
            if result.status ~= 0 then done(nil, failure(result), fresh); return end
            local ok, response = pcall(self.api.json.decode, result.stdout)
            if not ok or type(response) ~= "table" or response.schema ~= 2 or type(response.items) ~= "table" then
                done(nil, "Invalid Worktrunk response", fresh); return
            end
            local items: { Checkout } = {}
            local current: Checkout? = nil
            local main: Checkout? = nil
            for _, item in response.items do
                local checkout = model.checkout(item, source.common :: string, nil)
                if checkout then
                    table.insert(items, checkout)
                    if checkout.root == source.path then current = checkout end
                    if checkout.main == true then main = checkout end
                end
            end
            if not current or not main then done(nil, "Worktree or main checkout is no longer available", fresh); return end
            done({ items = items, source = current, main = main }, nil, fresh)
        end)
    end)
end

local function begin(self: Operations, source: Worktree, done: Done): ((Checkout?, string?, WindowCx?) -> ())?
    local key = source.common or source.key
    if self.busy[key] then done(nil, "Another action is running for this repository", nil); return nil end
    self.busy[key] = true
    return function(checkout, err, cx)
        self.busy[key] = nil
        done(checkout, err, cx)
    end
end

local function open(self: Operations, source: Worktree, path: string, done: Done)
    local finish = begin(self, source, done)
    if not finish then return end
    self:list(source, function(snapshot, err, cx)
        if not snapshot then finish(nil, err, cx); return end
        local target: Checkout? = nil
        for _, item in snapshot.items do if item.root == path then target = item; break end end
        if not target then finish(nil, "The selected worktree is no longer available", cx); return end
        local selected = target
        run(self, source, { "wt", "switch", "--no-cd", "--format=json", selected.root }, snapshot.source.root, true, function(result, fresh)
            if result.status ~= 0 then finish(nil, failure(result), fresh); return end
            finish(selected, nil, fresh)
        end)
    end)
end

local function create(self: Operations, source: Worktree, branch: string, done: Done, base: string?)
    branch = trim(branch)
    if branch == "" then done(nil, "Enter a branch name", nil); return end
    if string.sub(branch, 1, 1) == "-" then done(nil, "Branch names cannot start with '-'", nil); return end
    local finish = begin(self, source, done)
    if not finish then return end
    self:list(source, function(snapshot, err, cx)
        if not snapshot then finish(nil, err, cx); return end
        run(self, source, { "git", "check-ref-format", "--branch", branch }, snapshot.source.root, false, function(validated, fresh)
            if validated.status ~= 0 then finish(nil, failure(validated), fresh); return end
            if trim(validated.stdout) ~= branch then finish(nil, "Enter a literal branch name", fresh); return end
            run(self, source, { "wt", "switch", "--create", "--base=" .. (base or "@"), "--no-cd", "--format=json", branch }, snapshot.source.root, true, function(result, latest)
                if result.status ~= 0 then finish(nil, failure(result) .. "\nA checkout may already exist; use Open worktree to inspect it.", latest); return end
                self:list(source, function(updated, listError, current)
                    if not updated then finish(nil, listError, current); return end
                    for _, item in updated.items do
                        if item.branch == branch then finish(item, nil, current); return end
                    end
                    finish(nil, "Worktrunk completed but the new checkout was not listed", current)
                end)
            end)
        end)
    end)
end

local function checkout(self: Operations, source: Worktree, branch: string, done: Done, localName: string?)
    local finish = begin(self, source, done)
    if not finish then return end
    self:list(source, function(snapshot, err, cx)
        if not snapshot then finish(nil, err, cx); return end
        for _, item in snapshot.items do
            if item.branch == (localName or branch) then finish(item, nil, cx); return end
        end
        run(self, source, { "wt", "switch", "--no-cd", "--format=json", branch }, snapshot.source.root, true, function(result, fresh)
            if result.status ~= 0 then finish(nil, failure(result), fresh); return end
            self:list(source, function(updated, listError, current)
                if not updated then finish(nil, listError, current); return end
                for _, item in updated.items do
                    if item.branch == (localName or branch) then finish(item, nil, current); return end
                end
                finish(nil, "Worktrunk completed but the checkout was not listed. Use Open worktree to inspect it.", current)
            end)
        end)
    end)
end

local function remove(self: Operations, source: Worktree, done: Done, guard: (WindowCx?) -> string?)
    local finish = begin(self, source, done)
    if not finish then return end
    self:list(source, function(snapshot, err, cx)
        if not snapshot then finish(nil, err, cx); return end
        local target = snapshot.source
        if target.main ~= false then finish(nil, "The main worktree cannot be removed", cx); return end
        if target.locked then finish(nil, "Unlock this worktree before removing it", cx); return end
        if target.status ~= "Clean" then finish(nil, "Save, commit, or move worktree changes before removing it", cx); return end
        run(self, source, { "git", "status", "--porcelain=v1", "-z", "--untracked-files=all" }, target.root, false, function(status, fresh)
            if status.status ~= 0 then finish(nil, failure(status), fresh); return end
            if status.stdout ~= "" then finish(nil, "The worktree has uncommitted or untracked changes", fresh); return end
            local blocked = guard(fresh)
            if blocked then finish(nil, blocked, fresh); return end
            run(self, source, { "wt", "remove", "--foreground", "--no-delete-branch", "--format=json", "--", target.root }, snapshot.main.root, true, function(result, latest)
                if result.status ~= 0 then finish(nil, failure(result), latest); return end
                finish(target, nil, latest)
            end)
        end)
    end)
end

-- Lists local and remote-tracking branches. The launcher uses `cx.git:branches` for local checkouts,
-- because the git block engine reads only this machine; remote checkouts use this instead.
local function branches(self: Operations, source: Worktree, done: (({ Branch })?, string?, WindowCx?) -> ())
    if not available(self, source) then done(nil, "Git operations are unavailable on this host", nil); return end
    run(self, source, { "git", "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes" }, source.path, false, function(result, cx)
        if result.status ~= 0 then done(nil, failure(result), cx); return end
        local items: { Branch } = {}
        for line in string.gmatch(result.stdout, "[^\r\n]+") do
            local name = string.match(line, "^refs/heads/(.+)$")
            if name then
                table.insert(items, { name = name })
            else
                local remote, branch = string.match(line, "^refs/remotes/([^/]+)/(.+)$")
                if remote and branch and branch ~= "HEAD" then table.insert(items, { name = remote .. "/" .. branch, remote = remote }) end
            end
        end
        done(items, nil, cx)
    end)
end

return { new = function(api: typeof(tern), remote: Remote?): Operations
    return { api = api, busy = {}, remote = remote, available = available, branches = branches,
        list = list, open = open, create = create, checkout = checkout, remove = remove }
end }
