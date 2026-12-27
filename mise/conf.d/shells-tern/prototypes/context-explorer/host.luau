--!strict
local ui = tern.ui
local filter = require("./filter")
local data = require("./data")
local nextAction = require("./next-action")
local metadata = require("./metadata")
local receipts = require("./receipts")

type Record = data.Record
type Group = { id: string, title: string, kind: string, icon: string }
type Row = { id: string, title: string, depth: number, icon: string, kind: string, record: Record?, branch: boolean }
type DrawerTab = "meta" | "detail" | "actions" | "related" | "receipts"
type EditEvent = { from: number, to: number, text: string, cursor: number, len: number }
type State = { pane: number, closed: { [string]: boolean }, selected: string, query: string, cursor: number, searching: boolean, completion: number, dismissCompletion: boolean, inspected: string?, drawerTab: DrawerTab, fullscreen: boolean, metadataOpen: boolean, context: data.Context?, revealed: string?, resetScroll: boolean?, cols: number, rows: number, extent: number, records: { Record }, byKey: { [string]: Record }, loading: boolean, error: string?, database: string?, slug: string?, notice: string?, nextAction: nextAction.State, meta: metadata.State, receipts: receipts.State }
local drawerTabs: { DrawerTab } = { "meta", "detail", "actions", "related" }

local function tabsFor(record: Record?): { DrawerTab }
	if record and record.kind == "TASK" then return { "meta", "detail", "actions", "related", "receipts" } end
	return drawerTabs
end

