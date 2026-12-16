--!strict
local sidebar = require("./model")
export type Branch = { name: string, remote: string? }
export type Choice = { kind: string, name: string, path: string?, localName: string?, detail: string, rank: number? }
export type Checkout = sidebar.Checkout

local function matches(value: string, query: string): boolean
    local at = 1
    value = string.lower(value)
    for i = 1, #query do
        local found = string.find(value, string.sub(query, i, i), at, true)
        if not found then return false end
        at = found + 1
    end
    return true
end

local function rank(value: string, query: string): number?
    value = string.lower(value)
    if value == query then return 0 end
    if string.sub(value, 1, #query) == query then return 1 end
    return if matches(value, query) then 2 else nil
end

local function choices(checkouts: { Checkout }, branches: { Branch }, query: string, existingOnly: boolean): { Choice }
    local result: { Choice } = {}
    local checked: { [string]: boolean } = {}
    local names: { [string]: boolean } = {}
    local search = string.lower(query)
    for _, checkout in checkouts do
        if checkout.branch then checked[checkout.branch] = true; names[checkout.branch] = true end
        local score = rank(checkout.branch or "Detached HEAD", search)
        if not score and string.find(string.lower(checkout.root), search, 1, true) then score = 3 end
        if score then
            table.insert(result, { kind = "open", name = checkout.branch or "Detached HEAD", path = checkout.root, detail = checkout.root, rank = score })
        end
    end
    for _, remote in { false, true } do
        for _, branch in branches do
            names[branch.name] = true
            local localName = if branch.remote then string.sub(branch.name, #branch.remote + 2) else branch.name
            names[localName] = true
            local score = rank(localName, search) or rank(branch.name, search)
            if not existingOnly and (branch.remote ~= nil) == remote and not checked[localName] and score then
                table.insert(result, { kind = "checkout", name = branch.name, localName = localName, rank = score, detail = if remote then "Remote branch · create checkout" else "Local branch · create checkout" })
            end
        end
    end
    table.sort(result, function(a, b)
        if a.rank ~= b.rank then return (a.rank or 0) < (b.rank or 0) end
        if a.kind ~= b.kind then return a.kind == "open" end
        return a.name < b.name
    end)
    local name = string.gsub(string.lower(query), "%s+", "-")
    name = string.gsub(name, "[^%w_/%-%.]", "")
    name = string.gsub(name, "^%-+", "")
    name = string.gsub(name, "%-+$", "")
    if not existingOnly and name ~= "" and not names[query] and not names[name] then
        local suggestions: { string } = { name }
        if not string.find(name, "/", 1, true) then
            table.insert(suggestions, "feat/" .. name)
            table.insert(suggestions, "fix/" .. name)
        end
        for _, suggestion in suggestions do
            if not names[suggestion] then table.insert(result, { kind = "create", name = suggestion, detail = "New branch · confirm creation" }) end
        end
    end
    return result
end

local function encode(value: string): string
    return (string.gsub(value, ".", function(c) return string.format("%02x", string.byte(c)) end))
end
local function decode(value: string): string
    return (string.gsub(value, "%x%x", function(pair) return string.char(tonumber(pair, 16) :: number) end))
end
return { choices = choices, encode = encode, decode = decode }
