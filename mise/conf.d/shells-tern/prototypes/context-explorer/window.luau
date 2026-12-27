--!strict
type Identity = { cwd: string, slug: string? }
local identities: { [number]: Identity } = {}
local explorers: { [string]: number } = {}
local explorerKind = "context-explorer-prototype.explorer"

local function resolveFocused(cx: WindowCx)
	local id = cx.session:focused()
	local pane = if id then cx.session:pane(id) else nil
	if not id or not pane then return end
	local cwd = pane.cwd or ""
	local cached = identities[id]
	if cached and cached.cwd == cwd then return end
	local identity: Identity = { cwd = cwd }
	identities[id] = identity
	tern.chrome.refresh()
	if cwd == "" or tern.runtime.os == "ios" then return end
	local localPane = false
	for _, host in cx.hosts:list() do
		if host.kind == "local" and table.find(host.panes, id) then localPane = true; break end
	end
	if not localPane then return end
	local ok, error = pcall(function()
		tern.process.run({
			"mise", "exec", "bun@1.4.4", "--", "bun",
			tern.plugin.dir .. "/data.ts", "identity", cwd,
		}, { cwd = cwd, timeout_ms = 5000 }, function(result: ProcessResult)
			if identities[id] ~= identity then return end
			if result.status ~= 0 then
				tern.log.warn("Repository widget: " .. result.stderr)
				return
			end
			local decoded, value = pcall(tern.json.decode, result.stdout)
			if not decoded then
				tern.log.warn("Repository widget received invalid identity JSON.")
				return
			end
			if type(value) == "table" and type(value.slug) == "string" then identity.slug = value.slug end
			tern.chrome.refresh()
		end)
		return true
	end)
	if not ok then tern.log.warn("Repository widget: " .. tostring(error)) end
end

local function toggleExplorer(cx: WindowCx)
	local focused = cx.session:focused()
	local source = if focused then cx.session:pane(focused) else nil
	local identity = if focused then identities[focused] else nil
	if not source or not identity or identity.cwd ~= source.cwd or not identity.slug then
		cx:toast("info", "Focus a repository before opening Context Explorer.")
		return
	end
	local slug = identity.slug
	local pane = if explorers[slug] then cx.session:pane(explorers[slug]) else nil
	if not pane or pane.block ~= explorerKind then
		pane = nil
		explorers[slug] = nil
		local localPanes: { number } = {}
		for _, host in cx.hosts:list() do
			if host.kind == "local" then localPanes = host.panes; break end
		end
		for _, candidate in cx.session:panes() do
			if candidate.block == explorerKind and table.find(localPanes, candidate.pane)
				and (candidate.title == "Context / " .. slug or candidate.cwd == identity.cwd) then
				pane = candidate
				explorers[slug] = candidate.pane
				break
			end
		end
	end
	if pane and not pane.floating and not pane.parked and pane.tab == source.tab then
		local hidden, error = cx.layout:park(pane.pane)
		if not hidden then cx:toast("error", "Could not hide Context Explorer.", error) end
		return
	end
	local target = source.pane
	if source.tab then
		local layout = cx.session:layout(source.tab)
		if layout then
			local anchor = layout.root
			while not anchor.pane do anchor = anchor[1] end
			target = anchor.pane :: number
		end
	end
	if pane then
		local shown, error
		if pane.floating then
			shown, error = cx.layout:dock(pane.pane, target, "left")
		else
			shown = cx.layout:move(pane.pane, target, "left")
		end
		if not shown then
			cx:toast("error", "Could not show Context Explorer.", error)
			return
		end
		cx.layout:focus(pane.pane)
	else
		local id = cx:new_block(explorerKind, {}, "beside", { target = target, dir = "left", ratio = 0.25 })
		if not id then
			cx:toast("error", "Context Explorer is unavailable on this host.")
			return
		end
		explorers[slug] = id
	end
end

tern.chrome.widget("repository", {
	name = "Context repository",
	description = "Focused repository ID; click to show or hide Context Explorer.",
	icon = "branch",
	render = function(pane)
		if not pane then return nil end
		local identity = identities[pane.pane]
		if not identity or identity.cwd ~= pane.cwd or not identity.slug then return nil end
		return { text = identity.slug, title = "Show/hide Context Explorer", command = "plugin.context-explorer-prototype.toggle" }
	end,
})

tern.on("focus", function(...: any)
	local _ev: FocusEvent, cx: WindowCx = ...
	resolveFocused(cx)
end)
tern.on("cwd", function(...: any)
	local ev: CwdEvent, cx: WindowCx = ...
	identities[ev.pane] = nil
	resolveFocused(cx)
end)
tern.on("command_finished", function(...: any)
	local ev: CommandFinishedEvent, cx: WindowCx = ...
	if ev.pane ~= cx.session:focused() then return end
	identities[ev.pane] = nil
	resolveFocused(cx)
end)
tern.on("pane_closed", function(...: any)
	local ev: { pane: number } = ...
	identities[ev.pane] = nil
	for slug, id in explorers do if id == ev.pane then explorers[slug] = nil end end
end)
tern.timer(0, function(cx) if cx then resolveFocused(cx) end end)

tern.command({
	id = "open",
	title = "Open Context Explorer Prototype",
	icon = "tree",
	run = function(cx)
		cx:new_block("context-explorer-prototype.explorer", {}, "tab")
	end,
})

tern.command({
	id = "toggle",
	title = "Toggle Context Explorer",
	icon = "tree",
	run = toggleExplorer,
})
