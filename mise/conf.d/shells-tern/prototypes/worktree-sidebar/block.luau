--!strict
-- Native views for the host blocks. Launcher input still changes host-owned state.
local count = 0
local previous: any = nil

local function disabled(ui: PaneUI, key: string, value: boolean)
    if value then ui.attr(key, "disabled", "true") else ui.unset(key, "disabled") end
end

local function update(ui: PaneUI, data: any)
    if data.kind == "worker" then
        ui.text("requests", "Runs Git for the worktree sidebar on this host. Requests: " .. data.requests)
        return
    end
    local config = data.config
    ui.text("source", config.source or "Loading repository…")
    ui.field("search", data.query)
    local shown = math.min(#data.choices, 100)
    for i = 1, shown do
        local key, choice = "choice" .. i, data.choices[i]
        if i > count then
            ui.el(key, "choices", "button")
            ui.classes(key, "wt-select wt-choice")
            ui.el(key .. "name", key, "span")
            ui.el(key .. "detail", key, "span")
            ui.classes(key .. "detail", "wt-action-notice")
            ui.bind(key, "click")
        end
        ui.text(key .. "name", (if choice.kind == "create" then "Create " else "") .. choice.name)
        ui.text(key .. "detail", choice.detail or "")
        ui.attr(key, "aria-pressed", tostring(i == data.selected))
        disabled(ui, key, config.busy == true)
    end
    for i = shown + 1, count do ui.remove("choice" .. i) end
    count = shown
    ui.text("empty", if shown == 0 then "No matching worktrees" else "")
    ui.text("notice", if config.busy then "Loading or working…" else config.notice or "")
    local selected = data.choices[data.selected]
    ui.text("base-note", if data.confirm and selected then "Create " .. selected.name .. " from " .. data.base .. "?" else "Base: " .. data.base)
    ui.text("accept", if config.retry then "Retry opening session" elseif data.confirm then "Create worktree and session"
        elseif selected and selected.kind == "create" then "Review creation" else "Open selected")
    disabled(ui, "search", config.busy == true)
    disabled(ui, "base", config.busy == true or config.existingOnly == true)
    disabled(ui, "browse", config.busy == true or config.browse == false)
    disabled(ui, "cancel", config.busy == true and not config.loading)
    disabled(ui, "accept", config.busy == true or (selected == nil and not config.retry))
    if shown > 0 and previous and previous.selected ~= data.selected then ui.scroll_into_view("choice" .. data.selected, "nearest") end
    previous = data
end

return {
    mount = function(ui: PaneUI, data: any)
        if data.kind == "worker" then
            ui.el("worker", "", "section")
            ui.el("title", "worker", "p"); ui.text("title", "Worktree Git agent")
            ui.el("requests", "worker", "p")
            update(ui, data)
            return
        end
        ui.el("launcher", "", "section"); ui.classes("launcher", "wt-launcher")
        ui.attr("launcher", "aria-label", "Worktree launcher")
        ui.el("source", "launcher", "p")
        ui.el("search", "launcher", "input")
        ui.attr("search", "aria-label", "Search worktrees or branches")
        ui.attr("search", "placeholder", "Search worktrees or branches")
        ui.bind("search", "input")
        ui.el("choices", "launcher", "div"); ui.classes("choices", "wt-choices")
        ui.attr("choices", "aria-label", "Worktrees and branches")
        ui.el("empty", "launcher", "p")
        ui.el("notice", "launcher", "p"); ui.attr("notice", "role", "status")
        ui.el("base-note", "launcher", "p")
        ui.el("controls", "launcher", "div"); ui.classes("controls", "wt-controls")
        for _, spec in { { "base", "Change base" }, { "browse", "Browse in Git block" }, { "cancel", "Cancel" }, { "accept", "Open selected" } } do
            ui.el(spec[1], "controls", "button"); ui.text(spec[1], spec[2]); ui.bind(spec[1], "click")
        end
        ui.el("hint", "launcher", "p")
        ui.text("hint", "↑ ↓ Select · Enter Open / Confirm · Ctrl+G Git · Esc Cancel")
        local shortcuts: { [string]: string } = { up = "prev", down = "next", enter = "accept", escape = "cancel", ["ctrl+g"] = "browse" }
        for chord, action in shortcuts do
            ui.shortcut("launcher", chord, action)
        end
        update(ui, data)
        ui.focus("search")
    end,
    update = update,
    event = function(ui: PaneUI, ev: PaneEvent)
        if ev.key == "search" and ev.ev == "input" then ui.send("main", "action", "query=" .. ev.value)
        elseif ev.ev == "shortcut" then ui.send("main", "action", ev.value)
        elseif ev.ev == "click" then
            local index = string.match(ev.key, "^choice(%d+)$")
            if index then ui.send("main", "action", "choose=" .. index)
            elseif ev.key == "base" or ev.key == "browse" or ev.key == "cancel" or ev.key == "accept" then ui.send("main", "action", ev.key) end
        end
    end,
}
