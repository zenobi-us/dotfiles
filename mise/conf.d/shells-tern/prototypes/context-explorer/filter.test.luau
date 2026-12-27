--!strict
local filter = require("./filter")
local task: filter.Record = {
	kind = "TASK", id = "move", title = "Move context", status = "unclaimed",
	store = "repository", path = "/tracker/move.md", parent = "navigation", sequence = 2,
	blockedBy = { { id = "bootstrap", issue = "missing" } }, blocks = { { id = "ship" } }, relationships = {},
}
local idea: filter.Record = {
	kind = "IDEA", id = "portable", title = "Portable context 😀", status = "open",
	store = "repository", path = "/ideas/portable.md", blockedBy = {}, blocks = {},
	relationships = {
		{ kind = "initiative", name = "Context navigation", ref = "tracker/initiatives/navigation/index.md" },
		{ kind = "ticket", name = "Unresolved ticket" },
	},
}
local initiative: filter.Record = {
	kind = "INIT", id = "navigation", title = "Context navigation", status = "",
	store = "repository", path = "/initiatives/navigation/index.md", blockedBy = {}, blocks = {}, relationships = {},
}
local checks = 0
local function check(record: filter.Record, query: string, expected: boolean, parent: string?)
	assert(filter.matches(record, filter.parse(query), parent) == expected, query)
	checks += 1
end

check(task, "", true)
check(task, "ctx", true)
check(task, "task:move", true)
check(task, "idea,task:context", true)
check(idea, "idea,task:context", true)
check(initiative, "idea,task:context", false)
check(task, "task:task:move", true)
check(task, "task,research:move", true)
check(task, "task,unknown:move", false)
check(task, "task,,:move", false)
check(task, "unknown:move", false)
check(task, '"status:unclaimed"', false)
check(task, "parent:nvg", true)
check(task, "parent:context nav", true, "navigation Context navigation")
check(task, "parent:context nav", false)
check(initiative, "parent:", false)
check(task, "parent:", true)
check(task, "parent:task:nav", true)
check(task, "task:parent:nav", true)
check(task, "status:unclaimed", true)
check(task, "status:claimed", false)
check(task, "status:UNCLAIMED", true)
check(task, "status:unclaimed move", true)
check(task, "status:unclaimed unrelated", false)
check(idea, "status:open", true)
check(initiative, "status:unclaimed", false)
check(initiative, "status:", false)
check(task, "blocked-by:bootstrap", true)
check(task, "blocked-by:boot", false)
check(task, "blocked-by:", true)
check(idea, "blocked-by:", false)
check(task, "blocks:ship", true)
check(task, "blocks:bootstrap", false)
check(task, "blocks:", true)
check(idea, "blocks:ship", false)
check(task, "has:parent", true)
check(initiative, "has:parent", false)
check(task, "has:blockers", true)
check(idea, "has:blockers", false)
check(task, "has:blocks", true)
check(task, "has:sequence", true)
check(idea, "has:sequence", false)
check(idea, "has:relationships", true)
check(task, "has:relationships", false)
check(task, "has:status", true)
check(initiative, "has:status", false)
check(task, "has:unknown", false)
check(task, "has:", false)
check(task, "id:mv", true)
check(task, "id:context", false)
check(task, "title:context", true)
check(task, "title:repository", false)
check(idea, 'title:"Portable context 😀"', true)
check(idea, "title:'Portable context 😀'", true)
local apostrophe = table.clone(idea)
apostrophe.title = "Owner's portable context"
check(apostrophe, "title:owner's portable", true)
check(task, 'title:"Move context', true)
check(task, "sequence:2", true)
check(task, "sequence:1", false)
check(task, "sequence:0", false)
check(task, "sequence:-2", false)
check(task, "sequence:2.0", false)
check(task, "sequence:nan", false)
check(task, "sequence:", true)
check(idea, "sequence:2", false)
check(idea, "related:ctx nav", true)
check(idea, "related:initiatives/navigation/index.md", true)
check(idea, "related:unresolved ticket", true)
check(idea, "related:missing", false)
check(task, "related:nav", false)
check(idea, "related:", true)
check(task, "related:", false)
check(task, "task: status:unclaimed parent:navigation", true)
check(task, "task: parent:navigation status:unclaimed", true)
check(task, "parent:nav status:claimed", false)
check(task, "move status:unclaimed sequence:2 blocked-by:bootstrap has:parent", true)
check(task, "move status:unclaimed sequence:1 blocked-by:bootstrap has:parent", false)
check(task, 'parent:"Context navigation" status:unclaimed title:"Move context"', true, "navigation Context navigation")
check(idea, 'idea: related:"Context navigation" status:open title:"Portable context 😀"', true)
check(idea, '😀 status:open', true)
check(task, "status: open", true)
check(initiative, "initiative: status: open", true)
for _, status in { "todo", "in-progress", "unclaimed", "claimed", "implemented", "merged", "" } do
	local record = table.clone(initiative)
	record.status = status
	check(record, "initiative: status: open", true)
