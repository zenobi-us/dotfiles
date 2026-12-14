--!strict
type Identity = { cwd: string, slug: string? }
local identities: { [number]: Identity } = {}
local floating: { [string]: number } = {}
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
	local pane = if floating[slug] then cx.session:pane(floating[slug]) else nil
	if not pane or pane.block ~= explorerKind or not (pane.floating or pane.parked) then
		pane = nil
		floating[slug] = nil
		local localPanes: { number } = {}
		for _, host in cx.hosts:list() do
			if host.kind == "local" then localPanes = host.panes; break end
		end
		for _, candidate in cx.session:panes() do
			if candidate.block == explorerKind and table.find(localPanes, candidate.pane)
				and (candidate.title == "Context / " .. slug or candidate.cwd == identity.cwd)
				and (candidate.floating or candidate.parked) then
				pane = candidate
				floating[slug] = candidate.pane
				break
			end
		end
	end
	if pane and pane.floating and pane.tab == source.tab then
		local hidden, error = cx.layout:park(pane.pane)
		if not hidden then cx:toast("error", "Could not hide Context Explorer.", error) end
		return
	end
	local target = source.pane
	if source.floating and source.tab then
		local layout = cx.session:layout(source.tab)
		if layout then
			for _, card in layout.floats do
				if card.pane == source.pane then target = card.over; break end
			end
		end
	end
	local id = if pane then pane.pane else cx:new_block(explorerKind, {}, "beside", { target = target })
	if not id then
		cx:toast("error", "Context Explorer is unavailable on this host.")
		return
	end
	local shown, error = cx.layout:float(id, target, "tr")
	if shown then
		floating[slug] = id
		cx.layout:focus(id)
	else
		if not pane then cx.layout:close(id) end
		cx:toast("error", "Could not float Context Explorer.", error)
	end
end

tern.chrome.widget("repository", {
	name = "Context repository",
	description = "Focused repository ID; click to show or hide floating Context Explorer.",
	icon = "branch",
	render = function(pane)
		if not pane then return nil end
		local identity = identities[pane.pane]
		if not identity or identity.cwd ~= pane.cwd or not identity.slug then return nil end
		return { text = identity.slug, title = "Show/hide Context Explorer", command = "plugin.context-explorer-prototype.toggle" }
	end,
})

tern.on("focus", function(_ev, cx) resolveFocused(cx) end)
tern.on("cwd", function(ev, cx)
	identities[ev.pane] = nil
	resolveFocused(cx)
end)
tern.on("command_finished", function(ev, cx)
	if ev.pane ~= cx.session:focused() then return end
	identities[ev.pane] = nil
	resolveFocused(cx)
end)
tern.on("pane_closed", function(ev)
	identities[ev.pane] = nil
	for slug, id in floating do if id == ev.pane then floating[slug] = nil end end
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
