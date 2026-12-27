--!strict
export type Relation = { id: string, key: string?, issue: string? }
export type Relationship = { kind: string, name: string, ref: string? }
export type Property = { key: string, name: string, kind: string, text: string, copy: string, children: { Property } }
export type Metadata = { source: string, properties: { Property } }
export type Record = { key: string, id: string, kind: string, title: string, status: string, store: string, path: string, parent: string?, sequence: number?, relationships: { Relationship }, preview: string?, previewCwd: string?, metadata: Metadata?, members: { string }, blockedBy: { Relation }, blocks: { Relation } }
export type Route = { adapter: string, store: string?, inherits: string? }
export type Context = { slug: string, origin: string, mode: string, storage: string, routeSource: string?, repositoryRoot: string, alignmentRoot: string, sharedRoot: string, routes: { [string]: Route }, layout: { [string]: string }?, source: string?, instructions: string? }
export type Snapshot = { database: string, slug: string, context: Context, records: { Record }, warnings: { string } }

local children: { [number]: Child } = {}

local function running(pane: number): boolean
	for _, item in tern.pane.list() do
		if item.pane == pane then return true end
	end
	return false
end

local function stop(pane: number)
	local child = children[pane]
	if child then
		children[pane] = nil
		child:close_stdin()
		child:kill()
	end
end

local function start(cx: BlockCx, onSnapshot: (Snapshot) -> (), onError: (string) -> (), onPreview: (string, string, string, Metadata) -> ())
	stop(cx.pane)
	local stderr = ""
	local child: Child
	local options: SpawnOptions = {
		cwd = cx.cwd,
		stdout = function(line: string, _cx: WindowCx?)
			if children[cx.pane] ~= child or not running(cx.pane) then return end
			local ok, message = pcall(tern.json.decode, line)
			if not ok then onError("Invalid context database response: " .. tostring(message)); return end
			if message.error then onError(message.error)
			elseif message.preview then onPreview(message.preview.key, message.preview.text, message.preview.cwd, message.preview.metadata)
			else onSnapshot(message) end
		end,
		stderr = function(text: string, _cx: WindowCx?)
			stderr = string.sub(stderr .. text .. "\n", -8192)
		end,
		exit = function(result: SpawnExit, _cx: WindowCx?)
			if children[cx.pane] ~= child then return end
			children[cx.pane] = nil
			if running(cx.pane) then
				onError("Context database watcher exited " .. tostring(result.status) .. ". " .. stderr)
			end
		end,
	}
	local ok, result = pcall(tern.process.spawn, {
		"mise", "exec", "bun@1.4.4", "github:harehare/mq-db@0.4.2", "--", "bun",
		tern.plugin.dir .. "/data.ts", "watch", cx.cwd or tern.plugin.dir,
	}, options)
	if not ok then onError(tostring(result)); return end
	child = result
	children[cx.pane] = child
	local function check()
		if children[cx.pane] ~= child then return end
		if not running(cx.pane) then stop(cx.pane); return end
		tern.timer(1000, check)
	end
	tern.timer(1000, check)
end

local function preview(pane: number, key: string): boolean
	local child = children[pane]
	if not child then return false end
	local ok = pcall(function() child:write(tern.json.encode({ preview = key }) .. "\n") end)
	return ok
end

tern.on("unload", function()
	for pane in children do stop(pane) end
end)

return { start = start, preview = preview }
