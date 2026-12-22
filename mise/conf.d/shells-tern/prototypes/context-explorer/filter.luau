--!strict
export type Prefix = { from: number, to: number }
export type Clause = { field: string, value: string }
export type Query = { kinds: { [string]: boolean }, restricted: boolean, parent: boolean, matcher: string, clauses: { Clause }, prefixes: { Prefix } }

type Relation = { id: string, key: string?, issue: string? }
type Relationship = { kind: string, name: string, ref: string? }
export type Record = { kind: string, id: string, title: string, status: string, store: string, path: string, parent: string?, sequence: number?, blockedBy: { Relation }, blocks: { Relation }, relationships: { Relationship } }

local kinds: { [string]: string } = {
	idea = "IDEA", ideas = "IDEA",
	initiative = "INIT", initiatives = "INIT", init = "INIT",
	task = "TASK", tasks = "TASK",
	research = "RESEARCH",
	adr = "ADR", adrs = "ADR",
}
local fields: { [string]: boolean } = {
	parent = true, status = true, ["blocked-by"] = true, blocks = true,
	has = true, id = true, title = true, related = true, sequence = true,
}
local multiword: { [string]: boolean } = { parent = true, id = true, title = true, related = true }

local function parse(text: string): Query
	local query: Query = { kinds = {}, restricted = false, parent = false, matcher = "", clauses = {}, prefixes = {} }
	local words: { string } = {}
	local values: { string } = {}
	local field: string? = nil
	local function finish()
		if field then
			table.insert(query.clauses, { field = field, value = string.lower(table.concat(values, " ")) })
			table.clear(values)
			field = nil
		end
	end
	local at = 1
	while at <= #text do
		local char = string.sub(text, at, at)
		if string.match(char, "%s") then at += 1; continue end
		local first, last, name = string.find(text, "([%a][%a,-]*):", at)
		local prefix = if first == at and name then string.lower(name) else ""
		local selected: { string }? = nil
		if prefix ~= "" and not fields[prefix] then
			selected = {}
			for part in string.gmatch(prefix, "[^,]+") do
				local kind = kinds[part]
				if not kind then selected = nil; break end
				table.insert(selected, kind)
			end
		end
		if last and (fields[prefix] or (selected and #selected > 0 and not string.find(prefix, ",,", 1, true) and string.sub(prefix, -1) ~= ",")) then
			table.insert(query.prefixes, { from = at - 1, to = last })
			if fields[prefix] then
				finish()
				field = prefix
				if field == "parent" then query.parent = true end
			elseif selected then
				for _, kind in selected do query.kinds[kind] = true end
				query.restricted = true
			end
			at = last + 1
			continue
		end
		local pieces: { string } = {}
		local quote: string? = nil
		local wordStart = at
		while at <= #text do
			char = string.sub(text, at, at)
			if not quote and string.match(char, "%s") then break end
			if char == quote then
				quote = nil
			elseif not quote and at == wordStart and (char == '"' or char == "'") then
				quote = char
			elseif quote and char == "\\" and at < #text then
				local nextChar = string.sub(text, at + 1, at + 1)
				if nextChar == quote or nextChar == "\\" then
					table.insert(pieces, nextChar)
					at += 1
				else
					table.insert(pieces, char)
				end
			else
				table.insert(pieces, char)
			end
			at += 1
		end
		local word = table.concat(pieces)
		if field then
			table.insert(values, word)
			if not multiword[field] then finish() end
		else
			table.insert(words, word)
		end
	end
	finish()
	query.matcher = string.lower(table.concat(words, " "))
	return query
end

local function fuzzy(text: string, matcher: string): boolean
	if matcher == "" then return true end
	local haystack = string.lower(text)
	for term in string.gmatch(matcher, "%S+") do
		local at = 1
		for _, codepoint in utf8.codes(term) do
			local _, last = string.find(haystack, utf8.char(codepoint), at, true)
			if not last then return false end
			at = last + 1
		end
	end
	return true
end

local function includes(relations: { Relation }, value: string): boolean
	for _, relation in relations do
		if value == "" or string.lower(relation.id) == value then return true end
	end
	return false
end

local function has(record: Record, field: string): boolean
	if field == "parent" then return record.parent ~= nil and record.parent ~= ""
	elseif field == "blockers" then return #record.blockedBy > 0
	elseif field == "blocks" then return #record.blocks > 0
	elseif field == "relationships" then return #record.relationships > 0
	elseif field == "status" then return record.status ~= ""
	elseif field == "sequence" then return record.sequence ~= nil
	end
	return false
end

local terminal: { [string]: boolean } = {
	completed = true, done = true, closed = true, archived = true,
	cancelled = true, canceled = true, rejected = true, superseded = true,
}

local function matches(record: Record, query: Query, parent: string?): boolean
	if query.restricted and not query.kinds[record.kind] then return false end
	for _, clause in query.clauses do
		local field, value = clause.field, clause.value
		if field == "parent" then
			local text = parent or record.parent
			if not text or text == "" or not fuzzy(text, value) then return false end
		elseif field == "status" then
			local status = string.lower(record.status)
			if value == "open" then
				if terminal[status] then return false end
			elseif status == "" or (value ~= "" and status ~= value) then return false end
		elseif field == "blocked-by" then
			if not includes(record.blockedBy, value) then return false end
		elseif field == "blocks" then
			if not includes(record.blocks, value) then return false end
		elseif field == "has" then
			if not has(record, value) then return false end
		elseif field == "id" then
			if not fuzzy(record.id, value) then return false end
		elseif field == "title" then
			if not fuzzy(record.title, value) then return false end
		elseif field == "sequence" then
			if not record.sequence or (value ~= "" and (not string.match(value, "^[1-9]%d*$") or tonumber(value) ~= record.sequence)) then return false end
		elseif field == "related" then
			local found = false
			for _, relationship in record.relationships do
				if fuzzy(relationship.name, value) or (relationship.ref and fuzzy(relationship.ref, value)) then found = true; break end
			end
			if not found then return false end
		end
	end
	if query.matcher == "" then return true end
	return fuzzy(record.id .. " " .. record.title .. " " .. record.status .. " " .. record.store .. " " .. record.path, query.matcher)
end

return { parse = parse, matches = matches }