local groups: { Group } = {
	{ id = "ideas", title = "Ideas", kind = "IDEA", icon = "lightbulb" },
	{ id = "initiatives", title = "Initiatives", kind = "INIT", icon = "rocket" },
	{ id = "tasks", title = "Tasks", kind = "TASK", icon = "list-checks" },
	{ id = "research", title = "Research", kind = "RESEARCH", icon = "search" },
	{ id = "adrs", title = "ADRs", kind = "ADR", icon = "branch" },
}
local icons: { [string]: string } = {}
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
	local parents: { [string]: string }? = nil
	if query.parent then
		parents = {}
		for _, record in state.records do
			if record.members and #record.members > 0 then
				local text = record.id .. " " .. record.title
				for _, member in record.members do parents[member] = text end
			end
		end
	end
	for _, group in groups do
		local found: { Record } = {}
		for _, record in state.records do
			if record.kind == group.kind and filter.matches(record, query, if parents then parents[record.key] else nil) then
				table.insert(found, record)
			end
		end
		if #found > 0 then
			table.insert(result, { id = group.id, title = group.title .. "  (" .. #found .. ")", depth = 0, icon = group.icon, kind = group.kind, branch = true })
			if not state.closed[group.id] then
				for _, record in found do
					local key = group.id .. "/" .. record.key
					table.insert(result, { id = key, title = record.title, depth = 1, icon = icons[record.kind], kind = record.kind, record = record, branch = false })
				end
			end
		end
	end
	return result
end

local function snapExtent(extent: number): number
	return if extent < 0.625 then 0.5 elseif extent < 0.825 then 0.75 else 0.9
end

local function loadNextAction(state: State, record: Record, cx: BlockCx)
	local cwd = if state.context then state.context.repositoryRoot else cx.cwd
	if cwd then
		nextAction.load(state.nextAction, record, cwd, function() cx:render() end)
	end
end

local function selectRecord(state: State, record: Record?, selected: string, cx: BlockCx)
	state.metadataOpen = false
	if not state.inspected then state.extent = snapExtent(state.extent) end
	local inspected = if record then record.key else nil
	if state.inspected ~= inspected then state.drawerTab = "detail"; state.meta = metadata.new(); state.receipts = receipts.new() end
	state.selected, state.inspected = selected, inspected
	if record then loadNextAction(state, record, cx) else nextAction.clear(state.nextAction) end
	if record and record.preview == nil and not data.preview(state.pane, record.key) then
		state.error = "Context database watcher is not running. Retry loading the context."
	end
end

local function activate(state: State, row: Row, cx: BlockCx)
	if row.record then
		selectRecord(state, row.record, row.id, cx)
	else
		state.selected = row.id
		if row.branch then state.closed[row.id] = not state.closed[row.id] end
	end
end

local function updateQuery(state: State, query: string, cursor: number)
	if state.query ~= query then
		state.inspected = nil; state.resetScroll = true; state.revealed = nil
		nextAction.clear(state.nextAction)
		if query ~= "" then
			for _, group in groups do state.closed[group.id] = nil end
		end
	end
	state.query, state.cursor = query, cursor
	state.completion, state.dismissCompletion = 1, false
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

local function suggestions(state: State): { filter.Completion }
	return if state.searching and not state.dismissCompletion then filter.complete(state.query, state.cursor) else {}
end

local function acceptCompletion(state: State, index: number)
	local suggestion = suggestions(state)[index]
	if suggestion then
		replaceText(state, suggestion.from, suggestion.to, suggestion.text)
		state.searching = true
		state.dismissCompletion = true
	end
end

local function startData(state: State, cx: BlockCx)
	state.loading = #state.records == 0
	state.error = nil
	data.start(cx, function(snapshot: data.Snapshot)
		state.records = snapshot.records
		state.byKey = {}
		for _, record in state.records do state.byKey[record.key] = record end
		state.loading = false
		state.error = nil
		state.database, state.slug = snapshot.database, snapshot.slug
		state.context = snapshot.context
		state.notice = if #snapshot.warnings > 0 then table.concat(snapshot.warnings, "\n") else nil
		if state.inspected and not state.byKey[state.inspected] then state.inspected = nil end
		updateQuery(state, state.query, state.cursor)
		if state.inspected then
			data.preview(state.pane, state.inspected)
			loadNextAction(state, state.byKey[state.inspected], cx)
		else
			nextAction.clear(state.nextAction)
		end
		cx:render()
	end, function(message: string)
		state.loading = false
		state.error = message
		cx:render()
	end, function(key: string, text: string, cwd: string, properties: data.Metadata)
		local record = state.byKey[key]
		if record then record.preview, record.previewCwd, record.metadata = text, cwd, properties; cx:render() end
	end)
end

local function repositoryDrawer(context: data.Context, database: string?): Node
	local routeRows: { { Spans } } = {}
	for _, kind in { "alignment", "tickets", "initiatives", "workflows", "evidence", "sources" } do
		local route = context.routes[kind]
		local inherited = if route.inherits then context.routes[route.inherits] else nil
		local store = (if inherited then inherited.store else route.store) or "External"
		local row: { Spans } = { kind, store .. " · " .. route.adapter .. (if route.inherits then " · inherits " .. route.inherits else "") }
		table.insert(routeRows, row)
	end
	local layoutRows: { { Spans } } = {}
	for _, entry in { { "tracker", "Tracker" }, { "tickets", "Tickets" }, { "initiatives", "Initiatives" }, { "sources", "Sources" } } do
		local row: { Spans } = { entry[2], if context.layout then context.layout[entry[1]] or "Not configured" else "Not configured" }
		table.insert(layoutRows, row)
	end
	local delivery = if not context.source then "No agent instruction file resolved"
		elseif context.storage == "shared" and context.instructions then "Included in agent context"
		else "Loaded separately by the agent"
	local sections: { Node } = {
		ui.text(ui.span("Repository", "strong")),
		ui.kv({ { "Origin", context.origin }, { "Storage mode", context.mode }, { "Default store", context.storage }, { "Route configuration", context.routeSource or "Not configured" } }),
		ui.text(ui.span("Context roots", "strong")),
		ui.kv({ { "Repository", context.repositoryRoot }, { "Alignment", context.alignmentRoot }, { "Shared context", context.sharedRoot }, { "SQL cache", database or "Unavailable" } }),
		ui.text(ui.span("Storage routes", "strong")),
		ui.kv(routeRows),
		ui.text(ui.span("Collection paths", "strong")),
		ui.kv(layoutRows),
		ui.text(ui.span("Agent instructions", "strong")),
		ui.kv({ { "Source", context.source or "Not configured" }, { "Delivery", delivery } }),
	}
	if context.instructions then table.insert(sections, ui.md(context.instructions, { cwd = context.alignmentRoot, run = false })) end
	return ui.node("col", { role = "context-explorer.root" }, {
		node("overlay", "repository-context", {
			role = "context.repository-details", anchor = "top", size = "lg", modal = true,
			head = "Repository context", meta = context.slug, icon = "git-branch",
			aria = "Shared-context repository details",
			["end"] = "layer.repository-context.close",
			actions = { outside = "close-context" },
		}, {
			node("button", "close", { text = "", icon = "x", size = "sm", variant = "quiet", title = "Close repository context", actions = { click = "close-context" } }),
			node("col", "sections", { role = "context.repository-sections", gap = "md" }, sections),
		}),
	})
end

local statusIcons: { [string]: string } = {
	completed = "check", claimed = "user", unclaimed = "inbox",
	open = "inbox", draft = "pen", active = "activity",
	planned = "clock", viable = "lightbulb", ["review-for-agent"] = "eye",
}

local function completedBlockers(state: State, record: Record): number
	local completed = 0
	for _, link in record.blockedBy do
		local target = if link.key then state.byKey[link.key] else nil
		if target and target.kind == "TASK" and target.status == "completed" then completed += 1 end
	end
	return completed
end

local function headerBadge(key: string, label: string, icon: string, tone: string, compact: boolean): Node
	return node("el", key, {
		tag = "span", role = "context.header-badge", tone = tone,
		title = label, aria = label,
		attrs = { ["data-compact"] = tostring(compact), ["data-badge"] = key },
	}, {
		node("icon", "icon", { name = icon }),
		node("text", "label", { text = label, role = "context.header-badge-label" }),
	})
end

local function relatedItems(state: State, record: Record): Node
	local function section(key: string, title: string, links: { data.Relation }, empty: string): Node
		local heading: { Span | string } = { ui.span(title, "strong"), ui.span(" (" .. #links .. ")", "muted") }
		local items: { Node } = { ui.text(heading) }
		if #links == 0 then table.insert(items, ui.text(ui.span(empty, "muted"))) end
		for _, link in links do
			if link.key then
				local target = state.byKey[link.key]
				local completed = target.kind == "TASK" and target.status == "completed"
				table.insert(items, node("el", link.key, {
					tag = "button", role = "context.related-item",
					attrs = { ["data-completed"] = tostring(completed) },
					aria = "Open related item: " .. target.title .. ", " .. target.id .. ", " .. (if completed then "completed" else "not completed"),
					actions = { click = "open-related=" .. target.key },
				}, {
					node("el", "completion", {
						tag = "input", type = "checkbox", checked = completed, disabled = true,
						role = "context.related-completion", aria = if completed then "Completed" else "Not completed",
						attrs = { ["aria-readonly"] = "true" },
					}),
					node("col", "copy", { gap = "xs", grow = 1, min = { w = 0 } }, {
						node("text", "title", { text = target.title, wrap = "word" }),
						node("text", "id", { text = target.id, role = "context.record-id", wrap = "char" }),
					}),
				}))
			else
				table.insert(items, node("row", link.id, { gap = "sm", wrap = true }, {
					node("text", "id", { text = link.id, wrap = "char" }),
					ui.badge(if link.issue == "ambiguous" then "Ambiguous ID" else "Not indexed", "warning"),
				}))
			end
		end
		return node("col", key, { gap = "sm" }, items)
	end
	return node("col", "related", { gap = "lg" }, {
		section("blocked-by", "Blocked by", record.blockedBy, "No blocking items."),
		section("blocks", "Blocks", record.blocks, "Does not block any items."),
	})
end

local explorer: BlockDef<State> = {
	font = "sans",
	features = { "edit" :: "edit" },
	init = function(cx, _args, _saved): State
		local state: State = { pane = cx.pane, closed = {}, selected = "", query = "status: open ", cursor = 13, searching = true, completion = 1, dismissCompletion = false, drawerTab = "detail", fullscreen = false, metadataOpen = false, cols = cx.cols, rows = cx.rows, extent = 0.5, records = {}, byKey = {}, loading = true, nextAction = nextAction.new(), meta = metadata.new(), receipts = receipts.new() }
		startData(state, cx)
		return state
	end,
	title = function(state: State) return "Context / " .. (state.slug or "loading") end,
	resize = function(state: State, cols, rows, _cx)
		state.cols, state.rows = cols, rows
	end,
	view = function(state: State, cx)
		local visible = rows(state)
		local query = filter.parse(state.query)
		local children: { Node } = {}
		for _, row in visible do
			local attrs: { [string]: string } = {
				role = "treeitem", ["aria-level"] = tostring(row.depth + 1),
				["aria-selected"] = tostring(row.id == state.selected),
			}
			if row.branch then attrs["aria-expanded"] = tostring(not state.closed[row.id]) end
			local copy: { Node } = { node("text", "title", { text = row.title, wrap = "word" }) }
			if row.record then
				local identity: { Node } = { node("text", "id", { role = "context.record-id", text = row.record.id, wrap = "char", grow = 1, min = { w = 0 } }) }
				if #row.record.blockedBy > 0 then
					local completed = completedBlockers(state, row.record)
					local count = tostring(completed) .. "/" .. tostring(#row.record.blockedBy)
					table.insert(identity, node("meter", "blockers", {
						role = "context.blocker-count", style = "ring", size = "sm",
						value = completed / #row.record.blockedBy, label = count,
						title = count .. " blocking items completed", aria = count .. " blocking items completed",
					}))
				end
				if row.record.status ~= "" then table.insert(identity, ui.badge(row.record.status, "neutral")) end
				table.insert(copy, node("row", "identity", { gap = "sm", wrap = true, align = "center" }, identity))
			end
			table.insert(children, node("el", row.id, {
				tag = "div", attrs = attrs, role = "context.row." .. row.depth,
				mark = if row.id == state.selected then "pick" else nil,
				aria = row.kind .. ": " .. row.title .. (if row.record then ", " .. row.record.id else ""),
				actions = { click = "choose=" .. row.id },
			}, {
				node("row", "line", { gap = "sm", align = "start" }, {
					if row.branch then node("el", "fold", {
						tag = "button", text = if state.closed[row.id] then "+" else "−", role = "context.fold",
						aria = (if state.closed[row.id] then "Expand " else "Collapse ") .. row.title,
						attrs = { ["aria-expanded"] = tostring(not state.closed[row.id]) },
						actions = { click = "fold=" .. row.id },
					})
						else node("el", "fold-space", { tag = "span", role = "context.fold-space" }),
					node("icon", "kind", { name = row.icon, tone = if row.record then "accent" else "muted", role = "context.kind-icon" }),
					node("col", "copy", { grow = 1, min = { w = 0 }, gap = "xs" }, copy),
				}),
			}))
		end
		if #visible == 0 then
			table.insert(children, ui.text(if state.loading then "Indexing shared context…" elseif state.error then "Context data is unavailable." else "No matching records."))
		end
		local listing = node("scroll", "listing", { role = "context.listing", grow = 1, min = { h = 0 } }, {
			node("el", "tree", { tag = "div", attrs = { role = "tree", ["aria-label"] = "Project context records" }, role = "context.tree" }, {
				node("col", "rows", { gap = "none" }, children),
			}),
		})
		local decor: { { from: number, to: number, s: string } } = {}
		local previous = 0
		for _, prefix in query.prefixes do
			local before = string.sub(state.query, 1, prefix.from)
			local finish = utf16Length((string.gsub(before, "%s+$", "")))
			local first = utf16Length(before)
			local last = utf16Length(string.sub(state.query, 1, prefix.to))
			if previous < finish then
				table.insert(decor, { from = previous, to = finish, s = "code" })
			end
			table.insert(decor, { from = first, to = last, s = "code accent" })
			previous = last
		end
		if #query.prefixes > 0 then
			local finish = utf16Length(state.query)
			if previous < finish then
				table.insert(decor, { from = previous, to = finish, s = "code" })
			end
		end
		local side = if state.cols >= 120 or (state.cols >= 80 and state.rows < 24) then "right" else "bottom"
		local metaActive = state.inspected ~= nil and state.drawerTab == "meta" and not state.metadataOpen
		local metaPath = "layer.drawer-" .. side .. ".inspector.frame.content/" .. (state.inspected or "") .. "/meta.metadata"
		local receiptActive = state.inspected ~= nil and state.drawerTab == "receipts" and not state.metadataOpen
		local receiptPath = "layer.drawer-" .. side .. ".inspector.frame.content/" .. (state.inspected or "") .. "/receipts.receipts"
		local focusOps: { { any } } = { { "focus", if receiptActive and state.receipts.searching then receiptPath .. ".search-area.search" elseif metaActive and state.meta.searching then metaPath .. ".search" elseif state.searching and not state.metadataOpen then "main.filter" else tern.json.null } }
		if receiptActive and not state.receipts.searching then
			local index = state.receipts.visible[state.receipts.selected]
			local row = if index then state.nextAction.receipts[index] else nil
			if row and state.receipts.revealed ~= row.ref then
				table.insert(focusOps, { "reveal", receiptPath .. ".timeline.receipt-" .. tostring(index), "nearest" })
				state.receipts.revealed = row.ref
			end
		end
		if metaActive and not state.meta.searching then
			local item = state.meta.items[state.meta.selected]
			if item and state.meta.revealed ~= item.property.key then
				table.insert(focusOps, { "reveal", metaPath .. "." .. item.group .. ".properties.property-" .. item.property.key, "nearest" })
				state.meta.revealed = item.property.key
			end
		end
		if state.resetScroll then
			table.insert(focusOps, { "scroll", "main.listing", "start" })
			state.resetScroll = false
		elseif not state.searching and not state.metadataOpen and state.selected ~= "" and state.revealed ~= state.selected then
			table.insert(focusOps, { "reveal", "main.listing.tree.rows." .. state.selected, "nearest" })
			state.revealed = state.selected
		end
		cx:frame(focusOps)
		local layer: Node? = nil
		if state.metadataOpen and state.context then
			layer = repositoryDrawer(state.context, state.database)
		elseif state.inspected then
			local record = state.byKey[state.inspected]
			local key = "drawer-" .. side
			local extent = if state.fullscreen then 1 else state.extent
			local compactType = state.cols * (if side == "right" then extent else 1) < 60
			local completed = completedBlockers(state, record)
			local badges: { Node } = {
				headerBadge("status", if record.status == "" then "Status unavailable" else record.status, if record.status == "" then "help" else statusIcons[record.status] or "tag", "neutral", false),
			}
			if #record.blockedBy > 0 then
				table.insert(badges, headerBadge("blockers", tostring(completed) .. "/" .. tostring(#record.blockedBy) .. " completed", "check", "neutral", false))
			end
			layer = ui.node("col", { role = "context-explorer.root" }, {
				node("split", key, {
					role = "context.drawer." .. side,
					variant = "gutter",
					dir = if side == "right" then "row" else "col",
					sizes = { 1 - extent, extent }, min = { 0, 0.5 }, h = 1,
					actions = { dblclick = "toggle-fullscreen" },
				}, {
					ui.col({}),
					node("col", "inspector", { gap = "none", grow = 1, min = { h = 0 }, actions = { dblclick = "" } }, {
						node("el", "frame", { tag = "div", role = "context.inspector", attrs = { ["data-drawer-size"] = tostring(math.round(extent * 100)), ["data-fullscreen"] = tostring(state.fullscreen) }, aria = "Record details: " .. record.title }, {
							node("el", "header", { tag = "header", role = "context.inspector-header" }, {
								node("row", "heading", { gap = "sm", align = "start" }, {
									headerBadge("type", record.kind, icons[record.kind], "accent", compactType),
									node("text", "title", { spans = { ui.span(record.title, "strong") }, wrap = "word", grow = 1, min = { w = 0 } }),
									node("row", "tools", { role = "context.inspector-tools", gap = "none" }, {
										node("button", "fullscreen", {
											text = "", icon = if state.fullscreen then "shrink" else "expand", variant = "quiet",
											role = "context.fullscreen-inspector", title = if state.fullscreen then "Restore drawer size" else "Fullscreen record details",
											aria = if state.fullscreen then "Restore drawer size" else "Fullscreen record details", on = state.fullscreen,
											actions = { click = "toggle-fullscreen" },
										}),
										node("button", "close", {
											text = "", icon = "x", variant = "quiet",
											role = "context.close-inspector", title = "Close record details", aria = "Close record details",
											actions = { click = "close-inspector" },
										}),
									}),
								}),
								node("row", "badges", { gap = "sm", wrap = true, align = "center" }, badges),
							}),
							node("tabs", "tabs", {
								role = "context.inspector-tabs", active = state.drawerTab,
								items = { { id = "meta", label = "Meta" }, { id = "detail", label = "Details" }, { id = "actions", label = "Actions" }, { id = "related", label = "Related (" .. (#record.blockedBy + #record.blocks) .. ")" }, if record.kind == "TASK" then { id = "receipts", label = "Receipts" .. (if state.nextAction.loading then " (…)" elseif state.nextAction.error then " (!)" else " (" .. #state.nextAction.receipts .. ")") } else nil },
							}),
							node("scroll", "content/" .. record.key .. "/" .. state.drawerTab, { role = "context.inspector-content", grow = 1, min = { h = 0 } }, {
								if state.drawerTab == "meta" then metadata.view(state.meta, record, state.records, if state.context then state.context.alignmentRoot else cx.cwd)
								elseif state.drawerTab == "actions" then nextAction.view(state.nextAction)
								elseif state.drawerTab == "related" then relatedItems(state, record)
								elseif state.drawerTab == "receipts" then receipts.view(state.receipts, state.nextAction, if state.context then state.context.repositoryRoot else cx.cwd)
								elseif record.preview == nil then ui.text("Loading record…")
								elseif record.preview == "" then ui.text("This record is empty.")
								else ui.md(record.preview, { cwd = record.previewCwd, run = false }),
							}),
						}),
					}),
				}),
			})
		end
		local completions = suggestions(state)
		local completionNodes: { Node } = {}
		for index, suggestion in completions do
			table.insert(completionNodes, node("button", tostring(index), {
				text = suggestion.text, size = "sm", variant = "quiet",
				on = index == state.completion, aria = "Complete filter: " .. suggestion.text,
				actions = { click = "complete-filter=" .. index },
			}))
		end
		local main: { Node } = {
			node("button", "repository", {
				role = "context.repository", text = state.slug or "Resolving repository…",
				icon = "git-branch", size = "sm", variant = "quiet", on = state.metadataOpen,
				disabled = state.context == nil, aria = "Show repository context",
				title = "Repository context · " .. (state.slug or "loading"),
				actions = { click = "toggle-context" },
			}),
			node("input", "filter", {
				role = "context.filter", decor = decor,
				text = state.query,
				cursor = utf16Length(string.sub(state.query, 1, state.cursor)),
				placeholder = "Filter records…  initiative: status: open",
				aria = "Filter records by type, status, parent, dependencies, ID, title, relationships, or sequence",
				icon = "search", variant = "field", clear = true,
				keys = { "/" },
			}),
		}
		if #completionNodes > 0 then
			table.insert(main, node("col", "completions", { gap = "xs", aria = "Filter suggestions" }, {
				ui.text(ui.span("↑↓ choose · Tab or Enter complete · Esc dismiss", "muted")),
				node("row", "choices", { gap = "xs", wrap = true }, completionNodes),
			}))
		end
		if state.error then
			table.insert(main, ui.card("Context database error", {
				ui.text(state.error),
				ui.button("Retry", { icon = "repeat", actions = { click = "reload-data" } }),
			}))
		end
		if state.notice then table.insert(main, ui.text(ui.span(state.notice, "warning"))) end
		table.insert(main, listing)
		return {
			main = ui.node("col", { role = "context-explorer.root" }, main),
			layer = layer,
		}
	end,
	event = function(state: State, ev: UiEvent, cx)
		if state.inspected and state.drawerTab == "receipts" and not state.metadataOpen and receipts.event(state.receipts, state.nextAction, ev, cx) then return end
		local event, action, id = ev.ev, ev.act, ev.id
		if event == "action" and action == "toggle-context" and state.context then
			state.metadataOpen = not state.metadataOpen
			state.searching = not state.metadataOpen and state.inspected == nil
		elseif event == "action" and action == "close-context" then
			state.metadataOpen = false
			state.searching = state.inspected == nil
		elseif state.metadataOpen then
			return
		elseif state.inspected and state.drawerTab == "meta" and event == "focus" and id and string.sub(id, -16) == ".metadata.search" then
			state.meta.searching = true
		elseif state.inspected and state.drawerTab == "meta" and event == "edit" and id and string.sub(id, -16) == ".metadata.search" then
			local meta = state.meta
			local edit = ev :: EditEvent
			if edit.len == utf16Length(meta.query) then
				meta.query = string.sub(meta.query, 1, byteOffset(meta.query, edit.from)) .. string.gsub(edit.text, "[\r\n]", " ") .. string.sub(meta.query, byteOffset(meta.query, edit.to) + 1)
				meta.cursor = byteOffset(meta.query, edit.cursor)
				meta.selected = 1
			end
		elseif state.inspected and state.drawerTab == "meta" and event == "action" and action and metadata.action(state.meta, action, ev.value, state.byKey[state.inspected], cx) then
			return
		elseif event == "select" and (id == "layer.drawer-right.inspector.frame.tabs" or id == "layer.drawer-bottom.inspector.frame.tabs") then
			for _, tab in tabsFor(state.byKey[state.inspected or ""]) do
				if tab == ev.item then state.drawerTab, state.searching = tab, false; break end
			end
		elseif event == "action" and action == "open-related" then
			local record = state.byKey[ev.value]
			if record then
				updateQuery(state, "", 0)
				for _, group in groups do
					if group.kind == record.kind then
						state.closed[group.id] = false
						selectRecord(state, record, group.id .. "/" .. record.key, cx)
						break
					end
				end
				state.searching = false
			else
				cx:toast("info", "Related item is no longer indexed.")
			end
		elseif event == "action" and action == "fold" then
			state.searching = false
			for _, row in rows(state) do
				if row.id == ev.value and row.branch then
					state.selected = row.id
					state.closed[row.id] = not state.closed[row.id]
					break
				end
			end
		elseif event == "action" and action == "choose" then
			state.searching = false
			for _, row in rows(state) do if row.id == ev.value then activate(state, row, cx); break end end
		elseif event == "focus" and id == "main.filter" then
			state.inspected = nil
			state.searching = true
		elseif event == "edit" and id == "main.filter" then
			local edit = ev :: EditEvent
			if edit.len == utf16Length(state.query) then
				replaceText(state, byteOffset(state.query, edit.from), byteOffset(state.query, edit.to), edit.text)
				state.cursor = byteOffset(state.query, edit.cursor)
			end
		elseif event == "action" and action == "complete-filter" then
			acceptCompletion(state, tonumber(ev.value) or 1)
		elseif event == "action" and action == "clear" then
			updateQuery(state, "", 0)
			state.inspected = nil
			state.searching = true
		elseif event == "action" and action == "retry-next-action" then
			local record = if state.inspected then state.byKey[state.inspected] else nil
			if record then loadNextAction(state, record, cx) end
		elseif event == "action" and action == "reload-data" then
			startData(state, cx)
		elseif event == "action" and action == "toggle-fullscreen" then
			state.fullscreen = not state.fullscreen
		elseif event == "change" and not state.fullscreen and (id == "layer.drawer-right" or id == "layer.drawer-bottom") then
			local extent: number = ev.value[2]
			local snapped = snapExtent(extent)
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
		elseif event == "action" and action == "close-inspector" then
			state.inspected = nil
			state.searching = true
		end
	end,
	key = function(state: State, key, cx)
		if state.metadataOpen then
			if key.name == "escape" then
				state.metadataOpen = false
				state.searching = state.inspected == nil
			else
				local direction = ({ up = "line-up", down = "line-down", pageup = "page-up", pagedown = "page-down", home = "start", ["end"] = "end" })[key.name]
				if direction then cx:frame({ { "scroll", "layer.repository-context.sections", direction } }) end
			end
			return true
		end
		if state.inspected and state.drawerTab == "receipts" and not state.searching then
			if receipts.key(state.receipts, state.nextAction, key, cx) then return true end
		end
		if state.inspected and state.drawerTab == "meta" and not state.searching then
			local meta = state.meta
			local record = state.byKey[state.inspected]
			if metadata.key(meta, key, record, cx) then return true end
			if meta.searching then
				local first, last = meta.cursor, meta.cursor
				if key.name == "left" or key.name == "backspace" then first = if first > 0 then (utf8.offset(meta.query, -1, first + 1) or 1) - 1 else 0 end
				if key.name == "right" or key.name == "delete" then last = if last < #meta.query then (utf8.offset(meta.query, 2, last + 1) or (#meta.query + 1)) - 1 else last end
				if key.name == "left" then meta.cursor = first
				elseif key.name == "right" then meta.cursor = last
				elseif key.name == "home" then meta.cursor = 0
				elseif key.name == "end" then meta.cursor = #meta.query
				elseif key.name == "backspace" or key.name == "delete" or (key.text and not key.ctrl and not key.meta) then
					local text = if key.name == "backspace" or key.name == "delete" then "" else string.gsub(key.text or "", "[\r\n]", " ")
					meta.query = string.sub(meta.query, 1, first) .. text .. string.sub(meta.query, last + 1)
					meta.cursor = first + #text
					meta.selected = 1
				else return false end
				return true
			elseif key.name == "enter" then
				local item = meta.items[meta.selected]
				local target = if item and item.target then state.byKey[item.target] else nil
				if target then
					updateQuery(state, "", 0)
					for _, group in groups do
						if group.kind == target.kind then
							state.closed[group.id] = false
							selectRecord(state, target, group.id .. "/" .. target.key, cx)
							break
						end
					end
					return true
				end
			end
		end
		if state.searching and #suggestions(state) > 0 then
			if key.name == "escape" then state.dismissCompletion = true; return true end
			if key.name == "tab" or key.name == "enter" then acceptCompletion(state, state.completion); return true end
			if key.name == "down" or key.name == "up" then
				state.completion = (state.completion - 1 + (if key.name == "down" then 1 else -1)) % #suggestions(state) + 1
				return true
			end
		end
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
		if state.inspected and not state.searching and (key.name == "[" or key.name == "]") then
			local tabs = tabsFor(state.byKey[state.inspected])
			local index = table.find(tabs, state.drawerTab) or 2
			state.drawerTab = tabs[(index - 1 + (if key.name == "[" then -1 else 1)) % #tabs + 1]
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
			local row = visible[math.clamp(index + (if key.name == "down" then 1 else -1), 1, #visible)]
			state.selected = row.id
		elseif key.name == "enter" or key.name == "space" then activate(state, visible[index], cx)
		elseif key.name == "left" or key.name == "right" then
			local row = visible[index]
			if row.branch then state.closed[row.id] = key.name == "left" else return false end
		elseif key.name ~= "tab" then return false end
		return true
	end,
}

tern.block.define("explorer", explorer)
