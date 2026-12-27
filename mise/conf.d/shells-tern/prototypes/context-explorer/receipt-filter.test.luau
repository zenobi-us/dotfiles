--!strict
local filter = require("./receipt-filter")
local row: filter.Row = {
	id = "implementation-result-😀", ref = "workflows/run/events/result.yaml",
	phase = "implementation", event = "phase-result", status = "completed", verdict = "FAILURE",
	attempt = 0, agent = "omp", has = { "findings", "checks", "warning", "artifacts" },
	searchText = 'implementation-result-😀 phase-result completed FAILURE omp malformed receipt unsupported-schema without timestamp a "quoted" warning',
}
local checks = 0
local function check(text: string, expected: boolean, candidate: filter.Row?)
	assert(filter.matches(candidate or row, filter.parse(text)) == expected, text)
	checks += 1
end
check("", true)
check("impl 😀", true)
check("unsupported-schema", true)
check("without timestamp", true)
check("wrng", true)
check("phase:implementation event:phase-result status:completed verdict:FAILURE", true)
check("phase:implementation status:completed verdict:SUCCESS", false)
check("status:completed status:completed", true)
check("status:completed status:failed", false)
check('phase:"implementation" event:\'phase-result\' status:"COMPLETED" verdict:\'FAILURE\'', true)
check("phase:", true)
check("event:", true)
check("status:", true)
check("verdict:", true)
check("agent:", true)
check("status:cmp", false)
check("status:complete", false)
check("status:open", false)
check("verdict:fail", false)
check("event:result", false)
check("phase:impl", false)
check("agent:om", false)
check("agent:OMP", true)
check("id:impl 😀", true)
check('id:"implementation-result-😀"', true)
check("id:missing", false)
check("attempt:0", true)
check("attempt:", true)
for _, value in { "-1", "0.0", "nan", "1", "+0", "1e0" } do check("attempt:" .. value, false) end
for _, flag in { "findings", "checks", "warning", "artifacts" } do check("has:" .. flag, true) end
check("has:warning has:checks", true)
check("has:", false)
check("has:unknown", false)
check("unknown:value", false)
check("task:", false)
check('"a \\"quoted\\" warning"', true)
local absent = table.clone(row)
absent.verdict = nil
absent.attempt = nil
absent.agent = ""
absent.has = {}
check("", true, absent)
check("verdict:", false, absent)
check("verdict:FAILURE", false, absent)
check("attempt:", false, absent)
check("attempt:0", false, absent)
check("agent:", false, absent)
check("has:warning", false, absent)
check("without timestamp", true, absent)
local positive = table.clone(row)
positive.attempt = 12
check("attempt:12", true, positive)
check("attempt:1", false, positive)
local named = table.clone(row)
named.agent = 'omp "review" agent'
check('agent:"omp \\"review\\" agent"', true, named)

local query = filter.parse('😀 phase:implementation verdict:"FAILURE"')
assert(not query.restricted and next(query.kinds) == nil)
assert(query.matcher == "😀" and #query.clauses == 2)
assert(query.prefixes[1].from == 5 and query.prefixes[1].to == 11)
assert(query.prefixes[2].from == 26 and query.prefixes[2].to == 34)
assert(filter.parse("task:status:completed").matcher == "task:status:completed")
assert(#filter.parse("task:status:completed").prefixes == 0)
assert(filter.parse('agent:"omp \\"review\\" agent"').clauses[1].value == 'omp "review" agent')

local function complete(text: string, expected: string?, cursor: number?)
	local suggestions = filter.complete(text, cursor or #text)
	assert((if suggestions[1] then suggestions[1].text else nil) == expected, "completion: " .. text)
	return suggestions
end
for _, prefix in { "phase", "event", "status", "verdict", "has", "id", "attempt", "agent" } do
	local results = complete(string.sub(prefix, 1, #prefix - 1), prefix .. ": ")
	assert(results[1].from == 0 and results[1].to == #prefix - 1)
end
complete("phase:", "start ")
complete("phase: imp", "implementation ")
complete("event: phase-r", "phase-result ")
complete("event: operator-d", "operator-decision-required ")
complete("status: f", "failed ")
complete("status: FINISH_", nil)
complete("status: finish", "FINISHING ")
complete("verdict: fa", "FAILURE ")
complete("has: w", "warning ")
complete("agent: o", nil)
complete("attempt: 1", nil)
complete("task:", nil)
complete("task: sta", nil)
complete("unknown:op", nil)
complete("status: completed", nil)
complete('agent:"sta', nil)
complete('agent:"a \\"quoted\\" sta', nil)
complete('agent:"a \\"quoted\\"" sta', "status: ")
complete("😀 sta", "status: ")
local suggestion = complete("😀 sta id:example", "status: ", 8)[1]
assert(suggestion.from == 5 and suggestion.to == 8)
assert(string.sub("😀 sta id:example", 1, suggestion.from) .. suggestion.text .. string.sub("😀 sta id:example", suggestion.to + 1) == "😀 status:  id:example")
complete("😀 status: completed", nil, 14)
complete("😀 status: co id:example", "completed ", 15)
print(tostring(checks) .. " receipt matching checks and parser/completion edge cases passed")
