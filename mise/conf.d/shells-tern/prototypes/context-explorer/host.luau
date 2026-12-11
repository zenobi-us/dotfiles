--!strict
local ui = tern.ui
local filter = require("./filter")

type Record = { id: string, kind: string, title: string, status: string, store: string, path: string, members: { string }? }
type Group = { id: string, title: string, kind: string, icon: string }
type Row = { id: string, title: string, depth: number, icon: string, kind: string, record: Record?, branch: boolean }
type State = { closed: { [string]: boolean }, selected: string, query: string, cursor: number, searching: boolean, inspected: string?, cols: number, rows: number, extent: number }

local groups: { Group } = {
	{ id = "ideas", title = "Ideas", kind = "IDEA", icon = "lightbulb" },
	{ id = "initiatives", title = "Initiatives", kind = "INIT", icon = "rocket" },
	{ id = "tasks", title = "Tasks", kind = "TASK", icon = "list-checks" },
	{ id = "research", title = "Research", kind = "RESEARCH", icon = "search" },
	{ id = "adrs", title = "ADRs", kind = "ADR", icon = "branch" },
}
local records: { Record } = {
	{ id = "IDEA-014", kind = "IDEA", title = "Browse project context in Tern", status = "open", store = "repository", path = "ideas/IDEA-014.md" },
	{ id = "IDEA-009", kind = "IDEA", title = "Portable workstation profiles", status = "done · converted", store = "shared", path = "ideas/IDEA-009.md" },
	{ id = "INIT-003", kind = "INIT", title = "Context navigation", status = "active", store = "repository", path = "tracker/initiatives/INIT-003/index.md", members = { "TASK-021", "TASK-022", "RES-008" } },
	{ id = "INIT-004", kind = "INIT", title = "Workstation recovery", status = "planned", store = "shared", path = "tracker/initiatives/INIT-004/index.md" },
	{ id = "TASK-021", kind = "TASK", title = "Resolve record collections", status = "in progress", store = "repository", path = "tracker/tickets/TASK-021.md" },
	{ id = "TASK-022", kind = "TASK", title = "Add keyboard navigation", status = "ready", store = "repository", path = "tracker/tickets/TASK-022.md" },
	{ id = "TASK-023", kind = "TASK", title = "Handle a very long record title without losing the record ID or hiding its storage boundary", status = "blocked", store = "shared", path = "tracker/tickets/TASK-023.md" },
	{ id = "RES-008", kind = "RESEARCH", title = "Tern surface lifecycle", status = "complete", store = "repository", path = "research/RES-008.md" },
	{ id = "RES-010", kind = "RESEARCH", title = "Remote context discovery", status = "draft", store = "shared", path = "research/RES-010.md" },
	{ id = "ADR-001", kind = "ADR", title = "Resolve paths at the host boundary", status = "accepted", store = "repository", path = "docs/adr/0001-host-resolution.md" },
	{ id = "ADR-002", kind = "ADR", title = "Keep the explorer read-only", status = "proposed", store = "shared", path = "docs/adr/0002-read-only.md" },
}
local byId: { [string]: Record } = {}
local icons: { [string]: string } = {}
for _, record in records do byId[record.id] = record end
for _, group in groups do icons[group.kind] = group.icon end

local function node(kind: string, key: string, props: { [string]: any }, children: { Node }?): Node
	props.key = key
	return ui.node(kind, props, children)
end

local function utf16Length(text: string): number
	local length = 0
	for _, codepoint in utf8.codes(text) do length += if codepoint > 0xFFFF then 2 else 1 end
	return length
end

local function byteOffset(text: string, units: number): number
	local length = 0
	for at, codepoint in utf8.codes(text) do
		if length >= units then return at - 1 end
		length += if codepoint > 0xFFFF then 2 else 1
	end
	return #text
end

