--!strict
local ui = tern.ui
local filter = require("./receipt-filter")
local search = require("./filter")
local inspection = require("./next-action")

export type State = { query: string, cursor: number, searching: boolean, completion: number, dismissed: boolean, selected: number, expanded: { [string]: boolean }, visible: { number }, revealed: string?, diagnostics: boolean }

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

local function new(): State
	return { query = "", cursor = 0, searching = false, completion = 1, dismissed = false, selected = 1, expanded = {}, visible = {}, diagnostics = false }
end

local function replace(state: State, first: number, last: number, text: string)
	text = string.gsub(text, "[\r\n]", " ")
	state.query = string.sub(state.query, 1, first) .. text .. string.sub(state.query, last + 1)
	state.cursor = first + #text
	state.completion, state.dismissed, state.selected, state.revealed = 1, false, 1, nil
end

local function suggestions(state: State): { search.Completion }
	return if state.searching and not state.dismissed then filter.complete(state.query, state.cursor) else {}
end

local function complete(state: State, index: number)
	local suggestion = suggestions(state)[index]
	if suggestion then
		replace(state, suggestion.from, suggestion.to, suggestion.text)
		state.searching, state.dismissed = true, true
	end
end

local function view(state: State, result: inspection.State, cwd: string?): Node
	local query = filter.parse(state.query)
	local decor: { { from: number, to: number, s: string } } = {}
	local previous = 0
	for _, prefix in query.prefixes do
		local first = utf16Length(string.sub(state.query, 1, prefix.from))
		local last = utf16Length(string.sub(state.query, 1, prefix.to))
		if previous < first then table.insert(decor, { from = previous, to = first, s = "code" }) end
		table.insert(decor, { from = first, to = last, s = "code accent" })
		previous = last
	end
	if #query.prefixes > 0 and previous < utf16Length(state.query) then table.insert(decor, { from = previous, to = utf16Length(state.query), s = "code" }) end
	local children: { Node } = {
		node("col", "search-area", { gap = "xs", role = "context.receipt-search-area" }, {
			node("input", "search", { role = "context.receipt-search", text = state.query, cursor = utf16Length(string.sub(state.query, 1, state.cursor)), decor = decor, placeholder = "Search receipts…  phase: review verdict: FAILURE", aria = "Search receipts by phase, event, status, verdict, findings, ID, attempt, or agent", icon = "search", variant = "field", clear = true }),
		}),
	}
	local completions: { Node } = {}
	for index, suggestion in suggestions(state) do
		table.insert(completions, node("button", tostring(index), { text = suggestion.text, size = "sm", variant = "quiet", on = index == state.completion, aria = "Complete receipt filter: " .. suggestion.text, actions = { click = "receipt-complete=" .. index } }))
	end
	if #completions > 0 then
		table.insert(children, node("col", "completions", { gap = "xs", aria = "Receipt filter suggestions" }, {
			ui.text(ui.span("↑↓ choose · Tab or Enter complete · Esc dismiss", "muted")),
			node("row", "choices", { gap = "xs", wrap = true }, completions),
		}))
	end
	if result.loading then table.insert(children, ui.text("Loading receipt history…")) end
	if result.error or result.receiptError then
		local errors: { Node } = { ui.text(ui.span(if result.error then result.reason else "Receipt history has validation warnings. Recorded events remain available.", "warning")) }
		if not result.error then table.insert(errors, node("button", "diagnostics", { text = if state.diagnostics then "Hide history diagnostics" else "Show history diagnostics", size = "sm", variant = "quiet", actions = { click = "receipt-diagnostics" } })) end
		if state.diagnostics and result.receiptError then table.insert(errors, ui.text(ui.span(result.receiptError, "warning"))) end
		table.insert(errors, node("button", "retry", { text = "Retry receipt history", size = "sm", variant = "quiet", actions = { click = "retry-next-action" } }))
		table.insert(children, node("col", "error", { gap = "xs", role = "context.receipt-error" }, errors))
	end
	state.visible = {}
	for index, row in result.receipts do if filter.matches(row, query) then table.insert(state.visible, index) end end
	state.selected = math.clamp(state.selected, 1, math.max(1, #state.visible))
	table.insert(children, node("row", "toolbar", { gap = "sm", wrap = true, align = "center", role = "context.receipt-toolbar" }, {
		node("text", "count", { text = tostring(#state.visible) .. " of " .. tostring(#result.receipts) .. " receipts", grow = 1, attrs = { ["aria-live"] = "polite" } }),
		node("text", "order", { text = "Newest first · UTC", tone = "muted" }),
		node("button", "refresh", { text = "Refresh", icon = "repeat", size = "sm", variant = "quiet", disabled = result.loading, actions = { click = "retry-next-action" } }),
		node("button", "collapse", { text = "Collapse all", size = "sm", variant = "quiet", actions = { click = "receipt-collapse" } }),
	}))
	local timeline: { Node } = {}
	local previousDate: string? = nil
	for position, index in state.visible do
		local row = result.receipts[index]
		if row.date ~= previousDate then
			previousDate = row.date
			table.insert(timeline, node("text", "date-" .. (if row.date == "" then "unknown" else row.date), { text = if row.date == "" then "Date unavailable" else row.date .. " · UTC", role = "context.receipt-date", attrs = { role = "heading", ["aria-level"] = "3" } }))
		end
		local open = state.expanded[row.ref] == true
		local failed = row.verdict == "FAILURE" or row.status == "failed" or row.status == "FINISH_FAILED"
		local tone = if row.warning then "warning" elseif failed then "error" elseif row.verdict == "SUCCESS" or row.status == "FINISHED" then "success" else "neutral"
		local identity: { Node } = { ui.badge(row.status, tone) }
		if row.verdict then table.insert(identity, ui.badge(row.verdict, if row.verdict == "FAILURE" then "error" else "success")) end
		table.insert(identity, node("text", "time", { text = if row.time == "" then "Time unavailable" else row.time, role = "context.receipt-time", title = row.createdAt }))
		local summary: { Node } = {
			node("row", "heading", { gap = "sm", align = "start" }, {
				node("icon", "disclosure", { name = if open then "caret-down" else "caret-right", tone = "muted" }),
				node("text", "title", { spans = { ui.span(row.phase .. " · " .. row.event, "strong") }, wrap = "word", grow = 1, min = { w = 0 } }),
			}),
			node("row", "identity", { gap = "sm", wrap = true, align = "center" }, identity),
			node("text", "outcome", { text = row.summary, wrap = "word", tone = if failed then "error" else "muted", role = "context.receipt-outcome" }),
		}
		if row.warning then table.insert(summary, node("text", "warning", { text = row.warning, wrap = "word", tone = "warning", role = "context.receipt-warning" })) end
		local content: { Node } = {
			node("el", "summary", { tag = "button", role = "context.receipt-summary", aria = (if open then "Collapse " else "Expand ") .. row.phase .. " " .. row.event .. ", " .. row.id, attrs = { ["aria-expanded"] = tostring(open) }, actions = { click = "receipt-toggle=" .. index } }, summary),
		}
		if open then
			table.insert(content, node("col", "details", { gap = "sm", role = "context.receipt-details" }, {
				ui.md(row.details, { cwd = cwd, run = false }),
				node("button", "copy", { text = "Copy receipt reference", icon = "copy", size = "sm", variant = "quiet", actions = { click = "receipt-copy=" .. index } }),
			}))
		end
		table.insert(timeline, node("col", "receipt-" .. index, { gap = "none", role = "context.receipt", attrs = { ["data-selected"] = tostring(not state.searching and position == state.selected), ["data-tone"] = tone } }, content))
	end
	if #result.receipts == 0 and not result.loading and not result.error and not result.receiptError then
		table.insert(timeline, ui.text("No receipts yet. This ticket has no recorded workflow events."))
	elseif #state.visible == 0 and #result.receipts > 0 then
		table.insert(timeline, ui.text("No matching receipts."))
		table.insert(timeline, node("button", "clear", { text = "Clear receipt filters", size = "sm", variant = "quiet", actions = { click = "receipt-clear" } }))
	end
	table.insert(children, node("col", "timeline", { gap = "none", role = "context.receipt-timeline" }, timeline))
	table.insert(children, node("text", "help", { text = "/ search · ↑↓ select · Enter expand · C copy reference", tone = "muted", role = "context.receipt-help", wrap = "word" }))
	return node("col", "receipts", { gap = "sm", role = "context.receipts" }, children)
end

local function action(state: State, result: inspection.State, act: string, value: string?, cx: BlockCx): boolean
	if act == "receipt-complete" then complete(state, tonumber(value) or 1)
	elseif act == "receipt-clear" then replace(state, 0, #state.query, ""); state.searching = true
	elseif act == "receipt-collapse" then state.expanded = {}
	elseif act == "receipt-diagnostics" then state.diagnostics = not state.diagnostics
	elseif act == "receipt-toggle" or act == "receipt-copy" then
		local index = tonumber(value)
		local row = if index then result.receipts[index] else nil
		if row and index then
			state.searching = false
			state.selected = table.find(state.visible, index) or 1
			if act == "receipt-copy" then cx:copy(row.ref); cx:toast("info", "Copied receipt reference")
			else state.expanded[row.ref] = not state.expanded[row.ref] end
		end
	else return false end
	return true
end

local function edit(state: State, ev: any)
	if ev.len == utf16Length(state.query) then
		replace(state, byteOffset(state.query, ev.from), byteOffset(state.query, ev.to), ev.text)
		state.cursor = byteOffset(state.query, ev.cursor)
	end
end

local function key(state: State, result: inspection.State, key: Key, cx: BlockCx): boolean
	if (key.ctrl or key.meta) and key.name == "f" then state.searching = true; return true end
	if state.searching then
		local choices = suggestions(state)
		if #choices > 0 then
			if key.name == "escape" then state.dismissed = true; return true end
			if key.name == "tab" or key.name == "enter" then complete(state, state.completion); return true end
			if key.name == "up" or key.name == "down" then state.completion = (state.completion - 1 + (if key.name == "down" then 1 else -1)) % #choices + 1; return true end
		end
		if key.name == "escape" or key.name == "enter" or key.name == "tab" then state.searching = false; return true end
		if key.name == "up" or key.name == "down" then state.searching = false; return true end
		local first, last = state.cursor, state.cursor
		if key.name == "left" or key.name == "backspace" then first = if first > 0 then (utf8.offset(state.query, -1, first + 1) or 1) - 1 else 0 end
		if key.name == "right" or key.name == "delete" then last = if last < #state.query then (utf8.offset(state.query, 2, last + 1) or (#state.query + 1)) - 1 else last end
		if key.name == "left" then state.cursor = first
		elseif key.name == "right" then state.cursor = last
		elseif key.name == "home" then state.cursor = 0
		elseif key.name == "end" then state.cursor = #state.query
		elseif key.name == "backspace" or key.name == "delete" then replace(state, first, last, "")
		elseif key.text and not key.ctrl and not key.meta then replace(state, first, last, key.text)
		else return false end
		return true
	end
	if key.name == "/" then state.searching = true; return true end
	if key.name == "up" or key.name == "down" then
		state.selected = math.clamp(state.selected + (if key.name == "up" then -1 else 1), 1, math.max(1, #state.visible))
		return true
	end
	local index = state.visible[state.selected]
	if index and (key.name == "enter" or key.name == "space" or key.name == "c") then return action(state, result, if key.name == "c" then "receipt-copy" else "receipt-toggle", tostring(index), cx) end
	return false
end

local function event(state: State, result: inspection.State, ev: any, cx: BlockCx): boolean
	local input = ev.id and string.sub(ev.id, -28) == ".receipts.search-area.search"
	if ev.ev == "focus" and input then state.searching = true
	elseif ev.ev == "edit" and input then edit(state, ev)
	elseif ev.ev == "action" and ev.act == "clear" and input then action(state, result, "receipt-clear", nil, cx)
	elseif ev.ev == "action" and ev.act then return action(state, result, ev.act, ev.value, cx)
	else return false end
	return true
end

return { new = new, view = view, action = action, edit = edit, event = event, key = key }
