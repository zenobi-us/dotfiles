--!strict
-- Parked native UI blocks do not receive session:event. Pane input reaches their host key handler.
-- A frame starts with a character that Git branch names cannot contain and ends with Enter.
export type Message = { act: string, data: any }
local PREFIX = "~worktree:"

local function send(api: typeof(tern), cx: WindowCx, pane: number, kind: string, act: string, data: any)
    local info = cx.session:pane(pane)
    assert(info and info.block == kind, "The host block is no longer available")
    cx:run(pane, PREFIX .. api.json.encode({ act = act, data = data }) .. "\r")
end

local function receive(api: typeof(tern), buffer: { string }, key: Key): (Message?, boolean)
    if #buffer == 0 and string.sub(key.text or "", 1, 1) ~= "~" then return nil, false end
    if key.name ~= "enter" then
        if key.text then table.insert(buffer, key.text) end
        return nil, true
    end
    local text = table.concat(buffer)
    table.clear(buffer)
    if string.sub(text, 1, #PREFIX) ~= PREFIX then return nil, true end
    local ok, message = pcall(api.json.decode, string.sub(text, #PREFIX + 1))
    if not ok or type(message) ~= "table" or type(message.act) ~= "string" then return nil, true end
    return message, true
end

return { send = send, receive = receive }
