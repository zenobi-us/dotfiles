import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(directory, "metadata.luau"), "utf8");
const prelude = String.raw`
local function require(_path) return {} end
local ui = {}
function ui.node(kind, props, children) return { k = kind, p = props or {}, c = children or {} } end
function ui.text(text) return ui.node("text", { text = text }) end
function ui.span(text, style) return { t = text, s = style } end
function ui.code(text, lang) return ui.node("code", { text = text, lang = lang }) end
local tern = { ui = ui }
local copies, toasts = {}, {}
local cx = {
    copy = function(_self, value) table.insert(copies, value) end,
    toast = function(_self, _level, text) table.insert(toasts, text) end,
}
local function property(name, value, key, children)
    return { key = key or name, name = name, text = value, copy = value, kind = "string", children = children or {} }
end
local record = {
    key = "task:a", id = "task-😀-café", kind = "TASK", title = "Do the work", status = "completed",
    path = "/repo/tracker/tickets/a file 😀.md", store = "repository",
    metadata = { source = "---\n# Keep comments\nid: task-😀-café\n---", properties = {
        property("id", "task-😀-café"), property("title", "Do the work"), property("type", "enhancement"),
        property("work_status", "completed"), property("triage", "ready-for-agent"),
        property("parent", "parent-α"), property("schemaVersion", "tracker-ticket/v2"),
    } },
}
local records = { record, { key = "init:a", id = "parent-α", kind = "INIT", path = "/repo/tracker/initiatives/a.md" } }
local function nodes(tree, predicate, result)
    result = result or {}
    if predicate(tree) then table.insert(result, tree) end
    for _, child in tree.c or {} do nodes(child, predicate, result) end
    return result
end
local function role(tree, name) return nodes(tree, function(n) return n.p.role == name end) end
local function button(tree, field)
    return nodes(tree, function(n) return n.p.attrs and n.p.attrs["data-copy"] == field end)[1]
end
local function click(metadata, state, node)
    assert(node and node.p.actions and node.p.actions.click, "Expected an actionable value")
    local act, value = string.match(node.p.actions.click, "^([^=]+)=(.*)$")
    assert(metadata.action(state, act or node.p.actions.click, value, record, cx))
end
`;

function run(cases) {
    const temporary = mkdtempSync(join(tmpdir(), "context-metadata-"));
    try {
        const script = join(temporary, "main.luau");
        writeFileSync(script, `${prelude}\nlocal metadata = (function()\n${source}\nend)()\n${cases}`);
        const result = spawnSync(process.env.LUAU_BIN || "luau", [script], { encoding: "utf8", timeout: 5000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
}

test("clicking ID, parent, relative path and source details copies exact values without opening records", () => run(String.raw`
local state = metadata.new()
local tree = metadata.view(state, record, records, "/repo/")
for _, case in { { "id", record.id }, { "parent", "parent-α" }, { "path", "tracker/tickets/a file 😀.md" } } do
    local before = #copies
    click(metadata, state, button(tree, case[1]))
    assert(#copies == before + 1 and copies[#copies] == case[2], "Copy must preserve the exact " .. case[1] .. " value")
    assert(not state.searching and state.items[state.selected].property.name == case[1])
    assert(#nodes(button(tree, case[1]), function(n) return n.p.href ~= nil end) == 0, "Copy must not route to a file")
end
assert(not button(tree, "source-details"), "Source details start collapsed")
metadata.action(state, "meta-source", nil, record, cx)
tree = metadata.view(state, record, records, "/repo")
click(metadata, state, button(tree, "source-details"))
assert(copies[#copies] == record.path, "Source details copy the absolute path")
metadata.key(state, { name = "enter" }, record, cx)
assert(copies[#copies] == record.path, "Enter copies the selected full path")
click(metadata, state, button(tree, "parent"))
local before = #copies
assert(metadata.key(state, { name = "enter" }, record, cx))
assert(#copies == before + 1 and copies[#copies] == "parent-α", "Enter copies a resolved parent, not navigation")
metadata.action(state, "meta-copy-source", nil, record, cx)
assert(copies[#copies] == record.metadata.source, "Frontmatter copy preserves comments and delimiters")
assert(#toasts >= 6, "Copy gives visible feedback")
`));

test("compact rows keep full long values and expose schema, header fields, nested values and empty search recovery", () => run(String.raw`
local long = string.rep("long-😀-value/", 40)
record.metadata.properties[1].text, record.metadata.properties[1].copy = long, long
local nested = property("blocked_by", "1 items", "blockers", { property("[1]", "task-before", "blockers/0") })
nested.kind = "array"
table.insert(record.metadata.properties, nested)
local state = metadata.new()
local tree = metadata.view(state, record, records, "/repo")
assert(button(tree, "id").p.text == long, "Long IDs must wrap in full, never truncate")
assert(#role(tree, "context.meta-type") == 0, "Types are not repeated by default")
for _, item in state.items do assert(item.property.name ~= "title" and item.property.name ~= "work_status" and item.property.name ~= "schemaVersion") end
metadata.action(state, "meta-technical", nil, record, cx)
tree = metadata.view(state, record, records, "/repo")
local schema = false
for _, item in state.items do if item.property.name == "schemaVersion" then schema = true end end
assert(schema, "Technical disclosure exposes schema")
metadata.action(state, "meta-raw", nil, record, cx)
tree = metadata.view(state, record, records, "/repo")
assert(#role(tree, "context.meta-type") == #state.items, "Raw inspection exposes names and types")
metadata.action(state, "meta-toggle", "blockers", record, cx)
tree = metadata.view(state, record, records, "/repo")
local child = false
for _, item in state.items do if item.property.key == "blockers/0" then child = true end end
assert(child, "Nested metadata remains expandable")
state.query = "schema"
state.expanded["$technical"] = false
tree = metadata.view(state, record, records, "/repo")
assert(#state.items == 1 and state.items[1].property.name == "schemaVersion", "Search finds collapsed schema")
state.query = "Do the work"
metadata.view(state, record, records, "/repo")
assert(#state.items == 1 and state.items[1].property.name == "title", "Search still finds the header title")
state.query = "no-such-value"
tree = metadata.view(state, record, records, "/repo")
assert(#state.items == 0)
local clear = nodes(tree, function(n) return n.p.actions and n.p.actions.click == "meta-clear" end)[1]
click(metadata, state, clear)
assert(state.query == "" and state.cursor == 0 and state.searching, "Clear filter restores the inspector")
`));

test("paths outside the alignment root and absent root preserve the full path when copied", () => run(String.raw`
for _, root in { "/different", "/rep" } do
    local state = metadata.new()
    local tree = metadata.view(state, record, records, root)
    click(metadata, state, button(tree, "path"))
    assert(copies[#copies] == record.path, "Never remove a nonmatching path prefix")
end
local state = metadata.new()
local tree = metadata.view(state, record, records, nil)
click(metadata, state, button(tree, "path"))
assert(copies[#copies] == record.path)
`));
