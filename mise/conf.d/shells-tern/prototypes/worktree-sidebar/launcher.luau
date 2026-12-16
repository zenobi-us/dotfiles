--!strict
local model = require("./launcher-model")
local ui = tern.ui

type State = { token: string, query: string, selected: number, config: any, confirm: boolean, base: string }
local function send(state: State, cx: BlockCx, act: string, value: any?)
    cx:open("worktree-launcher://" .. state.token .. "/" .. act .. "/" .. model.encode(tern.json.encode(value or {})))
end
local function rows(state: State): { model.Choice }
    return model.choices(state.config.checkouts or {}, state.config.branches or {}, state.query, state.config.existingOnly == true)
end
local function activate(state: State, cx: BlockCx)
    if state.config.busy then return end
    local choice = rows(state)[state.selected]
    if not choice and not state.config.retry then return end
    if choice and choice.kind == "create" and not state.confirm and not state.config.retry then state.confirm = true; return end
    send(state, cx, "choose", { query = state.query, selected = state.selected, base = state.base })
end

tern.block.define("launcher", {
    init = function(cx: BlockCx, args: { string }, _saved: any): State
        local state: State = { token = args[1] or "", query = "", selected = 1, config = { busy = true }, confirm = false, base = "@" }
        send(state, cx, "ready")
        return state
    end,
    title = function() return "Worktree launcher" end,
    view = function(state: State)
        local items: { Node } = {}
        local choices = rows(state)
        local selected = choices[state.selected]
        for i = 1, math.min(#choices, 100) do
            local choice = choices[i]
            table.insert(items, ui.node("item", { key = tostring(i), label = (if choice.kind == "create" then "Create " else "") .. choice.name,
                detail = choice.detail, icon = if choice.kind == "open" then "tree" else "branch", actions = { click = "choose=" .. i } }))
        end
        return { main = ui.col({
            ui.node("el", { key = "body", tag = "div", class = "wt-launcher" }, {
                ui.text(state.config.source or "Loading repository…"),
                ui.node("input", { key = "search", text = state.query,
                    placeholder = "Search worktrees or branches", aria = "Search worktrees or branches" }),
                ui.node("list", { key = "results", selected = "main.body.results." .. state.selected, empty = "No matching worktrees" }, items),
                ui.text(if state.config.busy then "Loading or working…" else state.config.notice or ""),
                ui.text(if state.confirm and selected then "Create " .. selected.name .. " from " .. state.base .. "?" else "Base: " .. state.base),
                ui.row({
                    ui.button("Change base", { actions = { click = "base" }, disabled = state.config.busy or state.config.existingOnly }),
                    ui.button("Browse in Git block", { actions = { click = "browse" }, disabled = state.config.busy or state.config.browse == false }),
                    ui.button("Cancel", { actions = { click = "cancel" }, disabled = state.config.busy and not state.config.loading }),
                    ui.button(if state.config.retry then "Retry opening session" elseif state.confirm then "Create worktree and session" elseif selected and selected.kind == "create" then "Review creation" else "Open selected", { actions = { click = "accept" }, disabled = state.config.busy or (selected == nil and not state.config.retry) }),
                }),
                ui.text("↑ ↓ Select · Enter Open / Confirm · Tab Base · Ctrl+G Git · Esc Cancel"),
            }),
        }) }
    end,
    key = function(state: State, key: Key, cx: BlockCx): boolean
        if state.config.busy then
            if key.name == "escape" and state.config.loading then send(state, cx, "cancel"); return true end
            return false
        end
        if key.ctrl and key.name == "g" then send(state, cx, "browse"); return true end
        if key.name == "escape" then
            if state.confirm then state.confirm = false else send(state, cx, "cancel") end
        elseif key.name == "tab" then send(state, cx, "base"); state.confirm = false
        elseif key.name == "enter" then activate(state, cx)
        elseif key.name == "up" then state.selected = math.max(1, state.selected - 1); state.confirm = false
        elseif key.name == "down" then state.selected = math.max(1, math.min(#rows(state), 100, state.selected + 1)); state.confirm = false
        elseif key.name == "backspace" then
            local at = utf8.offset(state.query, -1)
            state.query = if at then string.sub(state.query, 1, at - 1) else ""
            state.selected = 1
            state.confirm = false
        elseif key.text and not key.ctrl and not key.meta and not key.alt then
            local text = string.gsub(key.text, "[%c]", "")
            state.query ..= text; state.selected = 1
            state.confirm = false
        else return false end
        return true
    end,
    event = function(state: State, ev: UiEvent, cx: BlockCx)
        if ev.ev ~= "action" then return end
        if ev.act == "configure" and ev.value then
            state.config = tern.json.decode(ev.value)
            if state.config.base then state.base = state.config.base end
        elseif ev.act == "cancel" and state.config.loading then send(state, cx, "cancel")
        elseif not state.config.busy then
            if ev.act == "cancel" or ev.act == "browse" then send(state, cx, ev.act)
            elseif ev.act == "base" then send(state, cx, "base"); state.confirm = false
            elseif ev.act == "accept" then activate(state, cx)
            elseif ev.act == "choose" and ev.value then state.selected = tonumber(ev.value) or 1; state.confirm = false; activate(state, cx) end
        end
    end,
})

-- host.luau requires this module, and Luau's require needs exactly one return value.
return {}
