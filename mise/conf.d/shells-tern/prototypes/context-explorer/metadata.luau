--!strict
local data = require("./data")
local ui = tern.ui

type Item = { property: data.Property, group: string, target: string?, issue: string?, expandable: boolean, copyOnActivate: boolean }
export type State = { query: string, cursor: number, searching: boolean, selected: number, expanded: { [string]: boolean }, source: boolean, raw: boolean, items: { Item }, revealed: string? }
local groups = {
	{ name = "Identity", fields = { "id", "title", "type" } },
	{ name = "Workflow", fields = { "work_status", "triage", "status", "sequence" } },
	{ name = "Connections", fields = { "parent", "blocked_by", "relationships" } },
	{ name = "Content", fields = { "original", "expansion", "concepts", "suggestions" } },
}
local labels: { [string]: string } = {
	id = "ID", title = "Title", type = "Type", schema = "Schema", schemaVersion = "Schema version",
	work_status = "Status", triage = "Triage", status = "Status", sequence = "Sequence",
	parent = "Parent", blocked_by = "Blocked by", relationships = "Relationships",
	original = "Original", expansion = "Expansion", concepts = "Concepts", suggestions = "Suggestions",
	path = "Path", store = "Store", ["source-details"] = "Full path",
}

local function node(kind: string, key: string, props: { [string]: any }, children: { Node }?): Node
	props.key = key
	return ui.node(kind, props, children)
end

local function new(): State
	return { query = "", cursor = 0, searching = false, selected = 1, expanded = {}, source = false, raw = false, items = {} }
end

