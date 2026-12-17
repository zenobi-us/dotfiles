--!strict
local model = require("./launcher-model")
local messages = require("./host-messages")

type State = { token: string, query: string, selected: number, config: any, confirm: boolean, base: string, inbox: { string } }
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
        local state: State = { token = args[1] or "", query = "", selected = 1, config = { busy = true }, confirm = false, base = "@", inbox = {} }
        send(state, cx, "ready")
        return state
    end,
    title = function() return "Worktree launcher" end,
    model = function(state: State)
        return { kind = "launcher", query = state.query, selected = state.selected, config = state.config,
            confirm = state.confirm, base = state.base, choices = tern.json.array(rows(state)) }
    end,
    key = function(state: State, key: Key, cx: BlockCx): boolean
        local message, consumed = messages.receive(tern, state.inbox, key)
        if consumed then
            if message and message.act == "configure" then
                state.config = message.data
                if state.config.base then state.base = state.config.base end
                return true
            end
            return false
        end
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
        local act, value = ev.act, ev.value
        if not act and type(value) == "string" then
            local name, argument = string.match(value, "^([^=]+)=(.*)$")
            act, value = name or value, argument
        end
        if act == "cancel" and state.config.loading then send(state, cx, "cancel")
        elseif not state.config.busy then
            if act == "cancel" then
                if state.confirm then state.confirm = false else send(state, cx, "cancel") end
            elseif act == "browse" then send(state, cx, "browse")
            elseif act == "base" then send(state, cx, "base"); state.confirm = false
            elseif act == "accept" then activate(state, cx)
            elseif act == "query" and type(value) == "string" then
                state.query = string.gsub(value, "[%c]", ""); state.selected, state.confirm = 1, false
            elseif act == "prev" then state.selected = math.max(1, state.selected - 1); state.confirm = false
            elseif act == "next" then state.selected = math.max(1, math.min(#rows(state), 100, state.selected + 1)); state.confirm = false
            elseif act == "choose" and value then state.selected = tonumber(value) or 1; state.confirm = false; activate(state, cx) end
        end
    end,
})

-- host.luau requires this module, and Luau's require needs exactly one return value.
return {}
