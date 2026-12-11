--!strict
export type Query = { kinds: { [string]: boolean }, restricted: boolean, matcher: string }

local kinds: { [string]: string } = {
	idea = "IDEA", ideas = "IDEA",
	initiative = "INIT", initiatives = "INIT", init = "INIT",
	task = "TASK", tasks = "TASK",
	research = "RESEARCH",
	adr = "ADR", adrs = "ADR",
}

local function parse(text: string): Query
	local query: Query = { kinds = {}, restricted = false, matcher = text }
	while true do
		local _, last, prefix = string.find(query.matcher, "^%s*([%a,]+):%s*")
		if not last or not prefix then break end
		local selected: { string } = {}
		local valid = true
		for name in string.gmatch(string.lower(prefix), "[^,]+") do
			local kind = kinds[name]
			if kind then table.insert(selected, kind) else valid = false; break end
		end
		if not valid or #selected == 0 then break end
		for _, kind in selected do query.kinds[kind] = true end
		query.restricted = true
		query.matcher = string.sub(query.matcher, last + 1)
	end
	query.matcher = string.match(query.matcher, "^%s*(.-)%s*$") or ""
	return query
end

local function matches(kind: string, text: string, query: Query): boolean
	if query.restricted and not query.kinds[kind] then return false end
	local haystack = string.lower(text)
	for term in string.gmatch(string.lower(query.matcher), "%S+") do
		local at = 1
		for _, codepoint in utf8.codes(term) do
			local _, last = string.find(haystack, utf8.char(codepoint), at, true)
			if not last then return false end
			at = last + 1
		end
	end
	return true
end

return { parse = parse, matches = matches }