local function matches(property: data.Property, query: string): boolean
	if query == "" or string.find(string.lower(property.name .. " " .. (labels[property.name] or "") .. " " .. property.text), query, 1, true) then return true end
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
		node("button", "raw", { text = "Raw keys & types", size = "sm", variant = "quiet", on = state.raw, aria = "Show raw keys and types", actions = { click = "meta-raw" } }),
	}
	state.items = {}
	local metadata = record.metadata
	if not metadata then
		table.insert(children, ui.text("Loading properties…"))
		return node("col", "metadata", { gap = "sm", role = "context.meta" }, children)
	end
	local query = string.lower(state.query)
	local used: { [string]: boolean } = { schema = true, schemaVersion = true }
	local currentGroup = ""
	local function render(property: data.Property, depth: number, field: string, parentMatch: boolean): { Node }
		if not parentMatch and not matches(property, query) then return {} end
		local ownMatch = query ~= "" and string.find(string.lower(property.name .. " " .. property.text), query, 1, true) ~= nil
		local expandable = #property.children > 0
		local open = query ~= "" or state.expanded[property.key] == true
		local target, issue = reference(property, field, records, root)
		local copyOnActivate = not expandable and (property.name == "id" or property.name == "parent" or property.name == "path" or property.name == "source-details")
		table.insert(state.items, { property = property, group = currentGroup, target = target, issue = issue, expandable = expandable, copyOnActivate = copyOnActivate })
		local index = #state.items
		local label = if state.raw then property.name else labels[property.name] or property.name
		local nameProps: { [string]: any } = { text = label, wrap = "char", role = "context.meta-name", title = property.name }
		local heading: Node
		if expandable then
			heading = node("button", "name", { text = label, icon = if open then "caret-down" else "caret-right", size = "sm", variant = "quiet", role = "context.meta-name", aria = (if open then "Collapse " else "Expand ") .. label, actions = { click = "meta-toggle=" .. property.key } })
		else
			heading = node("text", "name", nameProps)
		end
		local value: Node
		if copyOnActivate then
			value = node("el", "value", { tag = "button", text = property.text, role = "context.meta-value", title = "Click to copy " .. label, aria = "Copy " .. label .. ": " .. property.text, attrs = { ["data-copy"] = property.name }, actions = { click = "meta-copy=" .. property.key } })
		else
			value = node("text", "value", { text = property.text, wrap = "char", min = { w = 0 }, role = "context.meta-value" })
		end
		local valueChildren: { Node } = { value }
		if state.raw then table.insert(valueChildren, node("text", "type", { text = property.name .. " · " .. property.kind, role = "context.meta-type" })) end
		if target and not copyOnActivate then table.insert(valueChildren, node("button", "open", { text = "Open", size = "sm", variant = "quiet", actions = { click = "open-related=" .. target } })) end
		if issue then table.insert(valueChildren, ui.text(ui.span(issue, "warning"))) end
		local result: { Node } = {
			node("row", "property-" .. property.key, { gap = "sm", w = 1, min = { w = 0 }, role = "context.meta-property", attrs = { ["data-depth"] = tostring(depth), ["data-selected"] = tostring(not state.searching and index == state.selected) }, actions = { click = "meta-select=" .. tostring(index), menu = { { id = "meta-copy=" .. property.key, label = "Copy value", icon = "copy" } } } }, {
				heading, node("col", "content", { gap = "xs", grow = 1, min = { w = 0 }, role = "context.meta-content" }, valueChildren),
			}),
		}
		if open then
			for _, child in property.children do
				for _, item in render(child, depth + 1, field, parentMatch or ownMatch) do table.insert(result, item) end
			end
		end
		return result
	end
	local function section(name: string, properties: { data.Property }, disclosure: string?, open: boolean?)
		currentGroup = name
		local content: { Node } = {}
		for _, property in properties do
			if matches(property, query) and (not disclosure or open or query ~= "") then
				for _, item in render(property, 0, property.name, false) do table.insert(content, item) end
			end
		end
		local hasMatch = false
		for _, property in properties do if matches(property, query) then hasMatch = true; break end end
		if #content > 0 or (disclosure and hasMatch) then
			local heading = if disclosure then node("button", "heading", { text = name, icon = if open or query ~= "" then "caret-down" else "caret-right", size = "sm", variant = "quiet", role = "context.meta-section-heading", actions = { click = disclosure } })
				else node("text", "heading", { text = name, role = "context.meta-section-heading" })
			table.insert(children, node("col", name, { gap = "xs", role = "context.meta-section" }, {
				heading, node("col", "properties", { gap = "xs" }, content),
			}))
		end
	end
	for _, group in groups do
		local properties: { data.Property } = {}
		for _, field in group.fields do
			used[field] = true
			for _, property in metadata.properties do
				if property.name == field then
					if query ~= "" or (field ~= "title" and not ((field == "work_status" or field == "status") and property.copy == record.status)) then table.insert(properties, property) end
					break
				end
			end
		end
		section(group.name, properties)
	end
	local other: { data.Property } = {}
	local technical: { data.Property } = {}
	for _, property in metadata.properties do
		if property.name == "schema" or property.name == "schemaVersion" then table.insert(technical, property)
		elseif not used[property.name] then table.insert(other, property) end
	end
	section("Other properties", other)
	local function location(key: string, name: string, value: string): data.Property
		return { key = key, name = name, kind = "string", text = value, copy = value, children = {} }
	end
	local relativePath = record.path
	local prefix = if root then string.gsub(root, "/+$", "") .. "/" else nil
	if prefix and string.sub(record.path, 1, #prefix) == prefix then relativePath = string.sub(record.path, #prefix + 1) end
	section("Location", { location("$path", "path", relativePath), location("$store", "store", record.store) })
	section("Technical", technical, "meta-technical", state.expanded["$technical"])
	section("Source details", { location("$source-details", "source-details", record.path) }, "meta-source", state.source)
	if state.source then
		table.insert(children, node("button", "copy-source", { text = "Copy frontmatter", icon = "copy", size = "sm", variant = "quiet", disabled = metadata.source == "", actions = { click = "meta-copy-source" } }))
		table.insert(children, if metadata.source == "" then ui.text("This record has no frontmatter.") else ui.code(metadata.source, "yaml"))
	end
	state.selected = math.clamp(state.selected, 1, math.max(1, #state.items))
	if #state.items == 0 and query ~= "" then
		table.insert(children, ui.text("No matching properties."))
		table.insert(children, node("button", "clear", { text = "Clear filter", size = "sm", variant = "quiet", actions = { click = "meta-clear" } }))
	end
	table.insert(children, node("text", "help", { text = "/ search · ↑↓ select · Enter copy/expand · C copy · S source · Y YAML", role = "context.meta-help", wrap = "word" }))
	return node("col", "metadata", { gap = "md", role = "context.meta" }, children)
end

local function copyItem(state: State, index: number, cx: BlockCx)
	local item = state.items[index]
	if item then
		state.selected, state.searching = index, false
		cx:copy(item.property.copy)
		cx:toast("info", "Copied " .. (labels[item.property.name] or item.property.name))
	end
end

local function action(state: State, act: string, value: string?, record: data.Record, cx: BlockCx): boolean
	if act == "meta-source" then state.source = not state.source
	elseif act == "meta-raw" then state.raw = not state.raw
	elseif act == "meta-technical" then state.expanded["$technical"] = not state.expanded["$technical"]
	elseif act == "meta-clear" then state.query, state.cursor, state.selected = "", 0, 1; state.searching = true
	elseif act == "meta-copy-source" then if record.metadata then cx:copy(record.metadata.source) end
	elseif act == "meta-select" then state.selected = tonumber(value) or 1; state.searching = false
	elseif act == "meta-toggle" and value then state.expanded[value] = not state.expanded[value]
	elseif act == "meta-copy" then
		for index, item in state.items do if item.property.key == value then copyItem(state, index, cx); break end end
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
	elseif key.name == "c" then copyItem(state, state.selected, cx)
	elseif key.name == "enter" or key.name == "space" then
		local item = state.items[state.selected]
		if item and item.copyOnActivate then copyItem(state, state.selected, cx)
		elseif item and item.expandable then state.expanded[item.property.key] = not state.expanded[item.property.key]
		elseif item and item.target then return false end
	else return false end
	return true
end

return { new = new, view = view, action = action, key = key }
