--!strict
export type Record = { tab: number, pane: number?, blocked: boolean? }
export type Entry = { tab: number, pane: number?, blocked: boolean, published: boolean }
export type Registry = {
    entries: { [number]: Entry },
    reserve: (self: Registry, tab: number) -> boolean,
    allocated: (self: Registry, tab: number, pane: number?) -> (),
    observe: (self: Registry, tab: number, present: boolean, actualTab: number?) -> string,
    closed: (self: Registry, pane: number) -> boolean,
    forget: (self: Registry, tab: number) -> (),
    clear: (self: Registry) -> (),
    snapshot: (self: Registry) -> { Record },
}

local function reserve(self: Registry, tab: number): boolean
    if self.entries[tab] then return false end
    self.entries[tab] = { tab = tab, blocked = false, published = false }
    return true
end

local function allocated(self: Registry, tab: number, pane: number?)
    local entry = self.entries[tab]
    assert(entry, "Replica allocation requires a reserved tab")
    entry.pane = pane
    entry.blocked = pane == nil
end

local function observe(self: Registry, tab: number, present: boolean, actualTab: number?): string
    local entry = self.entries[tab]
    if not entry then return "missing" end
    if entry.blocked then return "blocked" end
    if not present then
        if entry.published then
            self.entries[tab] = nil
            return "missing"
        end
        return "pending"
    end
    if actualTab == nil then return "pending" end
    if actualTab ~= tab then
        entry.blocked = true
        return "misplaced"
    end
    entry.published = true
    return "live"
end

local function closed(self: Registry, pane: number): boolean
    for tab, entry in self.entries do
        if entry.pane == pane and not entry.blocked then
            self.entries[tab] = nil
            return true
        end
    end
    return false
end

local function forget(self: Registry, tab: number)
    self.entries[tab] = nil
end

local function clear(self: Registry)
    table.clear(self.entries)
end

local function snapshot(self: Registry): { Record }
    local records: { Record } = {}
    for _, entry in self.entries do
        table.insert(records, { tab = entry.tab, pane = entry.pane, blocked = entry.blocked })
    end
    return records
end

local function new(records: { Record }?): Registry
    local entries: { [number]: Entry } = {}
    if records then
        for _, record in records do
            entries[record.tab] = {
                tab = record.tab, pane = record.pane,
                blocked = record.blocked == true or record.pane == nil, published = false,
            }
        end
    end
    return {
        entries = entries, reserve = reserve, allocated = allocated, observe = observe,
        closed = closed, forget = forget, clear = clear, snapshot = snapshot,
    }
end

return { new = new }
