import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const directory = dirname(fileURLToPath(import.meta.url));

test("facet decorations exclude separators only when another prefix follows, preserving text and cursor", () => {
    const temporary = mkdtempSync(join(tmpdir(), "context-filter-view-"));
    const filter = readFileSync(join(directory, "filter.luau"), "utf8");
    const host = readFileSync(join(directory, "host.luau"), "utf8");
    const script = String.raw`
local ui = {}
function ui.node(kind, props, children) return { k = kind, p = props or {}, c = children or {} } end
function ui.text(text) return ui.node("text", { text = text }) end
function ui.span(text, style) return { t = text, s = style } end
local explorer
local tern = { ui = ui, json = { null = {} }, block = { define = function(_, definition) explorer = definition end } }
local modules = {}
modules["./filter"] = (function()
${filter}
end)()
local function require(path) return modules[path] or {} end
(function()
${host}
end)()
local function find(tree)
    if tree.p.role == "context.filter" then return tree.p end
    for _, child in tree.c do
        local found = find(child)
        if found then return found end
    end
    return nil
end
local function check(text, expected, cursor)
    local state = { query = text, cursor = #text, records = {}, selected = "", closed = {},
        searching = true, dismissCompletion = true, cols = 120, rows = 40, loading = false }
    local props = assert(find(explorer.view(state, { frame = function() end }).main))
    assert(props.text == text and state.query == text, "Search text changed")
    assert(props.cursor == cursor, "Cursor moved")
    assert(#props.decor == #expected, "Unexpected decoration count: " .. text)
    for index, range in expected do
        local actual = props.decor[index]
        assert(actual.from == range[1] and actual.to == range[2] and actual.s == range[3],
            "Wrong decoration " .. index .. " for " .. text .. ": " .. actual.from .. ".." .. actual.to)
    end
end
check("status: open", { {0, 7, "code accent"}, {7, 12, "code"} }, 12)
check("status: open ", { {0, 7, "code accent"}, {7, 13, "code"} }, 13)
check("status: open parent: artifact-share", {
    {0, 7, "code accent"}, {7, 12, "code"}, {13, 20, "code accent"}, {20, 35, "code"},
}, 35)
check("status: open  parent:", {
    {0, 7, "code accent"}, {7, 12, "code"}, {14, 21, "code accent"},
}, 21)
check("status: open par", { {0, 7, "code accent"}, {7, 16, "code"} }, 16)
check('title: "Portable 😀 context" parent: artifact-share status: open', {
    {0, 6, "code accent"}, {6, 28, "code"}, {29, 36, "code accent"}, {36, 51, "code"},
    {52, 59, "code accent"}, {59, 64, "code"},
}, 64)
check('title: "status: open" parent: nav', {
    {0, 6, "code accent"}, {6, 21, "code"}, {22, 29, "code accent"}, {29, 33, "code"},
}, 33)
check("task: status: open", {
    {0, 5, "code accent"}, {6, 13, "code accent"}, {13, 18, "code"},
}, 18)
check("status: parent:", { {0, 7, "code accent"}, {8, 15, "code accent"} }, 15)
print("Facet separators, unfinished prefixes, quoted values, Unicode, and cursor checks passed")
`;
    try {
        const path = join(temporary, "filter-view.luau");
        writeFileSync(path, script);
        const result = spawnSync("luau", [path], { encoding: "utf8" });
        assert.equal(result.status, 0, result.stdout + result.stderr);
    } finally {
        rmSync(temporary, { recursive: true, force: true });
    }
});
