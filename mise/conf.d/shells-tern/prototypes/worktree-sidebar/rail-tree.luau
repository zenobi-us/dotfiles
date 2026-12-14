--!strict
export type Tree = { pane: number?, split: ("right" | "down")?, ratio: number?, [number]: Tree }

local function content(tree: Tree?, owned: { [number]: boolean }): number?
    if not tree then return nil end
    if tree.pane then return if owned[tree.pane] then nil else tree.pane end
    return content(tree[1], owned) or content(tree[2], owned)
end

local function findShare(tree: Tree?, pane: number): (boolean, number?)
    if not tree then return false, nil end
    if tree.pane then return tree.pane == pane, nil end
    local found, width = findShare(tree[1], pane)
    if found then
        if width == nil and tree.split == "right" then width = tree.ratio end
        return true, width
    end
    found, width = findShare(tree[2], pane)
    if found and width == nil and tree.split == "right" and tree.ratio then
        width = 1 - tree.ratio
    end
    return found, width
end

local function share(tree: Tree?, pane: number): number?
    local _, width = findShare(tree, pane)
    return width
end

return { content = content, share = share }