local function rows(state: State): { Row }
	local result: { Row } = {}
	local query = filter.parse(state.query)
	local filtered = query.restricted or query.matcher ~= ""
	local function add(record: Record, key: string, depth: number)
		table.insert(result, { id = key, title = record.id .. "  " .. record.title, depth = depth, icon = icons[record.kind], kind = record.kind, record = record, branch = record.members ~= nil and #record.members > 0 })
	end
	for _, group in groups do
		local found: { Record } = {}
		for _, record in records do
			local match = filter.matches(record.kind, record.id .. " " .. record.title .. " " .. record.status .. " " .. record.store .. " " .. record.path, query)
			if record.kind == group.kind and match then table.insert(found, record) end
		end
		if #found > 0 then
			table.insert(result, { id = group.id, title = group.title .. "  (" .. #found .. ")", depth = 0, icon = group.icon, kind = group.kind, branch = true })
			if not state.closed[group.id] or state.query ~= "" then
				for _, record in found do
					local key = group.id .. "/" .. record.id
					add(record, key, 1)
					if not filtered and record.members and not state.closed[key] then
						for _, member in record.members do
							add(byId[member], key .. "/" .. member, 2)
						end
					end
				end
			end
		end
	end
	return result
end

local function selectRow(state: State, row: Row)
	if not state.inspected then state.extent = 0.5 end
	state.selected = row.id
	state.inspected = if row.record then row.record.id else nil
end

local function activate(state: State, row: Row)
	selectRow(state, row)
	if row.branch then state.closed[row.id] = not state.closed[row.id] end
end

local function updateQuery(state: State, query: string, cursor: number)
	if state.query ~= query then state.inspected = nil end
	state.query, state.cursor = query, cursor
	local visible = rows(state)
	for _, row in visible do if row.id == state.selected then return end end
	state.selected = ""
	for _, row in visible do
		if row.record then state.selected = row.id; return end
	end
end

local function replaceText(state: State, first: number, last: number, text: string)
	text = string.gsub(text, "[\r\n]", " ")
	updateQuery(state, string.sub(state.query, 1, first) .. text .. string.sub(state.query, last + 1), first + #text)
end

local explorer: BlockDef<State> = {
	font = "sans",
	features = { "edit" :: "edit" },
	init = function(cx, _args, _saved): State
		return { closed = {}, selected = "ideas/IDEA-014", query = "", cursor = 0, searching = true, cols = cx.cols, rows = cx.rows, extent = 0.5 }
	end,
	title = function() return "Context / fake data" end,
	resize = function(state: State, cols, rows, _cx)
		state.cols, state.rows = cols, rows
	end,
	view = function(state: State, cx)
		local visible = rows(state)
		local query = filter.parse(state.query)
		local children: { Node } = {}
		for _, row in visible do
			table.insert(children, node("item", row.id, {
				role = "context.row." .. row.depth,
				label = (if row.branch then (if state.closed[row.id] and state.query == "" then "+ " else "- ") else "") .. row.title,
				detail = if row.record then row.record.status else "",
				value = if row.record then row.record.store else "",
				icon = row.icon,
				tone = if row.record then "accent" else "muted",
				title = row.kind .. " · " .. row.title,
				actions = { click = "choose=" .. row.id },
			}))
		end
		local listing = node("list", "listing", {
			role = "context.listing",
			selected = "main.listing." .. state.selected,
			filter = query.matcher,
			empty = "No matching records.",
		}, children)
		local focusOps: { { any } } = { { "focus", if state.searching then "main.filter" else tern.json.null } }
		cx:frame(focusOps)
		local layer: Node? = nil
		if state.inspected then
			local record = byId[state.inspected]
			local side = if state.cols >= 120 or (state.cols >= 80 and state.rows < 24) then "right" else "bottom"
			local key = "drawer-" .. side
			layer = ui.col({
				node("split", key, {
					role = "context.drawer." .. side,
					variant = "gutter",
					dir = if side == "right" then "row" else "col",
					sizes = { 1 - state.extent, state.extent }, min = { 0.1, 0.5 }, h = 1,
				}, {
					ui.col({}),
					node("card", "inspector", {
						role = "context.inspector",
						head = record.title, meta = record.id, icon = icons[record.kind],
						aria = "Record details: " .. record.title,
						["end"] = "layer." .. key .. ".inspector.controls",
					}, {
						node("row", "controls", { gap = "sm" }, {
							ui.button(tostring(math.round(state.extent * 100)) .. "%", {
								size = "sm", variant = "quiet", title = "Resize drawer: 50%, 75%, 90%",
								actions = { click = "cycle-drawer-size" },
							}),
							ui.button("", {
								icon = "x", size = "sm", variant = "quiet",
								title = "Close record details", keys = { "esc" },
								actions = { click = "close-inspector" },
							}),
						}),
						ui.row({ ui.badge(record.kind, "accent"), ui.badge(record.status, "neutral") }),
						ui.kv({ { "ID", record.id }, { "Store", record.store }, { "Path", record.path } }),
						ui.text({ ui.span("Static sample record. No project file is read or changed.", "muted") }),
					}),
				}),
			})
		end
		return {
			main = ui.col({
				node("input", "filter", {
					text = state.query,
					cursor = utf16Length(string.sub(state.query, 1, state.cursor)),
					placeholder = "Filter records…  idea: task:matcher",
					aria = "Filter records by type and fuzzy text",
					icon = "search", variant = "field", clear = true,
					keys = { "/" },
				}),
				listing,
			}),
			layer = layer,
		}
	end,
	event = function(state: State, ev, cx)
		if ev.ev == "focus" and ev.id == "main.filter" then
			state.inspected = nil
			state.searching = true
		elseif ev.ev == "edit" and ev.id == "main.filter" then
			if ev.len == utf16Length(state.query) then
				replaceText(state, byteOffset(state.query, ev.from), byteOffset(state.query, ev.to), ev.text)
				state.cursor = byteOffset(state.query, ev.cursor)
			end
		elseif ev.ev == "action" and ev.act == "clear" then
			updateQuery(state, "", 0)
			state.inspected = nil
			state.searching = true
		elseif ev.ev == "change" and (ev.id == "layer.drawer-right" or ev.id == "layer.drawer-bottom") then
			local extent: number = ev.value[2]
			local snapped = if extent < 0.625 then 0.5 elseif extent < 0.825 then 0.75 else 0.9
			state.extent = extent
			if extent ~= snapped then
				local inspected = state.inspected
				tern.timer(0, function()
					if state.inspected == inspected and state.extent == extent then
						state.extent = snapped
						cx:render()
					end
				end)
			end
		elseif ev.ev == "action" and ev.act == "cycle-drawer-size" then
			state.extent = if state.extent < 0.75 then 0.75 elseif state.extent < 0.9 then 0.9 else 0.5
		elseif ev.ev == "action" and ev.act == "close-inspector" then
			state.inspected = nil
			state.searching = true
		elseif ev.ev == "action" and ev.act == "choose" then
			state.searching = false
			for _, row in rows(state) do if row.id == ev.value then activate(state, row); break end end
		end
	end,
	key = function(state: State, key, _cx)
		if key.name == "escape" then
			if state.inspected then
				state.inspected = nil
				state.searching = true
				return true
			end
			updateQuery(state, "", 0)
			state.searching = true
			return true
		end
		if (key.ctrl or key.meta) and key.name == "f" then
			state.inspected = nil
			state.searching = true
			return true
		end
		if state.searching then
			if key.name == "enter" or key.name == "tab" then state.searching = false
			elseif key.name == "down" or key.name == "up" then
				state.searching = false
			elseif key.name == "left" then
				state.cursor = if state.cursor > 0 then (utf8.offset(state.query, -1, state.cursor + 1) or 1) - 1 else 0
				return true
			elseif key.name == "right" then
				state.cursor = if state.cursor < #state.query then (utf8.offset(state.query, 2, state.cursor + 1) or (#state.query + 1)) - 1 else #state.query
				return true
			elseif key.name == "home" then state.cursor = 0; return true
			elseif key.name == "end" then state.cursor = #state.query; return true
			elseif key.name == "backspace" then
				local first = if state.cursor > 0 then (utf8.offset(state.query, -1, state.cursor + 1) or 1) - 1 else 0
				replaceText(state, first, state.cursor, "")
				return true
			elseif key.name == "delete" then
				local last = if state.cursor < #state.query then (utf8.offset(state.query, 2, state.cursor + 1) or (#state.query + 1)) - 1 else state.cursor
				replaceText(state, state.cursor, last, "")
				return true
			elseif key.text and not key.ctrl and not key.meta then
				replaceText(state, state.cursor, state.cursor, key.text)
				return true
			else return false end
		elseif key.name == "/" then
			state.inspected = nil
			state.searching = true
			return true
		end
		local visible = rows(state)
		if #visible == 0 then return true end
		local index = 1
		for i, row in visible do if row.id == state.selected then index = i; break end end
		if key.name == "down" or key.name == "up" then
			selectRow(state, visible[math.clamp(index + (if key.name == "down" then 1 else -1), 1, #visible)])
		elseif key.name == "enter" or key.name == "space" then activate(state, visible[index])
		elseif key.name == "left" or key.name == "right" then
			local row = visible[index]
			if row.branch then state.closed[row.id] = key.name == "left" else return false end
		elseif key.name ~= "tab" then return false end
		return true
	end,
}

tern.block.define("explorer", explorer)
