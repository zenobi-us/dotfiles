import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = dirname(fileURLToPath(import.meta.url));
const prelude = String.raw`
local ui = {}
function ui.node(kind, props, children) return { k = kind, p = props or {}, c = children or {} } end
function ui.text(text) return ui.node("text", { text = text }) end
function ui.span(text, style) return { t = text, s = style } end
function ui.badge(text, tone) return ui.node("badge", { text = text, tone = tone }) end
function ui.md(text, props) return ui.node("md", { text = text, run = props.run }) end
local tern = { ui = ui }
local modules = {}
local function require(path) return assert(modules[path], path) end
local copies = {}
local cx = { copy = function(_, text) table.insert(copies, text) end, toast = function() end }
local function role(tree, name, found)
    found = found or {}
    if tree.p.role == name then table.insert(found, tree) end
    for _, child in tree.c do role(child, name, found) end
    return found
end
local function row(id, ref, date, status, verdict)
    return { id = id, ref = ref, phase = "review", event = "phase-result", status = status,
        verdict = verdict, date = date, time = if date == "" then "" else "14:00:00", createdAt = date,
        agent = "omp", attempt = 1, summary = "Receipt " .. id, has = {}, searchText = id .. " review", details = "Exact source and checks for " .. ref }
end
local result = { receipts = {
    row("same-id", "events/new.yaml", "2026-12-26", "completed", "FAILURE"),
    row("same-id", "events/other.yaml", "2026-12-26", "completed", "SUCCESS"),
    row("old", "events/old.yaml", "2026-12-25", "started", nil),
    row("invalid", "events/broken.yaml", "", "unavailable", nil),
}, loading = false, error = false, reason = "" }
result.receipts[4].warning = "Unknown schema version"
result.receipts[4].has = { "warning" }
`;

function run(cases) {
    const temporary = mkdtempSync(join(tmpdir(), "context-receipt-view-"));
    try {
        let script = prelude;
        for (const name of ["filter", "receipt-filter", "next-action", "receipts"]) {
            script += `\nmodules["./${name}"] = (function()\n${readFileSync(join(directory, name + ".luau"), "utf8")}\nend)()\n`;
        }
        script += `\nlocal receipts = modules["./receipts"]\n${cases}`;
        const path = join(temporary, "main.luau");
        writeFileSync(path, script);
        const result = spawnSync(process.env.LUAU_BIN || "luau", [path], { encoding: "utf8", timeout: 5000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
}

test("timeline shows every event, groups UTC dates, preserves invalid records and independent duplicate IDs", () => run(String.raw`
local state = receipts.new()
local tree = receipts.view(state, result, "/repo")
assert(#role(tree, "context.receipt") == 4)
local dates = role(tree, "context.receipt-date")
assert(#dates == 3 and dates[1].p.text == "2026-12-26 · UTC" and dates[3].p.text == "Date unavailable")
assert(#role(tree, "context.receipt-warning") == 1)
assert(#role(tree, "context.receipt-details") == 0, "Details start collapsed")
receipts.action(state, result, "receipt-toggle", "1", cx)
tree = receipts.view(state, result, "/repo")
assert(#role(tree, "context.receipt-details") == 1)
assert(state.expanded["events/new.yaml"] and not state.expanded["events/other.yaml"], "Distinct refs own expansion state")
receipts.key(state, result, {name = "c"}, cx)
assert(copies[1] == "events/new.yaml")
receipts.action(state, result, "receipt-collapse", nil, cx)
assert(#role(receipts.view(state, result, "/repo"), "context.receipt-details") == 0)
`));

test("prefix completion, combined filters, no matches and Unicode native edits preserve the main list search contract", () => run(String.raw`
local state = receipts.new()
state.searching = true
for _, char in { "p", "h", "a" } do receipts.key(state, result, {name = char, text = char}, cx) end
receipts.key(state, result, {name = "tab"}, cx)
assert(state.query == "phase: ")
state.query, state.cursor = "phase: review verdict: FAILURE", #"phase: review verdict: FAILURE"
local tree = receipts.view(state, result, "/repo")
assert(#state.visible == 1 and state.visible[1] == 1)
state.query = "id:missing"
tree = receipts.view(state, result, "/repo")
assert(#state.visible == 0)
receipts.action(state, result, "receipt-clear", nil, cx)
assert(state.query == "" and state.cursor == 0 and state.searching)
state.query, state.cursor = "phase: review", #"phase: review"
assert(not receipts.event(state, result, {ev = "action", act = "clear", id = "main.filter"}, cx))
assert(state.query == "phase: review", "Clearing the main list must not clear receipt filters")
assert(receipts.event(state, result, {ev = "action", act = "clear", id = "layer.drawer-bottom.receipts.search-area.search"}, cx))
assert(state.query == "" and state.cursor == 0)
receipts.edit(state, {len = 0, from = 0, to = 0, text = "😀 café", cursor = 7})
assert(state.query == "😀 café" and state.cursor == #state.query)
receipts.key(state, result, {name = "backspace"}, cx)
assert(state.query == "😀 caf")
state.query, state.cursor, state.dismissed = "sta", 3, false
receipts.key(state, result, {name = "escape"}, cx)
assert(state.dismissed and state.searching, "First Escape dismisses completion")
receipts.key(state, result, {name = "escape"}, cx)
assert(not state.searching, "Second Escape leaves search")
receipts.key(state, result, {name = "/"}, cx)
assert(state.searching)
`));

test("loading, empty and failed history stay distinct and error rows remain inspectable", () => run(String.raw`
local state = receipts.new()
result.receipts = {}
local tree = receipts.view(state, result, "/repo")
assert(#state.visible == 0 and #role(tree, "context.receipt-error") == 0)
result.loading = true
tree = receipts.view(state, result, "/repo")
result.loading, result.error, result.reason = false, true, "Command timed out"
tree = receipts.view(state, result, "/repo")
assert(#role(tree, "context.receipt-error") == 1)
result.error = false
result.receiptError = "Invalid parent graph"
result.receipts = {row("broken", "events/broken.yaml", "", "unavailable", nil)}
result.receipts[1].warning = "Invalid parent graph"
tree = receipts.view(state, result, "/repo")
assert(#role(tree, "context.receipt") == 1 and #role(tree, "context.receipt-error") == 1)
`));
