--!strict
local tree = require("./rail-tree")
local owned = { [10] = true, [11] = true }
local cases = 0
local function expect(actual: number?, expected: number?)
    assert(actual == expected, "Expected " .. tostring(expected) .. ", got " .. tostring(actual))
    cases += 1
end
expect(tree.content(nil, owned), nil)
expect(tree.content({ pane = 10 }, owned), nil)
expect(tree.content({ pane = 20 }, owned), 20)
local root: tree.Tree = { split = "right", ratio = 0.22, { pane = 10 }, {
    split = "down", ratio = 0.5, { pane = 20 }, { pane = 21 },
} }
expect(tree.content(root, owned), 20)
expect(tree.content({ split = "right", ratio = 0.5, { pane = 10 }, { pane = 11 } }, owned), nil)
expect(tree.share(root, 10), 0.22)
expect(tree.share(root, 99), nil)
expect(tree.share(root, 20), 0.78)
expect(tree.share({ split = "right", ratio = 0.75, { pane = 20 }, { pane = 10 } }, 10), 0.25)
expect(tree.share({ split = "down", ratio = 0.5, { pane = 10 }, { pane = 20 } }, 10), nil)
expect(tree.share({ split = "down", ratio = 0.5, root, { pane = 30 } }, 10), 0.22)
local stacked: tree.Tree = {
    split = "right", ratio = 0.69,
    { split = "down", ratio = 0.5, { pane = 10 }, { pane = 11 } },
    { pane = 20 },
}
expect(tree.share(stacked, 10), 0.69)
expect(tree.share(stacked, 11), 0.69)
expect(tree.share(stacked, 20), 1 - 0.69)
expect(tree.share(stacked, 99), nil)
expect(tree.share({ split = "down", ratio = 0.5, stacked, { pane = 30 } }, 10), 0.69)
expect(tree.share({
    split = "right", ratio = 0.69,
    { split = "right", ratio = 0.25, { pane = 10 }, { pane = 11 } },
    { pane = 20 },
}, 10), 0.25)
print("Passed " .. cases .. " sidebar tree cases")
