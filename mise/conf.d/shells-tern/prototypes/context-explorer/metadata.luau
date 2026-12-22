--!strict
local data = require("./data")
local ui = tern.ui

type Item = { property: data.Property, group: string, target: string?, issue: string?, expandable: boolean }
export type State = { query: string, cursor: number, searching: boolean, selected: number, expanded: { [string]: boolean }, source: boolean, items: { Item }, revealed: string? }
local groups = {
	{ name = "Identity", fields = { "id", "title", "type", "schema", "schemaVersion" } },
	{ name = "Workflow", fields = { "work_status", "triage", "status", "sequence" } },
	{ name = "Connections", fields = { "parent", "blocked_by", "relationships" } },
	{ name = "Content", fields = { "original", "expansion", "concepts", "suggestions" } },
}

local function node(kind: string, key: string, props: { [string]: any }, children: { Node }?): Node
	props.key = key
	return ui.node(kind, props, children)
end

local function new(): State
	return { query = "", cursor = 0, searching = false, selected = 1, expanded = {}, source = false, items = {} }
end

local function matches(property: data.Property, query: string): boolean
	if query == "" or string.find(string.lower(property.name .. " " .. property.text), query, 1, true) then return true end
	for _, child in property.children do if matches(child, query) then return true end end
	return false
end

local function reference(property: data.Property, field: string, records: { data.Record }, root: string?): (string?, string?)
	if property.kind ~= "string" or (field ~= "parent" and field ~= "blocked_by" and property.name ~= "ref") then return nil, nil end
	local found: string? = nil
	for _, record in records do
		local match = if property.name == "ref" then record.path == property.copy or (root ~= nil and record.path == root .. "/" .. string.gsub(property.copy, "^%./", ""))
			else record.id == property.copy and record.kind == (if field == "parent" then "INIT" else "TASK")
		if match then
			if found then return nil, "Ambiguous reference" end
			found = record.key
		end
	end
	return found, if found then nil else "Unresolved reference"
end