end
for _, status in { "completed", "done", "closed", "archived", "cancelled", "canceled", "rejected", "superseded", "COMPLETED" } do
	local record = table.clone(initiative)
	record.status = status
	check(record, "initiative: status: open", false)
	check(record, "status: " .. status, true)
	check(record, "", true)
end
local function complete(text: string, expected: string?, cursor: number?)
	local results = filter.complete(text, cursor or #text)
	assert((if results[1] then results[1].text else nil) == expected, "completion: " .. text)
	return results
end
complete("sta", "status: ")
complete("initiative: sta", "status: ")
complete("status:", "open ")
complete("status: ", "open ")
complete("status: op", "open ")
complete("status:open", nil)
complete("status: open ", nil)
complete("has: blo", "blockers ")
complete("parent:nav", nil)
complete('title:"sta', nil)
complete('title:"status: op', nil)
complete("owner's sta", "status: ")
complete("unknown:op", nil)
complete("😀 sta", "status: ")
complete("status: op title:hi", "open ", 10)
complete("status: open", nil, 10)
local suggestion = complete("😀 sta", "status: ")[1]
assert(suggestion.from == 5 and suggestion.to == 8)
local inserted = string.sub("😀 sta", 1, suggestion.from) .. suggestion.text
assert(inserted == "😀 status: ")
local parsed = filter.parse('😀 status:open parent:"Context navigation"')
assert(parsed.matcher == "😀" and #parsed.clauses == 2 and parsed.parent)
assert(parsed.prefixes[1].from == 5 and parsed.prefixes[1].to == 12)
assert(parsed.clauses[2].value == "context navigation")
local quoted = filter.parse('title:"a \\"quoted\\" title" status:open')
assert(quoted.clauses[1].value == 'a "quoted" title')
local configured = filter.configure({
	fields = { label = true }, multiword = { label = true },
	prefixNames = { "label" }, values = { label = { "sample" } },
})
local custom = configured.parse('😀 label:"a \\"quoted\\" label" task:status:open')
assert(not custom.restricted and not custom.parent and next(custom.kinds) == nil)
assert(custom.matcher == "😀" and #custom.clauses == 1)
assert(custom.clauses[1].value == 'a "quoted" label task:status:open')
assert(custom.prefixes[1].from == 5 and custom.prefixes[1].to == 11)
assert(configured.parse("task:move").matcher == "task:move")
assert(configured.complete("la", 2)[1].text == "label: ")
assert(configured.complete("label: sa", 9)[1].text == "sample ")
assert(#configured.complete("task: ", 6) == 0)
assert(filter.parse("task:move").restricted)
assert(filter.fuzzy("Portable 😀 context", "prt 😀"))
print(tostring(checks) .. " matching checks and parser edge cases passed")
