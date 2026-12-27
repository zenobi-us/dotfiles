--!strict
local filter = require("./filter")

export type Query = filter.Query
export type Row = {
	id: string, ref: string, phase: string, event: string, status: string,
	verdict: string?, attempt: number?, agent: string, has: { string }, searchText: string,
}

local configured = filter.configure({
	fields = { phase = true, event = true, status = true, verdict = true, has = true, id = true, attempt = true, agent = true },
	multiword = { id = true },
	prefixNames = { "phase", "event", "status", "verdict", "has", "id", "attempt", "agent" },
	values = {
		phase = { "start", "implementation", "review", "fix", "submit", "finish" },
		event = { "phase-start", "phase-result", "phase-complete", "phase-checkpoint", "operator-approval", "operator-decision-required", "phase-input-ready", "source-once-inputs-prepared", "bounded-review-inputs-prepared" },
		status = { "started", "completed", "failed", "blocked", "approved", "prepared", "FINISHING", "FINISHED", "FINISH_FAILED" },
		verdict = { "SUCCESS", "FAILURE" },
		has = { "findings", "checks", "warning", "artifacts" },
	},
})
local flags: { [string]: boolean } = { findings = true, checks = true, warning = true, artifacts = true }

local function exact(text: string?, value: string): boolean
	return text ~= nil and text ~= "" and (value == "" or string.lower(text) == value)
end

local function matches(row: Row, query: Query): boolean
	for _, clause in query.clauses do
		local field, value = clause.field, clause.value
		if field == "id" then
			if not filter.fuzzy(row.id, value) then return false end
		elseif field == "attempt" then
			if row.attempt == nil or (value ~= "" and (not string.match(value, "^%d+$") or tonumber(value) ~= row.attempt)) then return false end
		elseif field == "has" then
			if not flags[value] then return false end
			local found = false
			for _, flag in row.has do
				if string.lower(flag) == value then found = true; break end
			end
			if not found then return false end
		elseif field == "phase" then
			if not exact(row.phase, value) then return false end
		elseif field == "event" then
			if not exact(row.event, value) then return false end
		elseif field == "status" then
			if not exact(row.status, value) then return false end
		elseif field == "verdict" then
			if not exact(row.verdict, value) then return false end
		elseif field == "agent" then
			if not exact(row.agent, value) then return false end
		end
	end
	return filter.fuzzy(row.searchText, query.matcher)
end

return { parse = configured.parse, complete = configured.complete, matches = matches }
