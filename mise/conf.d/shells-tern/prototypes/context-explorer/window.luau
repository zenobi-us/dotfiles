--!strict
tern.command({
	id = "open",
	title = "Open Context Explorer Prototype",
	icon = "tree",
	run = function(cx)
		cx:new_block("context-explorer-prototype.explorer", {}, "tab")
	end,
})
