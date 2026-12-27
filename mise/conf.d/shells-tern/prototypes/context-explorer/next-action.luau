--!strict
local ui = tern.ui

type Selection = { kind: string, id: string, path: string }
export type Receipt = { id: string, ref: string, phase: string, event: string, status: string, verdict: string?, createdAt: string, date: string, time: string, attempt: number?, summary: string, warning: string?, agent: string, has: { string }, searchText: string, details: string }
export type State = { generation: number, loading: boolean, command: string?, reason: string, error: boolean, receipts: { Receipt }, receiptError: string? }

local function new(): State
	return { generation = 0, loading = false, reason = "", error = false, receipts = {} }
end

local function clear(state: State)
	state.generation += 1
	state.loading, state.command, state.reason, state.error = false, nil, "", false
	state.receipts, state.receiptError = {}, nil
end

local function load(state: State, record: Selection, cwd: string, render: () -> ())
	clear(state)
	state.loading = true
	local generation = state.generation
	local function fail(message: string)
		if state.generation ~= generation then return end
		state.loading, state.error, state.reason = false, true, message
		render()
	end
	tern.timer(0, function()
		if state.generation ~= generation then return end
		local ok, message = pcall(function()
			tern.process.run({
				"mise", "exec", "bun@1.4.4", "--", "bun", tern.plugin.dir .. "/next-action.ts",
				record.kind, record.id, record.path, cwd,
			}, { cwd = cwd, timeout_ms = 15000 }, function(result: ProcessResult)
				if state.generation ~= generation then return end
				if result.status ~= 0 then fail(string.gsub(result.stderr, "%s+$", "")); return end
				local decoded, value = pcall(tern.json.decode, result.stdout)
				if not decoded or type(value) ~= "table" or type(value.reason) ~= "string"
					or (value.command ~= nil and type(value.command) ~= "string") then
					fail("Invalid next-action response."); return
				end
				if value.receipts ~= nil and type(value.receipts) ~= "table" then fail("Invalid receipt history response."); return end
				state.receipts = value.receipts or {}
				state.receiptError = if type(value.receiptError) == "string" then value.receiptError else nil
				state.loading, state.command, state.reason = false, value.command, value.reason
				render()
			end)
		end)
		if not ok then fail(tostring(message)) end
	end)
end

local function view(state: State): Node
	local children: { Node } = {}
	if state.command then
		table.insert(children, ui.node("text", { key = "label", text = "Next", role = "context.inspector-label" }))
		table.insert(children, ui.node("el", {
			key = "copy", tag = "button", role = "context.copy-next-action",
			title = "Copy next skill command", aria = "Copy next skill command: " .. state.command,
			actions = { click = "copy" },
		}, {
			ui.node("text", { key = "value", spans = { ui.span(state.command, "code") }, wrap = "char", grow = 1, min = { w = 0 } }),
		}))
	else
		table.insert(children, ui.text(if state.loading then "Loading next action…" else state.reason))
		if state.error then table.insert(children, ui.button("Retry", { size = "sm", variant = "quiet", actions = { click = "retry-next-action" } })) end
	end
	return ui.node("row", {
		key = "next-action", role = "context.next-action", gap = "sm", align = "center",
		title = state.reason, attrs = { ["aria-live"] = "polite", ["aria-busy"] = tostring(state.loading) },
	}, children)
end

return { new = new, clear = clear, load = load, view = view }