local function view(state: State, record: data.Record, records: { data.Record }, root: string?): Node
	local cursor = 0
	for _, codepoint in utf8.codes(string.sub(state.query, 1, state.cursor)) do cursor += if codepoint > 0xFFFF then 2 else 1 end
	local children: { Node } = {
		node("input", "search", { text = state.query, cursor = cursor, placeholder = "Search properties…", aria = "Search property names and values", role = "context.meta-search" }),
		ui.text({ ui.span("/ search · Tab browse · ↑↓ select · Enter expand/open · C copy · S source · Y copy YAML", "muted") }),
	}
	state.items = {}
	local metadata = record.metadata
	if not metadata then
		table.insert(children, ui.text("Loading properties…"))
		return node("col", "metadata", { gap = "sm", role = "context.meta" }, children)
	end
	local query = string.lower(state.query)
	local used: { [string]: boolean } = {}
	local currentGroup = ""
	local function render(property: data.Property, depth: number, field: string, parentMatch: boolean): { Node }
		if not parentMatch and not matches(property, query) then return {} end
		local ownMatch = query ~= "" and string.find(string.lower(property.name .. " " .. property.text), query, 1, true) ~= nil
		local expandable = #property.children > 0 or (property.kind == "string" and (#property.text > 180 or string.find(property.text, "\n", 1, true) ~= nil))
		local open = query ~= "" or state.expanded[property.key] == true
		local target, issue = reference(property, field, records, root)
		table.insert(state.items, { property = property, group = currentGroup, target = target, issue = issue, expandable = expandable })
		local index = #state.items
		local text = property.text
		if expandable and #property.children == 0 and not open then
			local finish = utf8.offset(text, 121)
			text = string.gsub(if finish then string.sub(text, 1, finish - 1) else text, "\n", " ") .. "…"
		end
		local value = if field == "work_status" or field == "triage" or field == "status" then
			node("badge", "value", { text = text, tone = "neutral" })
			else node("text", "value", { text = text, wrap = "char", w = 1, min = { w = 0 }, role = "context.meta-value" })
		local tools: { Node } = {
			node("text", "name", { text = string.rep("│ ", depth) .. (if expandable then (if open then "▾ " else "▸ ") else "") .. property.name, wrap = "char", grow = 1, min = { w = 0 }, role = "context.meta-name" }),
			node("text", "type", { spans = { ui.span(property.kind, "muted") }, role = "context.meta-type" }),
			node("button", "copy", { text = "", icon = "copy", size = "sm", variant = "quiet", title = "Copy " .. property.name, aria = "Copy " .. property.name, actions = { click = "meta-copy=" .. property.key } }),
		}
		if target then table.insert(tools, node("button", "open", { text = "Open", size = "sm", variant = "quiet", actions = { click = "open-related=" .. target } })) end
		if expandable then table.insert(tools, node("button", "expand", { text = if open then "Collapse" else "Expand", size = "sm", variant = "quiet", actions = { click = "meta-toggle=" .. property.key } })) end
		local rowChildren: { Node } = { node("row", "heading", { gap = "sm", wrap = true, align = "center", w = 1 }, tools), value }
		if issue then table.insert(rowChildren, ui.text({ ui.span(issue, "warning") })) end
		local result: { Node } = {
			node("col", "property-" .. property.key, { gap = "xs", w = 1, min = { w = 0 }, role = "context.meta-property", attrs = { ["data-depth"] = tostring(depth), ["data-selected"] = tostring(not state.searching and index == state.selected) }, actions = { click = "meta-select=" .. tostring(index) } }, rowChildren),
		}
		if open then
			for _, child in property.children do
				for _, item in render(child, depth + 1, field, parentMatch or ownMatch) do table.insert(result, item) end
			end
		end
		return result
	end
	local function section(name: string, properties: { data.Property })
		currentGroup = name
		local content: { Node } = {}
		for _, property in properties do
			for _, item in render(property, 0, property.name, false) do table.insert(content, item) end
		end
		if #content > 0 then
			table.insert(children, node("col", name, { gap = "xs", role = "context.meta-section" }, {
				ui.text({ ui.span(name, "strong") }), node("col", "properties", { gap = "xs" }, content),
			}))
		end
	end
	for _, group in groups do
		local properties: { data.Property } = {}
		for _, field in group.fields do
			used[field] = true
			for _, property in metadata.properties do if property.name == field then table.insert(properties, property); break end end
		end
		section(group.name, properties)
	end
	local other: { data.Property } = {}
	for _, property in metadata.properties do if not used[property.name] then table.insert(other, property) end end
	section("Other properties", other)
	state.selected = math.clamp(state.selected, 1, math.max(1, #state.items))
	if #state.items == 0 then table.insert(children, ui.text(if query == "" then "No frontmatter properties." else "No matching properties.")) end
	table.insert(children, node("col", "location", { gap = "xs", role = "context.meta-section" }, {
		ui.text({ ui.span("Location", "strong") }),
		ui.text({ ui.span("Path  ", "muted"), ui.path(record.path, root) }),
		ui.text({ ui.span("Store  ", "muted"), ui.span(record.store) }),
	}))
	table.insert(children, node("row", "source-tools", { gap = "sm", wrap = true }, {
		node("button", "show", { text = if state.source then "Hide source" else "Show source", size = "sm", variant = "quiet", on = state.source, actions = { click = "meta-source" } }),
		node("button", "copy", { text = "Copy frontmatter", icon = "copy", size = "sm", variant = "quiet", disabled = metadata.source == "", actions = { click = "meta-copy-source" } }),
	}))
	if state.source then table.insert(children, if metadata.source == "" then ui.text("This record has no frontmatter.") else ui.code(metadata.source, "yaml")) end
	return node("col", "metadata", { gap = "md", role = "context.meta" }, children)
end

local function action(state: State, act: string, value: string?, record: data.Record, cx: BlockCx): boolean
	if act == "meta-source" then state.source = not state.source
	elseif act == "meta-copy-source" then if record.metadata then cx:copy(record.metadata.source) end
	elseif act == "meta-select" then state.selected = tonumber(value) or 1; state.searching = false
	elseif act == "meta-toggle" and value then state.expanded[value] = not state.expanded[value]
	elseif act == "meta-copy" then
		for _, item in state.items do if item.property.key == value then cx:copy(item.property.copy); break end end
	else return false end
	return true
end

local function key(state: State, key: Key, record: data.Record, cx: BlockCx): boolean
	if key.name == "tab" then state.searching = not state.searching; return true end
	if key.name == "/" and not state.searching then state.searching = true; return true end
	if state.searching then
		if key.name == "escape" or key.name == "enter" then state.searching = false; return true end
		return false
	end
	if key.name == "up" or key.name == "down" then
		state.selected = math.clamp(state.selected + (if key.name == "up" then -1 else 1), 1, math.max(1, #state.items))
	elseif key.name == "s" then state.source = not state.source
	elseif key.name == "y" then if record.metadata then cx:copy(record.metadata.source) end
	elseif key.name == "c" then
		local item = state.items[state.selected]
		if item then cx:copy(item.property.copy) end
	elseif key.name == "enter" or key.name == "space" then
		local item = state.items[state.selected]
		if item and item.expandable then state.expanded[item.property.key] = not state.expanded[item.property.key]
		elseif item and item.target then return false end
	else return false end
	return true
end

return { new = new, view = view, action = action, key = key }
