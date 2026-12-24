-- Type definitions for the `tern` module of Tern plugins (luau-lsp definition file).
-- `tern plugin types DIR` writes this file into DIR; add its path to the
-- `luau-lsp.types.definitionFiles` setting so `host.luau` and `window.luau` type-check.
-- Members only one context has say `host only` or `window only` in their docs.
--
-- Budgets: every call into a plugin may run 2 s of Lua in the host half, 50 ms in the
-- window half and 4 ms in chrome formatters and `available`; native calls (the `cx` API,
-- `tern.fs`, `tern.kv`, starting a process, `require`'s compile) don't count, but a call
-- may take at most ten budgets of wall time with them. A call past either raises
-- `tern: <hook> exceeded <n> ms` and pauses that hook (every timer callback, say): 5 s, doubling
-- for each trip within 10 min of the last pause's end, up to 5 min; due timer, process and fetch
-- callbacks wait for the pause to end. Window halves hear `tern.on("budget")` as hooks pause and
-- resume. A native call that never returns hangs its thread: in the window half, the window.

--- API supplied to a pure pane UI program. Keys are per instance; "" is its mount root.
--- All callbacks are discrete, not animation/scroll callbacks. A browser receives the same
--- native operations from a connection-private UI VM. No I/O, clock or process APIs exist;
--- `require(name)` loads only its `[ui.<name>]` entry's `modules` (by file stem, once per instance;
--- a cycle or a failing module faults only this instance) and `tern.i18n.t(key, args)` reads only
--- the entry's own `locales`, else the package's `ui.*` messages.
export type PaneUI = {
	el: (key:string, parent:string, tag:string)->(),
	text: (key:string,value:string)->(),
	attr: (key:string,name:string,value:string)->(),
	classes: (key:string,classes:string)->(),
	field: (key:string,value:string)->(),
	--- Coalesce input notifications; editing, composition and undo always remain local.
	debounce: (key:string,milliseconds:number)->(),
	--- Forward a native event as `event(ui, ev)`. `contextmenu` is a secondary press (⌃-click, a
	--- touch long press) and claims it; `keydown`/`keyup` observe without claiming and never fire
	--- while an IME composes; `wheel` and `scroll` arrive once as a burst starts and once as it
	--- settles. `pointermove` arrives at most once a frame per pointer, folding the moves between
	--- (`ev.coalesced` counts them), never while the node is hidden; a `pointerup` (bound anywhere or
	--- not) delivers the pending move first, a `pointercancel` drops it. Over a `canvas`, pointer and
	--- wheel events carry the hit region under the pointer as `value`.
	bind: (key:string,event:"click"|"dblclick"|"contextmenu"|"pointerdown"|"pointerup"|"pointermove"
		|"pointercancel"|"pointerenter"|"pointerleave"|"wheel"|"scroll"|"focus"|"blur"|"focusin"
		|"focusout"|"keydown"|"keyup"|"input"|"submit"|"drop"|"dismiss")->(),
	--- Claim a keymap chord (`"escape"`, `"shift+down"`, `"cmd+a"`) while focus is inside the node; it
	--- arrives as `{ev="shortcut", value=action}`. In a text field only chords that do not edit
	--- (escape, up/down, page up/down, an input's enter, ⌘/⌃ chords) are taken; Tab is never
	--- claimable. An empty or missing action releases the chord. A `label` (at most 128 bytes, in the
	--- user's language) also lists the action, with its keys, in the command palette and the
	--- keyboard settings, under `category` (at most 64 bytes; the plugin's name when missing), only
	--- while focus is inside the node and no inner node claims the chord; choosing it there sends the
	--- same event. Nothing is claimed outside that scope.
	shortcut: (key:string,chord:string,action:string?,opts:{label:string?,category:string?}?)->(),
	--- Move focus to the node, only when focus is already inside this instance or nowhere.
	focus: (key:string)->(),
	--- A host-drawn menu below the node, or at viewport `x`/`y` (a context menu at `ev.clientX`/`clientY`).
	--- Rows are `{id, label, keys?, disabled?, destructive?}` or `"-"`; at most 64. The first enabled row
	--- (or `select`) takes focus; ↑↓ Home End move, Return chooses, Escape or a click outside cancels. The
	--- answer is one `{ev="menu", key=key, value=id}`, `value` `""` when cancelled. One popup at a time.
	menu: (key:string,rows:{{id:string,label:string,keys:string?,disabled:boolean?,destructive:boolean?} | string},
		opts:{x:number?,y:number?,select:string?}?)->(),
	--- A host-drawn modal alert; answers `{ev="confirm", key=key, value="confirm"|"cancel"}` once. `default`
	--- picks the button focused first and answering Return (`"confirm"` unless `"cancel"`); Escape cancels.
	confirm: (key:string,opts:{title:string,message:string?,confirm:string,cancel:string?,
		destructive:boolean?,default:("confirm"|"cancel")?})->(),
	--- Layout motion: `flip` ms (spring, `bounce` in (-1, 1)) animates later moves and resizes;
	--- `exit` ms fades the node out when it is removed. Zero turns either off; at most 2000.
	motion: (key:string,opts:{flip:number?,bounce:number?,exit:number?}?)->(),
	--- Call `fn(ui)` once after `ms` (`every`: repeatedly, at least 16 ms apart); with `owner`, the
	--- timer ends when that node is removed. All end with the instance. At most 64 pending.
	after: (ms:number,fn:(ui:PaneUI)->(),owner:string?)->number,
	every: (ms:number,fn:(ui:PaneUI)->(),owner:string?)->number,
	cancel: (id:number)->(),
	--- Route a user event to the pane's service. Rendering must not feed its own model updates.
	send: (key:string,event:string,value:string)->(),
	remove: (key:string)->(),
	insert: (key:string,parent:string,before:string?)->(),
	unset: (key:string,name:string)->(),
	svg: (key:string,markup:string)->(),
	scroll: (key:string,left:number,top:number)->(),
	--- Keep a scroll container at its end as content grows (`on` defaults to true). Scrolling back
	--- from the end lets go and leaves the user's place alone; reaching the end again resumes. Each
	--- change arrives once as `{ev="follow", value="1"}` (pinned) or `"0"` (scrolled back).
	follow: (key:string,on:boolean?)->(),
	--- Scroll the containers between the node and this instance's root so it shows; those outside
	--- the instance stay put.
	scroll_into_view: (key:string,align:("nearest"|"start"|"center"|"end")?)->(),
	--- Present the node in a top-layer tier. `trap`: "modal" keeps pointer, focus and Tab inside,
	--- "stage" covers only the stage, "none" traps nothing (default by tier). `focus` is a key inside
	--- the layer focused on open; focus returns to the opener when it closes.
	layer: (key:string,tier:"modal"|"sheet"|"menu"|"popover"|"tooltip"|"hidden",
		opts:{trap:("modal"|"stage"|"none")?,focus:string?}?)->(),
	--- Place a layer next to `target` (an instance key): `side` "below"|"above"|"left"|"right" (flips to fit), `gap`
	--- and `margin` px, `sizing` "fit"|"fixed"|"centered"|"menu", a focal `point` {x,y} or `rect`
	--- {x,y,w,h} in the target's box, an `offset` {x,y}, and light `dismiss` (default true).
	anchor: (key:string,target:string,opts:{side:string?,gap:number?,margin:number?,sizing:string?,
		point:{number}?,rect:{number}?,offset:{number}?,dismiss:boolean?}?)->(),
	fragment: (key:string)->(),
	--- Bind a divider between three distinct direct children: `first` and `second` panes around
	--- `grip`, side by side or stacked (`column`), the first taking `basisPoints`/10000. Dragging the
	--- grip reports `{ev="resize", value=fraction}` on release; restating the basis it started from
	--- moves it back. Changing the slots or axis needs a remount (remove and recreate the node).
	split: (key:string,first:string,grip:string,second:string,basisPoints:number,column:boolean)->(),
	--- A press arms (not one in a text field inside the node); past `threshold` px (default 4) along
	--- `axis` the node drags (class `dragging`, `--drag-x`/`--drag-y` offsets), its click is
	--- cancelled and no text gets selected. Release over a `drop`-bound zone of this instance sends
	--- that zone `drop` with value `payload.."\t"..index.."\t"..beforeKey` (index among its keyed
	--- children, or the dataset index in a virtual list; beforeKey "" = end). A zone with a
	--- `data-drop-accept` attribute takes only payloads starting with one of its space-separated
	--- prefixes. Slots run left to right for `x`, top to bottom for `y`, and for `both` as the
	--- node's siblings sit. The zone shows `drop-over`, the slot's next child `drop-before` (or the
	--- zone `drop-end`), and the scroller under the pointer autoscrolls near its edges. Escape cancels.
	drag: (key:string,payload:string,opts:{threshold:number?,axis:("both"|"x"|"y")?}?)->(),
	--- Swipe actions by direction; only directions with an action are claimed, so taps and scrolling
	--- elsewhere stay normal. The node follows natively (`swiping`, `swipe-<dir>`, `swipe-armed`,
	--- `swipe-open`; `--swipe-x`/`--swipe-y` px, `--swipe-progress` 0..1). A release past `commit`
	--- (fraction of the node, default 0.35) sends `swipe` "commit <dir> <action>"; past half a
	--- `reveal` width it rests open ("open <dir>") until a tap, a press elsewhere, a scroll or a drag
	--- back closes it ("close <dir>"); otherwise "cancel <dir>". "begin <dir>" starts each swipe.
	--- `open = false` closes an open reveal without an event; no actions removes the binding.
	swipe: (key:string,opts:{left:string?,right:string?,up:string?,down:string?,
		reveal:{left:number?,right:number?,up:number?,down:number?}?,commit:number?,open:boolean?}?)->(),
	--- Bind a virtual list (or a grid of `columns`) on an empty element to a capability view.
	--- Only rows around the viewport exist: each is a node keyed `key.."#"..rowKey` that
	--- `row(ui, list, row, rowKey, record, index)` fills when it enters or its stamp changes, and
	--- `retire(ui, list, row, rowKey)` hears leave. A nil view unbinds.
	vlist: (key:string,view:CapView?,rowHeight:number)->(),
	vgrid: (key:string,view:CapView?,rowHeight:number,columns:number)->(),
	--- Scroll item `index` (0-based) of a bound list into view.
	reveal: (key:string,index:number,align:("nearest"|"start"|"center"|"end")?)->(),
	--- Show a host glyph by name (`"chev-r"`, Tern's `"tile-zsh"`); an unknown name faults.
	icon: (key:string,name:string)->(),
	--- Retained drawing in the node's box, painted natively and hit-tested: items in paint order,
	--- `{"rect",x,y,w,h,fill=,stroke=,width=,radius=,hit=}`, `{"path",svgPathData,fill=,stroke=,width=,hit=}`,
	--- `{"text",x,baselineY,text,size=,weight=,ink=,hit=}`, `{"image",x,y,w,h,token,radius=,hit=}`
	--- (an image granted to this instance: the UI entry's declared `images` by file stem; any other
	--- token faults, nothing is ever fetched),
	--- `{"clip",x,y,w,h,items,radius=}` and `{"transform",{a,b,c,d,e,f},items}` (`x' = a·x + c·y + e`,
	--- `y' = b·x + d·y + f`, invertible), nesting at most 8 deep; inks are theme tokens (`"--accent"`),
	--- `"currentColor"` or `#hex`. Hits map through every clip and transform around an item. A click
	--- on a named `hit` region sends `hit` with its name; the region under the pointer sends `hover`
	--- as it changes (`""` over none), coalesced like `pointermove`, and shows as `data-hit` for CSS.
	canvas: (key:string,items:{{any}})->(),
	--- A native discrete slider on an empty node: `steps` are each step's text, low to high (1–1001,
	--- each and `label` at most 128 bytes), `value` the 0-based step shown. It takes the pointer (press,
	--- drag) and ←/→ Home End natively, is named by `label` and silent while `disabled`. Each step it
	--- moves to arrives as `{ev="step", value=index}`, the step a press, drag or key ended on as
	--- `{ev="change", value=index}`; restating its old step after the user moved it moves it back.
	--- Later calls update it in place; a node stays a slider until it is removed. `values` (one
	--- number per step, as text) make the track report that numeric range instead of step indices.
	slider: (key:string,opts:{label:string?,steps:{string},value:number?,disabled:boolean?,values:{string}?})->(),
	--- Native embeds accept only a token granted by the window for this pane instance,
	--- never a numeric NodeId or a token issued to another pane.
	embed: (key:string,kind:"vector"|"diagram"|"math"|"native",source:string)->(),
	--- Capabilities the host granted this instance, by name: those of its entry's `capabilities`
	--- the user approved (Settings › Plugins), leased to this mount on its own connection and
	--- revoked when it unmounts, reloads or its connection or approval changes. `git`, `files`,
	--- `db`, `session`, `settings`, `procs` and `board` read; `<name>.write` (`board`, `files`, `git`,
	--- `settings`) and `clipboard` act only inside a click, key press or submit's `event` hook.
	cap: {
		--- A host-owned view of a dataset (sort, filter… per capability).
		open: (name:string,params:any?)->CapView,
		close: (view:CapView)->(),
		--- A pure read, answered now.
		request: (name:string,op:string,args:any?)->any,
		--- An effect; the answer arrives as `reply(ui, ticket, ok, value)`.
		call: (name:string,op:string,args:any?)->number,
		--- `changed(ui, view|name, revision)` after each published change; returns the revision.
		subscribe: (target:CapView|string)->number,
		unsubscribe: (target:CapView|string)->(),
	},
}

--- Opaque handle to a host view; only this instance can use it.
export type CapView = {
	len: (self:CapView)->number,
	revision: (self:CapView)->number,
	--- Current 0-based index of a row key.
	index: (self:CapView,key:number)->number?,
}

--- `open` parameters of the window's `procs` capability (granted to window plugins and to pane UIs
--- whose manifest lists `procs`). Without `pane`, a standalone read-only view of `host`'s processes
--- (this machine's by default), sorted (`"cpu"` descending by default), folded and filtered as asked;
--- the window's one sampler of that machine runs while a handle is held and in sight, and stops once
--- the last handle is closed. With `pane`, that task-manager block's rows in its own arrangement.
--- `request("procs", "frame", {pane=})` reads the block's meters and selection. It has no calls.
export type ProcsOpen = {
	host: number?,
	pane: number?,
	sort: ("name" | "pid" | "user" | "cpu" | "memory" | "gpu" | "threads" | "disk")?,
	descending: boolean?,
	tree: boolean?,
	filter: string?,
}

--- A row record of a `procs` view, keyed by `pid`. Amounts are display text; `bars` are the CPU and
--- memory bars in whole percent; `icon` is a host glyph name for `ui.icon`.
export type ProcsRecord = {
	pid: number, icon: string, name: string, args: string, user: string,
	cpu: string, memory: string, gpu: string, threads: string, disk: string, bars: {number},
	depth: number, kids: boolean, shut: boolean, helpers: string, context: boolean,
	on: boolean, cur: boolean, own: boolean, state: "run" | "stop" | "zombie" | "rest",
}

--- Optional `nativeLeaves` field of a service model, keyed by instance-local lease tokens.
--- Inline content is literal. A resource descriptor never identifies the source.
export type NativeLeaf = { kind: "code", text: string, lang: string? }
	| { kind: "diff" | "markdown", text: string }
	| { kind: "terminal" | "web" }
export type NativeLeaves = { [string]: NativeLeaf }

--- A bound event as a pane program and its service hear it.
export type PaneEvent = {
	--- The node the binding is on.
	key: string,
	--- The bound event, `"shortcut"`, `"menu"`, `"confirm"`, or the name a `send` chose.
	ev: string,
	--- A field's text, the DOM key name (`"ArrowUp"`, `"Escape"`, `"a"`, `" "`), a shortcut's action,
	--- dropped text or a sent value.
	value: string,
	--- The innermost keyed node under the pointer or focus (`key` itself otherwise).
	target: string,
	shift: boolean,
	alt: boolean,
	--- ⌘ on a Mac, Ctrl elsewhere.
	primary: boolean,
	--- ⌃ on a Mac, Super elsewhere.
	secondary: boolean,
	button: ("primary" | "secondary" | "middle")?,
	clicks: number,
	--- CSS px from the bound node's corner.
	x: number,
	y: number,
	--- Viewport CSS px, to place a layer at the pointer.
	clientX: number,
	clientY: number,
	--- Wheel delta, or a scroll's offset.
	dx: number,
	dy: number,
	--- `scroll`: the offset (as `dx`/`dy`), the visible box and the scrolled content, in CSS px;
	--- `scrollHeight - clientHeight - scrollTop` is what is left below.
	scrollLeft: number?,
	scrollTop: number?,
	clientWidth: number?,
	clientHeight: number?,
	scrollWidth: number?,
	scrollHeight: number?,
	--- A text field's selection, as byte offsets.
	anchor: number?,
	caret: number?,
	--- Pointer events: which contact (stable while it lasts; 1 for the mouse), its device, whether it
	--- is the primary one of its kind, pressure 0–1, the moves folded into a `pointermove`, and the
	--- event's document time in ms.
	pointerId: number?,
	pointerType: ("mouse" | "pen" | "touch")?,
	isPrimary: boolean?,
	pressure: number?,
	coalesced: number?,
	time: number?,
	--- Service only: the window key of the sender, when the daemon knows it. Clients showing one window
	--- key share it (`""`, the first window's, for the Mac window, a web tab and the iPhone app alike).
	window: string?,
	--- Service only: the sender's connection, when the daemon knows it: one number per connected client
	--- (each window, web tab and iPhone app), kept across reloads of the pane, new when it reconnects.
	client: number?,
}

export type PaneProgram<M> = {
	mount:(ui:PaneUI,model:M)->(),
	update:((ui:PaneUI,model:M)->())?,
	--- Without it, every bound event goes to the service unchanged.
	event:((ui:PaneUI,ev:PaneEvent)->())?,
	unmount:((ui:PaneUI)->())?,
	--- Fill a virtual list row that entered the window or changed.
	row:((ui:PaneUI,list:string,row:string,key:number,record:any,index:number)->())?,
	--- A row left its list's window; its node and keys are gone.
	retire:((ui:PaneUI,list:string,row:string,key:number)->())?,
	--- A subscribed view or capability published a new revision.
	changed:((ui:PaneUI,target:CapView|string,revision:number)->())?,
	--- The answer to `ui.cap.call`.
	reply:((ui:PaneUI,ticket:number,ok:boolean,value:any)->())?,
}

--- `"host"` in `host.luau` (daemon side), `"window"` in `window.luau` (UI side).
export type Context = "host" | "window"

--- Level of a toast in Tern's windows.
export type ToastLevel = "success" | "info" | "warning" | "error"

--- Where a file or block opens relative to the focused pane. `"over"` takes the focused (or
--- target) pane's slot, parking that pane until the new block closes, then puts it back there.
--- `"glimpse"` shows it over the whole tab, in no split, until the next click outside it.
export type How =
	"default"
	| "beside"
	| "below"
	| "split"
	| "tab"
	| "replace"
	| "over"
	| "preview"
	| "glimpse"

--- What asked Tern to open a file.
export type Origin = "palette" | "files" | "drop" | "link" | "system" | "cli" | "carly"

--- Side of a pane to split or move toward.
export type Dir = "right" | "down" | "left" | "up"

--- The loaded plugin.
export type PluginInfo = {
	--- Manifest `id`.
	id: string,
	--- Manifest `name`.
	name: string,
	--- Absolute path of the plugin directory.
	dir: string,
	--- Absolute path of the plugin's data directory (holds `kv.json`).
	data: string,
}

--- The machine and VM the plugin runs in.
export type RuntimeInfo = {
	--- Operating system: `"macos"`, `"linux"`, `"windows"` or `"ios"`.
	os: string,
	--- True when Luau native codegen is active (false on iOS, in development builds and where unsupported).
	jit: boolean,
}

--- Locale's reading direction.
export type TextDir = "ltr" | "rtl"

--- CLDR cardinal or ordinal plural category.
export type PluralCategory = "zero" | "one" | "two" | "few" | "many" | "other"

export type I18nNumberOptions = {
	locale: string?,
	decimals: number?,
	percent: boolean?,
	bytes: boolean?,
}

export type I18nAgoOptions = {
	locale: string?,
	form: ("compact" | "prose")?,
	now: number?,
}

export type I18nListOptions = {
	locale: string?,
	style: ("and" | "or" | "unit")?,
}

export type I18nPluralOptions = {
	locale: string?,
	ordinal: boolean?,
}

--- The `"locale"` event, delivered before rendering again.
export type LocaleEvent = {
	locale: string,
	prev: string,
	dir: TextDir,
}

export type I18nArgs = { [string]: string | number | boolean }
export type I18nMessages = { [string]: string | I18nMessages }

--- Per-VM translations and locale-sensitive formatting.
export type I18nApi = {
	--- The current language tag.
	locale: () -> string,
	dir: () -> TextDir,
	--- The current locale, its parents, and English.
	fallback_chain: () -> { string },
	--- Sorted language tags loaded in this VM.
	locales: () -> { string },
	--- `args.locale` overrides the locale; `args.default` replaces a missing key.
	t: (key: string, args: I18nArgs?) -> string,
	has: (key: string, locale: string?) -> boolean,
	--- Merges message tables by locale; returns the number of entries.
	load: (catalogs: { [string]: I18nMessages }) -> number,
	--- Loads catalogs from a plugin-relative directory; returns the number of locales.
	load_dir: (rel_path: string?) -> number,
	plural: (n: number, opts: I18nPluralOptions?) -> PluralCategory,
	number: (n: number, opts: I18nNumberOptions?) -> string,
	ago: (unix_secs: number, opts: I18nAgoOptions?) -> string,
	list: (items: { string }, opts: I18nListOptions?) -> string,
	--- Looks up a message in a built-in catalog, or returns nil.
	host_t: (domain: string, key: string, args: I18nArgs?) -> string?,
}

-- Awaitable's body must not name WindowCx: its members return Awaitables of other
-- types, and Luau's new solver rejects the whole file for such a cycle. So the
-- context is the parameter `C`, whose default needs this alias because the old
-- solver resolves defaults before WindowCx is declared.
type AwaitableContext = WindowCx

--- An async result; plugins register `next`, Carly's lua calls use `await`.
--- Write `Awaitable<T>`: `C`, the context `next` callbacks get, defaults to `WindowCx`.
export type Awaitable<T, C = AwaitableContext> = {
	--- Operation kind for diagnostics.
	kind: string,
	--- VM-local operation id.
	id: number,
	--- Runs on the VM thread as hook `await`; window callbacks receive a fresh `cx`.
	next: (self: Awaitable<T, C>, fn: (result: T?, err: string?, cx: C?) -> ()) -> (),
}

--- Options of `tern.process.run`.
export type ProcessOptions = {
	--- Working directory; relative paths resolve against the plugin dir.
	cwd: string?,
	--- Variables added to the inherited environment.
	env: { [string]: string }?,
	--- Text written to the process's stdin, which then closes.
	stdin: string?,
	--- Kills the process after this many milliseconds.
	timeout_ms: number?,
}

--- Options of `tern.process.spawn`.
export type SpawnOptions = {
	--- Working directory; relative paths resolve against the plugin dir.
	cwd: string?,
	--- Variables added to the inherited environment.
	env: { [string]: string }?,
	--- How output is cut for `stdout` and `stderr`: "lines" (the default) gives each complete line without its line
	--- end (`\n` or `\r\n`) and, when the stream ends, what is left unterminated; "chunks" gives the bytes of each
	--- read. A line past 16 MiB arrives in pieces of that size.
	split: ("lines" | "chunks")?,
	--- Called with standard output as it arrives (window: plus a fresh `cx`).
	stdout: ((data: string, cx: WindowCx?) -> ())?,
	--- Called with standard error as it arrives (window: plus a fresh `cx`); without it `exit` gets its last 64 KiB.
	stderr: ((data: string, cx: WindowCx?) -> ())?,
	--- Called once when the process ended, after the last of its output (window: plus a fresh `cx`).
	exit: ((result: SpawnExit, cx: WindowCx?) -> ())?,
}

--- How a `tern.process.spawn` child ended.
export type SpawnExit = {
	--- Its process id.
	pid: number,
	--- Exit code; -1 when ended by a signal (`child:kill` included).
	status: number,
	--- The last 64 KiB of its stderr when no `stderr` callback took it, else empty.
	stderr: string,
}

--- Outcome of `tern.process.run`.
export type ProcessResult = {
	--- Exit code; -1 when killed (timeout) or ended by a signal.
	status: number,
	--- Captured stdout, capped at 16 MiB.
	stdout: string,
	--- Captured stderr, capped at 16 MiB.
	stderr: string,
	--- True when `timeout_ms` elapsed and the process was killed.
	timed_out: boolean,
}

--- Options of `tern.fetch`.
export type FetchOptions = {
	--- HTTP method, any case (default `"GET"`).
	method: string?,
	--- Request headers; `User-Agent` is `Tern` unless set here.
	headers: { [string]: string }?,
	--- Request body bytes; without it no body is sent.
	body: string?,
	--- Fails the request when the whole exchange, redirects included, takes longer (default 30000).
	timeout_ms: number?,
	--- Called with the response body as it arrives instead of collecting it (window: plus a fresh `cx`): `chunk` is
	--- the bytes of one read, `head` the status and headers (the same table every call). The result's `body` is then
	--- empty and the 16 MiB cap does not apply, while `timeout_ms` still bounds the whole exchange. At most 16 MiB
	--- wait for the callback; past that reading pauses until it catches up. Return `false` to stop the request: the
	--- result then has `error = "stopped"`. Raises in Carly's VM.
	stream: ((chunk: string, head: FetchHead, cx: WindowCx?) -> boolean?)?,
}

--- What a streamed response said before its body (`FetchOptions.stream`).
export type FetchHead = {
	--- HTTP status.
	status: number,
	--- Response headers by lowercase name; a repeated header's values joined with `", "`.
	headers: { [string]: string },
}

--- Outcome of `tern.fetch`.
export type FetchResult = {
	--- HTTP status (every status is a response); 0 when `error` is set.
	status: number,
	--- Response headers by lowercase name; a repeated header's values joined with `", "`.
	headers: { [string]: string },
	--- Response body bytes, at most 16 MiB.
	body: string,
	--- Why no whole response arrived (host, connection, TLS, timeout, body over 16 MiB); nil when one did.
	error: string?,
	--- True when the timeout ended the request.
	timed_out: boolean,
}

--- A styled text span, as `tern.ui.span`, `link` and `path` return.
export type Span = {
	--- The text.
	t: string,
	--- Space-separated style tokens (`"muted"`, `"strong error"`; `"key"` renders a keycap chip); absent for plain text.
	s: string?,
	--- Link target.
	href: string?,
}

--- A span list: spans and plain strings in order, or one span or plain string.
export type Spans = { Span | string } | Span | string

--- A TSP wire node `{k, p, c}`.
export type Node = {
	--- Node kind (`"text"`, `"col"`, `"table"`, …).
	k: string,
	--- Props; any node also takes `key`, `tone`, `role` and `collapsed`. A `list` keeps its selected row in view only with `max = {lines = N}`.
	--- A container with `transition = "layout"` (`transitionMs`, default 200) glides its descendants that carry a
	--- `motionKey` (unique within it, kept across parents) to their new places on each update.
	--- A container with `drag = act` lets the user drag its children to another index (a mouse drag; on a touch
	--- screen, touch and hold, then drag); the release sends `{ev = "action", id = <container>, act, item = <child
	--- id>, value = <new 0-based index>}` and nothing reaches the block while the child moves. A node with
	--- `drop = act` takes a child of another `drag` container dropped on it: `{ev = "action", id = <node>, act,
	--- item = <child id>, value = "before" | "after"}`.
	p: { [string]: any }?,
	--- Children.
	c: { Node }?,
}

--- Cell alignment in a table column.
export type Align = "start" | "center" | "end"

--- Where a table cell that doesn't fit is cut: `end` keeps the start, `start` keeps the end.
export type Truncate = "end" | "start" | "middle"

--- A table column.
export type Col = {
	--- Id cells are keyed by.
	id: string,
	--- Header text.
	head: string,
	--- Cell alignment (default `"start"`).
	align: Align?,
	--- Columns with the lowest priority hide first when narrow (default 0).
	priority: number?,
	--- Share of spare width this column takes (default 0).
	grow: number?,
	--- Where cells that don't fit are cut (default `"end"`).
	truncate: Truncate?,
	--- Cells as identifiers, for machine strings (ids, hashes, sizes): tabular figures in the region's face.
	mono: boolean?,
}

--- A thin-bar table cell from `tern.ui.meter_cell` or `meter_parts_cell`.
export type MeterCell = {
	--- The bar; set `meter.tone` to tint a single-value meter.
	meter: {
		--- Fill, 0 to 1.
		value: number?,
		--- Fill tinted `warn`/`bad` at or above these values.
		thresholds: { warn: number, bad: number }?,
		--- Stacked parts from the left.
		parts: { { value: number, token: string } }?,
		--- Fill tone.
		tone: string?,
	},
}

--- A text cell: `text` after a status dot (`dot`, a tone) or an icon (12px, colored by `tone`).
export type TextCell = {
	text: Spans,
	--- Named icon before the text.
	icon: string?,
	--- A 6px status dot in this tone before the text (wins over `icon`).
	dot: string?,
	--- The icon's tone (default quiet ink).
	tone: string?,
	--- Tooltip.
	title: string?,
}

--- A badge cell: the `badge` look.
export type BadgeCell = {
	badge: { text: string, tone: string?, title: string? },
}

--- A small button cell: a click sends `{ev = "action", id = <table>, act = act, item = <row id>}`
--- and does not select the row.
export type ButtonCell = {
	button: {
		text: string,
		act: string,
		icon: string?,
		--- Keycaps after the label (display only).
		keys: { string }?,
		variant: ButtonVariant?,
		--- Dimmed and inert; a string is the tooltip reason.
		disabled: (boolean | string)?,
	},
}

--- A sparkline cell the height of the text, 8 cells wide unless its column grows.
export type SparkCell = {
	spark: {
		values: { number },
		--- Line tone (default accent).
		tone: string?,
		--- Domain bottom (default 0).
		min: number?,
		--- Domain top (default the largest value).
		max: number?,
		title: string?,
	},
}

--- A table cell: a span list, a meter, text after a mark, a badge, a button or a sparkline.
export type Cell = Spans | MeterCell | TextCell | BadgeCell | ButtonCell | SparkCell

--- A `tern.ui.table` row with an id: events name it as `item`.
export type TableRow = {
	id: string,
	--- One cell per column, in order.
	cells: { Cell },
	--- Dimmed, no select/activate/menu; a string is the tooltip reason.
	disabled: (boolean | string)?,
	--- Right-click actions, each sending `{ev = "action", id = <table>, act = name, item = id}`; Copy row
	--- follows them.
	menu: { string }?,
	--- Row tooltip.
	title: string?,
}

--- Options of `tern.ui.table`.
export type TableOpts = {
	--- Rows take clicks: `{ev = "select", id, item}`, double-click `{ev = "activate", id, item}`.
	selectable: boolean?,
	--- The row id drawn selected, kept in view when it changes.
	selected: string?,
	--- Shown, muted and centered, when there are no rows.
	empty: Spans?,
}

--- Options of `tern.ui.md`: where its relative paths start, how its code blocks run and show their heads.
export type MdOpts = {
	--- The text's folder (default the pane's): relative images, path links and path spans resolve against it,
	--- and a shell code block's Run runs in it. `~` is the home, a relative path is under the pane's folder.
	--- Run reports a path that is no folder.
	cwd: string?,
	--- `false`: shell code blocks offer no Run (for text the plugin does not trust).
	run: boolean?,
	--- Code block heads are icons (Run a play, Copy a copy turning into a check), their words in the tooltip
	--- and accessible name.
	icons: boolean?,
	--- `always`: code block heads always show, above the code; `hover` (default) shows them on hover or
	--- focus, and always on a phone.
	head: ("hover" | "always")?,
}

--- How a `button` looks: `default` (a chip), `primary` (the one main action), `quiet` (no chrome until
--- hovered) or `danger` (destructive).
export type ButtonVariant = "default" | "primary" | "quiet" | "danger"

--- Props of `tern.ui.button`, besides any common prop (`title`, `aria`, `key`, `tone`, `actions`, …). A click
--- sends `{ev = "action", act = actions.click or "click"}`; disabled and busy buttons send nothing.
export type ButtonProps = {
	--- Leading icon name; with an empty label the button is icon-only (give it a `title`).
	icon: string?,
	--- Key names drawn as keycaps after the label (display only; the tooltip shows them too).
	keys: { string }?,
	--- Chrome (default `"default"`).
	variant: ButtonVariant?,
	--- `"md"` (28px: bars, heads, forms; the default) or `"sm"` (22px: inline, rows).
	size: ("md" | "sm")?,
	--- A pressed toggle.
	on: boolean?,
	--- Dimmed and inert; a string is the reason, shown as the tooltip.
	disabled: (boolean | string)?,
	--- A spinner in the icon's place; inert.
	busy: boolean?,
	[string]: any,
}

--- A tile of `tern.ui.stats`.
export type StatItem = {
	--- What is counted.
	label: Spans,
	--- The figure, drawn large with tabular digits.
	value: Spans,
	--- A line under it.
	sub: Spans?,
	--- Colors the value (`success`, `warning`, `error`, `info`, `accent`, …).
	tone: string?,
	--- Tooltip.
	title: string?,
}

--- Props of `tern.ui.card`, besides any common prop (`collapsible`, `collapsed`, `status`, `tone`, …).
export type CardProps = {
	--- Head icon name (wins over the one a role implies); without one the body lines up with the head text.
	icon: string?,
	--- Dim text after the head text.
	meta: Spans?,
	--- Id of a child drawn at the head's end instead of the body (buttons, segmented tabs, a badge); clicks
	--- on it never fold the card.
	["end"]: string?,
	[string]: any,
}

--- A `tabs` strip's look (`p.variant`): `underline` (the default) or `segmented` (a pill well sized to its tabs).
export type TabsVariant = "underline" | "segmented"

--- Panel props of an `overlay` node (through `tern.ui.node`), besides `head`, `anchor`, `size`, `modal`.
export type OverlayProps = {
	--- Head icon name.
	icon: string?,
	--- Dim text after the title.
	meta: Spans?,
	--- Id of a child drawn at the head's end.
	["end"]: string?,
	--- Id of a child drawn in the footer bar under the body (the sheet's actions).
	foot: string?,
	[string]: any,
}

--- A node of `tern.ui.tree`.
export type TreeNode = {
	--- Its label.
	label: Spans,
	--- Named icon.
	icon: string?,
	--- Whether its children show (default false).
	open: boolean?,
	--- Its children.
	children: { TreeNode }?,
}

--- A row of `tern.ui.list`.
export type Item = {
	--- Main text.
	label: Spans,
	--- Secondary text after the label.
	detail: Spans?,
	--- Right-aligned value.
	value: Spans?,
	--- Named icon.
	icon: string?,
	--- Tone of the row.
	tone: string?,
}

--- How severe a diagnostic is.
export type Severity = "error" | "warning" | "note" | "help"

--- A compiler or linter diagnostic for `tern.ui.diagnostic`.
export type Diag = {
	--- How severe it is (default `"error"`).
	severity: Severity?,
	--- Lint or error code (`"E0308"`).
	code: string?,
	--- The message.
	message: string,
	--- File it points at, as printed.
	path: string?,
	--- 1-based line.
	line: number?,
	--- 1-based column.
	col: number?,
	--- `{firstLine, source}`: an excerpt and the line number of its first line.
	snippet: { any }?,
	--- Notes and help lines under it.
	notes: { string }?,
	--- Suggested edits, each `{message, firstLine, code}`.
	suggestions: { { any } }?,
}

--- A whitespace-aligned table read by `tern.parse.columns`.
export type Columns = {
	--- Header of each column.
	head: { string },
	--- Cells of each row, one per column, trimmed.
	rows: { { string } },
}

--- An event from a node of a block or lens view (`{ev = "action", act = …, …}`). Blocks get only
--- action/select/activate/change/input/toggle/focus/edit/undo/scroll/range, and `send` (`id`, `text`: a prompt Tern submits into editor
--- `id`) once they list the "send" feature; lens events are not filtered. An action name containing
--- `=` is split into `act` and `value`; `mods` lists `shift`/`ctrl`/`alt`/`meta`, present only when a modifier was
--- held. `change` comes from a clicked `tern.ui.el` checkbox/radio (`id`, `name`, `value`, `checked`)
--- or a native text field (`id`, `value`, `caret`, `anchor` as byte offsets). `scroll` comes from a `scroll` node with
--- `report = true` once its view rests: `value = {top, left, view = {w, h}, content = {w, h}}` in CSS px. A drag in a
--- `drag` container or onto a `drop` node arrives as one `action` on the release (see `Node.p`).
export type UiEvent = {
	--- Event name.
	ev: string,
	--- The node the event came from.
	id: string?,
	--- `action`: the action's name, up to its first `=`.
	act: string?,
	--- `range`: first requested picker entry, zero-based. On `edit`, a text offset instead.
	from: number?,
	--- `range`: one past the last requested entry. On `edit`, a text offset instead.
	to: number?,
	--- What was picked inside `id`: a list item, a table row, or the child a `drag` container moved or a `drop`
	--- node took (that child's id).
	item: string?,
	--- The rest of an action name after `=`, a control's new value, a `drag` move's new 0-based index, or
	--- `"before"`/`"after"` for a drop.
	value: any,
	--- `change`: the control's `name`, when it has one.
	name: string?,
	--- `change`: whether the control is now checked.
	checked: boolean?,
	--- action/select/activate/change inside an `el` form: its enabled named controls (radio group: the checked
	--- value, nil when none; lone checkbox: boolean; same-named checkboxes: array of checked values).
	values: { [string]: any }?,
	--- `diff` line clicks (`actions.line`): the side of the line clicked.
	side: ("old" | "new")?,
	--- `diff` line clicks (`actions.line`): the line's 1-based old number, absent for an added line.
	old: number?,
	--- `diff` line clicks (`actions.line`): the line's 1-based new number, absent for a removed line.
	new: number?,
	--- Host only: the window key of the window that sent the event, when a daemon knows it.
	window: string?,
	--- Host only: the sending client's connection, when a daemon knows it (see `PaneEvent.client`).
	client: number?,
	--- Event-specific fields.
	[string]: any,
}

--- A key press in a plugin block (paste arrives as `{name = "paste", text = …}`).
export type Key = {
	--- Key name (`"a"`, `"+"`, `"enter"`, `"up"`, `"f5"`, `"space"`, …).
	name: string,
	--- Text the key types, when it types any.
	text: string?,
	--- Ctrl held.
	ctrl: boolean,
	--- Alt/Option held.
	alt: boolean,
	--- Shift held.
	shift: boolean,
	--- Cmd/Super held.
	meta: boolean,
}

--- What a block's `view` returns: the node tree of each region. A region's root node is never drawn, only its
--- `role` (as the region's data-role) and its children: wrap content in `tern.ui.col` (a bare `text` shows nothing,
--- a bare `list` loses `selected`, `max` and its events).
export type BlockView = {
	--- The block's main area.
	main: Node?,
	--- A dock under the main area.
	dock: Node?,
	--- A layer above the main area.
	layer: Node?,
}

--- Host only: a block type, registered with `tern.block.define`; `S` is the block's state.
export type BlockDef<S> = {
	--- Creates the state from the launch `args` and the last `save` result (nil when new).
	init: (cx: BlockCx, args: { string }, saved: any) -> S,
	--- The view of `state`; Tern diffs it against the last one and sends the changes.
	view: ((state: S, cx: BlockCx) -> BlockView)?,
	--- Service model consumed by the restricted pane UI (required instead of `view` when the block's manifest `ui`,
	--- or else `[ui.main]`, gives it a UI entry).
	model: ((state: S, cx: BlockCx) -> any)?,
	--- Stop pane-owned work before close, exit or package reload.
	unmount: ((state: S, cx: BlockCx) -> ())?,
	--- The pane title for `state`.
	title: ((state: S) -> string?)?,
	--- Handles a key press. Return exactly `false` when the key changed nothing (no render, no save); any other
	--- return (`true`, nil) renders and saves. Changing state and returning `false` leaves the view stale.
	key: ((state: S, key: Key, cx: BlockCx) -> boolean?)?,
	--- Handles an event from the view's nodes.
	event: ((state: S, ev: UiEvent, cx: BlockCx) -> ())?,
	--- Opts into native editing of the view's editor/input fields: "edit" (a click places the caret, drag/⇧-arrows
	--- select, edits arrive as `edit` events) and "undo" (⌃Z/⌘Z arrives as an `undo` event, not a key). "send" takes
	--- the prompts Tern submits for the user, Carly or a plugin (`cx.agents:ask`): each arrives as a `send` event, and
	--- only for an editor whose `sendable` prop is true.
	features: { "edit" | "undo" | "send" }?,
	--- How the surface sits in the pane (the `o` `mode`): "screen" (the default) fills it; "inline" grows down the
	--- pane like a terminal transcript, `main` scrolling with the pane's scrollback while `dock` stays at its bottom.
	mode: ("screen" | "inline")?,
	--- Says the surface is a chat (the `o` `chat`): `main` holds a transcript and `dock` its composer, their nodes
	--- marked with `chatPart` and `composerPart`. Tern draws it in the user's chat style and treats the pane as an
	--- agent: it wears the Agent chip, and the Agents widget, `cx.agents` and Carly reach it.
	chat: boolean?,
	--- The face of the block's surface (the `o` `font`): "sans" sets people's text (labels, heads, kv, lists, tables)
	--- in the UI face on 18px lines, `mono`/`num`/`path`/`key` spans included (`mono` and `num` with tabular figures),
	--- while `code` spans and kinds (code, diff, editor, json, …) stay mono; "mono" (the default) keeps the terminal's
	--- face throughout.
	font: ("sans" | "mono")?,
	--- Called when the pane resizes to `cols` × `rows` cells, then the block renders and saves; without it the block
	--- still re-renders (no save), with `cx.cols`/`cx.rows` updated.
	resize: ((state: S, cols: number, rows: number, cx: BlockCx) -> ())?,
	--- What to persist (JSON values); it is passed back to `init` after a restart.
	save: ((state: S) -> any)?,
}

--- Host only: the command a lens claimed.
export type LensRun = {
	--- The command line (expanded by the shell when it reports it, else as typed).
	line: string,
	--- The line as typed.
	typed: string,
	--- The shell's working directory, when known.
	cwd: string?,
	--- The program, after wrappers and `VAR=` prefixes.
	program: string,
	--- Its arguments.
	args: { string },
}

--- Host only: an OSC 8 hyperlink the program printed on a lens output line (1-based inclusive byte offsets into `text`).
export type LensLink = {
	--- First byte.
	from: number,
	--- Last byte.
	to: number,
	--- Link target.
	href: string,
}

--- Host only: one output line fed to a lens, when its row scrolls off an 8-row scratch screen (the last rows arrive
--- at finish); soft-wrapped rows joined, escapes applied, trailing blanks trimmed.
export type LensLine = {
	--- The line's text.
	text: string,
	--- OSC 8 hyperlinks the program printed on it.
	links: { LensLink },
}

--- Host only: a command lens, registered with `tern.lens.define`; `S` is its state.
export type LensDef<S> = {
	--- Starts a capture; a lens cannot decline (the manifest's `match` decided).
	open: (run: LensRun, cx: EffectCx) -> S,
	--- Feeds one output line.
	line: (state: S, l: LensLine) -> (),
	--- The command finished with exit `status` (always a number).
	finish: (state: S, status: number) -> (),
	--- The view; nil leaves the block showing raw output.
	view: (state: S) -> Node?,
	--- Handles an event from the view's nodes; `view` runs again after it.
	event: ((state: S, ev: UiEvent, cx: EffectCx) -> ())?,
}

--- Host only: a shell pane about to spawn, for the `spawn` hook.
export type SpawnSpec = {
	--- Program to run.
	program: string,
	--- Its arguments.
	args: { string },
	--- Working directory (always set; only the daemon expands a leading `~` in a returned one).
	cwd: string,
	--- Only the variables the daemon sets for the pane (`TERN_IDENTITY`, `TERN_PANE`, `TERN_PANE_SOCKET`,
	--- `TERN_WINDOW_KEY`, `TERN_WINDOW_SOCKET`, `TERN_EXE`, `TERN_LENSES`, `TERN_LENSES_OFF`, `TERN_COMPLETE`, `TERN_BLOB_DIR`); the pane's base environment is the
	--- login environment, not the daemon's (`tern.getenv` here reads the daemon's).
	env: { [string]: string },
}

--- Host only: a chat session a pane is about to open again (after a restart, or in a fork), for the `reopen` hook. Tern
--- runs or types `command`, then the flag (`--resume`, `--restore`, `--fork`) and the session.
export type ReopenEvent = {
	--- The pane that ran the chat: the pane a restart starts again, or the pane a fork copies.
	pane: number,
	--- Where it opens.
	cwd: string,
	--- The pane's shell (`/bin/zsh`), whose command line the result goes into.
	shell: string,
	--- `omp`, or `acp` for a `tern acp` chat.
	agent: "omp" | "acp",
	--- An omp's session file, or a `tern acp` chat's `<agent>:<session>`.
	session: string,
	--- `resume` or `restore` after a restart, `fork` in a fork.
	how: "resume" | "restore" | "fork",
	--- What runs before the flag: `omp` typed at a shell's prompt, an agent pane's own command, or `tern acp`; an
	--- earlier plugin's result.
	command: string,
	--- The command line the pane's shell was running (`sandbox -k omp`), when known.
	line: string?,
}

--- Native pane kinds; agent and plugin blocks are programs with terminal surfaces.
export type PaneKind = "terminal" | "agent" | "plugin" | "browser" | "file" | "git"
	| "database" | "notebook" | "board" | "canvas" | "procs" | "screen" | "profile" | "carly"
	| "workplane" | "disasm" | "chooser" | "files" | "github"

--- A pane from host listing or window inspection; native blocks have no shell-state fields.
export type PaneInfo = {
	--- Pane id.
	pane: number,
	--- Working directory; in the window always a string (`""` when unknown), only `tern.pane.list` may give nil.
	cwd: string?,
	--- Window inspection: program only for terminal/agent; host listing always supplies it.
	program: string?,
	--- Pane title.
	title: string,
	--- Window terminal/agent only: whether the program reports work in progress.
	busy: boolean?,
	--- Window only: native block kind and containing tab.
	kind: PaneKind?,
	tab: number?,
	--- Window only: focus, floating picture and parked state (a parked pane has no tab).
	focused: boolean?,
	floating: boolean?,
	parked: boolean?,
	--- Window terminal/agent only: prompt/listening state.
	at_prompt: boolean?,
	--- Window terminal/agent only: current command and elapsed milliseconds.
	running: { line: string, ms: number }?,
	--- Window terminal/agent only: last completed command, status and duration in milliseconds.
	last: { line: string, status: number, took_ms: number }?,
	--- Window terminal/agent only: program exit status.
	exited: number?,
	--- Window only: startup error and unseen alert.
	error: string?,
	alert: boolean?,
	--- Window only: browser address, native file/root path and plugin-qualified block kind.
	url: string?,
	path: string?,
	block: string?,
}

--- Existing status-formatter input; backing program and busy remain populated for every kind.
export type StatusPaneInfo = PaneInfo & { program: string, busy: boolean }

--- Capped pane reads; absent options use the documented defaults.
export type ReadOpts = {
	--- Table (default) or compact text.
	as: ("table" | "text")?,
	--- Terminal/file lines: default 60, maximum 2000.
	lines: number?,
	--- Terminal history above the screen (default true); includes TSP surface text.
	scrollback: boolean?,
	--- First file line, one-based; default follows the view.
	from: number?,
	--- Native data records: default 25, maximum 500.
	rows: number?,
	--- Text characters: default 8000, maximum 64000.
	max_chars: number?,
}

--- A capped TSP or accessibility subtree; hidden blocks are never focused to read them.
export type SurfaceOpts = {
	as: ("table" | "text")?,
	--- TSP node id; omitted reads the main, dock and layer region roots.
	root: string?,
	--- Levels below the root (default all, maximum 64).
	depth: number?,
	--- Tree nodes: default 500, maximum 5000; omitted children carry more.
	nodes: number?,
	max_chars: number?,
}

--- TSP wire node, with an omitted-descendant count when capped.
export type TspNode = {
	id: string, k: string, p: { [string]: any }?, c: { TspNode }?, more: number?,
}

--- The top live surface, or newest retained inline surface, in TSP wire form.
export type SurfaceTree = {
	surface: { id: string, title: string?, role: string?, mode: "inline" | "screen" | "block" | "flow" },
	main: TspNode?, dock: TspNode?, layer: TspNode?,
	--- Descendants in whole regions omitted after the node budget was exhausted.
	more: number?,
}

--- The user's selected text in a block, as copying takes it: a terminal's cells, else
--- the window selection inside the block (a surface's transcript, a chat, block UI).
--- kind is the block's BlockRead kind; chars_clipped marks text cut at max_chars.
--- source: where a selection in a TSP surface (a chat, a plugin block) lies, absent for a terminal's cells.
export type BlockSelection = {
	pane: number, kind: string, text: string, chars_clipped: boolean?,
	source: SelectionSource?,
}

--- Where a window selection lies in a pane's TSP surface: a range per node whose own text it covers.
export type SelectionSource = {
	--- The surface's id (the program's `sf`, omp's `"s:1"`).
	surface: string,
	--- The surface is a chat transcript.
	chat: boolean,
	--- In document order; the first 256.
	ranges: { SourceRange },
	--- Ranges past the first 256.
	more: number?,
}

--- Which text a range's byte offsets count: an `md` node's Markdown source, or the text a node draws.
export type RangeOf = "source" | "drawn"

--- Bytes `from` (0-based) to `to` (exclusive) of node `node`'s text: `text:sub(from + 1, to)`.
--- `node` and `message` are the program's node ids: they stay through redraws, resizes, folds and reattaching.
export type SourceRange = {
	node: string, from: number, to: number, of: RangeOf,
	--- The node's kind (`"md"`, `"text"`, `"code"`, …).
	kind: string,
	--- What the range covers: the Markdown that draws it for `of = "source"`; cut at max_chars (chars_clipped).
	text: string, chars_clipped: boolean?,
	--- The chat message the node is in (itself or its `prompt`/`reply` ancestor) and whose it is.
	message: string?, role: ("user" | "assistant")?,
	--- Inside a thought of its reply.
	thought: boolean?,
}

--- A range a note marks: a SourceRange's node, from, to and of (its other fields are ignored).
export type NoteRange = { node: string, from: number, to: number, of: RangeOf? }

--- A plugin's note over text in a pane's TSP surfaces (`cx.session:annotate`): drawn over the text, never in it.
export type NoteSpec = {
	--- 1–64 characters; a note of the same id replaces it.
	id: string,
	--- 1–16 ranges; one whose node isn't drawn shows nothing until it is.
	ranges: { NoteRange },
	--- Only on the surface of this id (default: any of the pane's holding the node).
	surface: string?,
	--- `"highlight"` (default): a wash behind the text; `"underline"`: a line under it.
	look: ("highlight" | "underline")?,
	--- A TSP tone (default `"accent"`).
	tone: ("neutral" | "accent" | "info" | "success" | "warning" | "error" | "pending" | "muted" | "user")?,
	--- The tone's quiet variant.
	muted: boolean?,
	--- A small label (1–32 characters) beside the range; a click on it delivers `annotation`.
	badge: string?,
	--- The badge's accessible description (≤ 200 characters).
	title: string?,
}

--- Window only: the reader acted on one of this plugin's notes (`tern.on("annotation", …)`).
export type AnnotationEvent = {
	pane: number,
	--- The note's id.
	id: string,
	--- A click (Enter on a Git note is one too), or (surface notes only) the pointer coming onto it or leaving it.
	act: "click" | "enter" | "leave",
	--- The repository-relative path for a Git note; absent for surface notes.
	path: string?,
}

--- Tern's exposed block UI subtree, without ids, bounds or actions.
export type ViewNode = {
	role: string, name: string?, value: (string | number)?, states: { string }?,
	children: { ViewNode }?, more: number?,
}

--- Shared read result, keyed by kind; unavailable model data is absent, not invented.
--- Terminal/agent: lines, more, surface. Plugin: title, text.
--- Browser: url, title, loading, progress, error, back, forward, driven.
--- File: path, host, file_kind, mode, dirty, load, first, total, lines, caret, selection,
--- size, image, hex. Git: root, ready, provisional, head, upstream, operation,
--- staged, unstaged, conflicts, selection, open, commits, stashes, running.
--- Database: path, memory, phase, read_only, dirty, area, schema, browse, execute.
--- Notebook: path, phase, kernel, dirty, active, cells (capped source and outputs,
--- without the golden state's 80-character source clip).
--- Board: path, phase, view, filter, hide_done, lanes (cards, tags, due, subtasks, cursor).
--- Procs: sampled, totals, sort, descending, tree, filter, rows, selected.
--- Profile: process, pid, take, samples, functions, focus, thread, query.
--- Screen: host, display, phase, failure, control, frame; pixels are not text.
export type BlockRead = { info: PaneInfo } & (
	{ kind: "terminal" | "agent", lines: { string }, more: number, surface: boolean }
	| { kind: "plugin", title: string, text: string }
	| {
		kind: "browser", url: string, title: string, loading: boolean, progress: number?,
		error: string?, back: boolean, forward: boolean, driven: boolean,
	}
	| {
		kind: "file", path: string?, host: string?, file_kind: string?, mode: string?,
		dirty: boolean?, load: any?, first: number?, total: number?, lines: { string }?,
		caret: { line: number, col: number }?, selection: any?, size: number?,
		image: { [string]: any }?, hex: { [string]: any }?, more: number?,
		chars_clipped: boolean?,
	}
	| {
		kind: "git", root: string?, ready: boolean?, provisional: boolean?,
		head: { branch: string?, oid: string?, detached: boolean }?,
		upstream: { name: string, ahead: number, behind: number }?, operation: string?,
		staged: { { path: string, change: string?, old_path: string? } }?,
		unstaged: { { path: string, change: string?, old_path: string? } }?,
		conflicts: { string }?, selection: { kind: string, ids: { string }? }?,
		open: { path: string, mode: string }?,
		commits: { {
			id: string, subject: string, author: string, time: any, subject_clipped: boolean?,
		} }?,
		stashes: number?, running: { string }?, first: number?, total: number?, more: number?,
		staged_more: number?, unstaged_more: number?, conflicts_more: number?, has_more: boolean?,
	}
	| {
		kind: "database", path: string?, memory: boolean?, phase: any?,
		read_only: boolean?, dirty: boolean?, area: string?,
		schema: { { name: string, kind: string, columns: {
			{ name: string, type: string, pk: boolean, notnull: boolean }
		} } }?,
		browse: { [string]: any }?, execute: { [string]: any }?,
		schema_more: number?,
	}
	| {
		kind: "notebook", path: string?, phase: any?, kernel: any?, dirty: boolean?,
		active: number?, cells: { {
			index: number, kind: string, count: number?, state: string, source: string,
			outputs: { { [string]: any } }, tags: { string },
			source_more: number?, source_chars_clipped: boolean?, outputs_more: number?,
		} }?, first: number?, total: number?, more: number?,
	}
	| {
		kind: "board", path: string?, phase: any?, view: string?, filter: string?,
		hide_done: boolean?, lanes: { {
			title: string, complete: boolean, folded: boolean, cards: { {
				id: number, text: string, done: boolean, tags: { string }, due: string?,
				text_clipped: boolean?,
				subtasks: { done: number, total: number }?, cursor: boolean,
			} }, more: number?,
		} }?, more: number?, first: number?, total: number?,
	}
	| {
		kind: "procs", sampled: boolean?, totals: { [string]: any }?, sort: string?,
		descending: boolean?, tree: boolean?, filter: string?, selected: { number }?,
		rows: { {
			pid: number, parent: number, name: string, user: string?, state: string,
			cpu: number, memory: number, threads: number, depth: number,
		} }?, first: number?, total: number?, more: number?,
	}
	| {
		kind: "profile", process: string?, pid: number?, take: any?, show: string?,
		samples: number?, functions: {
			{ name: string, self: number, total: number, name_clipped: boolean? }
		}?,
		focus: string?, thread: any?, query: string?, first: number?, total: number?, more: number?,
	}
	| {
		kind: "screen", host: string?, display: any?, phase: string?,
		failure: { kind: string, message: string }?,
		control: any?, frame: { w: number, h: number }?,
	}
)

--- A session lifecycle row; ids use the same exact Lua numbering as panes and tabs.
export type ManagedSession = {
	id: number, name: string, host: number, current: boolean,
	locked: boolean, note: string?, tabs: number,
}
--- Session ids, exact names, or "@current"; nil also means the current session.
export type SessionSpec = number | string
--- Window only: named session lifecycle; operations reveal their results.
declare extern type SessionsCx with
	--- Lists every session on every attached host, without switching.
	function list(self): { ManagedSession }
	--- Returns the current session's metadata.
	function current(self): ManagedSession
	--- Creates and switches to a session on the current host; cwd sets its first tab directory.
	function create(self, opts: { name: string?, cwd: string? }?): ManagedSession
	--- Shows a session by id, exact name or "@current"; omission means current.
	function switch(self, session: SessionSpec?): ()
	--- Renames the specified session; blank names error.
	function rename(self, session: SessionSpec?, name: string): ()
	--- Ends the session's programs; the only remaining session stays open and empty.
	--- Raw close ignores interactive confirmation and locks, like cx.layout:close.
	function close(self, session: SessionSpec?): ()
	--- Locks a session against interactive closing; nil selects the current session.
	function lock(self, session: SessionSpec?): ()
	--- Removes the interactive-close lock; nil selects the current session.
	function unlock(self, session: SessionSpec?): ()
end
--- Host slots, case-insensitive names, exact addresses, "local" or "@current".
export type HostSpec = number | string
--- A machine's real connection and identity metadata, with its sessions and panes.
export type ManagedHost = {
	id: number, name: string, kind: "local" | "remote", address: string?,
	state: "connecting" | "connected" | "stalled" | "verify" | "reconnecting" | "failed",
	detail: { fingerprint: string?, attempt: number?, error: string? }?,
	identity: { [string]: any }?, current: boolean, rtt_ms: number?,
	sessions: { number }, panes: { number },
}
--- Window only: attached machines and terminals, using the ordinary remote lifecycle.
declare extern type HostsCx with
	--- Lists local and remote hosts, connection states, identity chains, RTT and membership.
	function list(self): { ManagedHost }
	--- Returns the current session's host.
	function current(self): ManagedHost
	--- Desktop: connects to user@host:port (user/port optional); await or use :next in plugins.
	--- Resolves with the connected host, fails on connection failure/disconnect.
	--- First-contact key verification stays pending: inspect detail.fingerprint and verify it.
	function add(self, address: string): Awaitable<ManagedHost>
	--- Shows the connected host's most recently shown session (else its first).
	function switch(self, host: HostSpec?): ()
	--- Pins an independently verified first-contact fingerprint; errors if it does not match.
	function trust(self, host: HostSpec, fingerprint: string): ()
	--- Disconnects and forgets a remote host; programs keep running there; local errors.
	function disconnect(self, host: HostSpec): ()
	--- Opens and focuses a shell tab on a connected host; command runs in its login shell.
	--- Returns the pane id, usable with cx.session:read, cx:run and cx.session:settle.
	function terminal(self, host: HostSpec?, opts: { cwd: string?, command: string? }?): number
	--- Plugins only: sends `data` (JSON-able) to this plugin's host half on `host` (nil: the current one), whose
	--- `message` hooks answer it; resolves with the answer, fails when the host can't take it, no hook answers or
	--- none does within opts.timeout_ms (default 30000, at most 600000).
	function send(self, host: HostSpec?, data: any, opts: { timeout_ms: number? }?): Awaitable<any>
end

--- Browser automation's answer envelope, identical to tern browser.
export type BrowserResult = {
	ok: { [string]: any }?,
	error: { kind: string, message: string }?,
}

--- An agent block in any session; unknown optional fields are absent (nil).
export type AgentBlock = {
	pane: number, command: string?, model: string?, cwd: string,
	state: "idle" | "working" | "waiting_input" | "exited", last_message: string?,
	--- Live local PTY child PID (which may be the shell), nil for remote panes or panes without a live local child.
	pid: number?,
	--- Why a queued prompt could not be delivered (for example, omp needs updating).
	delivery_error: string?,
	--- The session file of the omp it runs, a path on the pane's host, as `tern inspect --json` lists it.
	omp_session_file: string?,
}

--- Prompt admission: accepted means dispatched by Tern, not acknowledged by the agent.
export type AgentAskResult = {
	status: "accepted" | "queued" | "busy" | "exited",
}

--- A chat message; tools retain the TSP call's name, target, status, metadata and text.
export type AgentMessage = {
	role: "user" | "assistant", text: string, tools: { { [string]: any } },
}

--- Window only: an agent block `cx.agents:get` found; it keeps working after the call that got it.
export type Agent = {
	--- Pane id.
	pane: number,
	--- Sends Carly `message` as a scheduled run when the agent's turn ends (done, failed, exited or
	--- closed), once, within 12 hours; the task id cancels it (`tern.carly.cancel`).
	tocarly: (self: Agent, event: "finished", message: string) -> number,
}

--- Window only: agent conversations; targets are pane ids, session resolve specs or `Agent` handles.
declare extern type AgentsCx with
	--- Synchronously lists agent blocks across all sessions, with progress/input state and last assistant text.
	function list(self): { AgentBlock }
	--- The agent block a pane id or resolve spec names; errors when none does or the pane runs no agent.
	function get(self, agent: number | string): Agent
	--- Synchronously opens an agent; the window retains prompt until its composer reports sendable=true.
	--- Omitted command/how use agent settings; queued prompts survive a Carly/plugin VM reset.
	--- cwd "~"/"~/…" expands using the launch host's home. Native omp requires TSP send.
	function start(self, opts: {
		prompt: string, cwd: string, command: string?,
		how: ("split" | "tab" | "replace_if_alone")?,
	}): number
	--- Synchronously queues/submits one prompt; native omp uses one atomic TSP send event.
	--- Native prompts queue until sendable=true, even if already editable/focused; bootstrap false is not an error.
	--- Blank/concurrent pending prompts or unsupported native omp error.
	function ask(self, agent: number | string | Agent, text: string): ()
	--- Like ask, but reports immediate dispatch, queued admission, an occupied prompt slot, or a gone/ended agent.
	--- Invalid arguments and unsupported delivery still error.
	function try_ask(self, agent: number | string | Agent, text: string): AgentAskResult
	--- Desktop async: resolves with last assistant text when idle; timeout is ms (default 30000).
	--- Queued/newly submitted prompts are not idle; delivery errors reject the awaitable.
	--- Carly uses await(...); plugins use :next(function(message, err, cx) ... end).
	function wait(self, agent: number | string | Agent, opts: { timeout: number? }?): Awaitable<string?>
	--- Last messages in chronological order (default 50, max 1000); last=0 returns none.
	--- Reads the omp.session TSP chat, excluding chrome/thinking; non-omp agents return {}.
	function transcript(self, agent: number | string | Agent, opts: { last: number? }?): { AgentMessage }
	--- Interrupts the current turn without closing its block: omp as its composer's Stop does, keeping the draft;
	--- any other agent by Ctrl-C.
	function interrupt(self, agent: number | string | Agent): ()
	--- Closes the agent block and ends its program, without an interactive confirmation.
	function stop(self, agent: number | string | Agent): ()
end

--- A palette action, including unavailable commands and plugin registrations.
export type PaletteAction = {
	id: string, label: string, group: string, keys: { string },
	available: boolean, plugin: string?,
}

--- A sampled local process; unknown OS details are nil and CPU is percent of one core.
export type ProcessInfo = {
	pid: number, parent: number?, name: string, executable: string?, cwd: string?,
	command: { string }, user: string?, state: string, cpu: number, memory: number,
	gpu: number?, gpu_memory: number?, threads: number?, started: number,
	disk_read: number, disk_write: number, depth: number?, context: boolean?,
}
--- Process query: all text filters are case-insensitive substrings and combine with AND.
export type ProcessQuery = {
	sort: ("name" | "pid" | "user" | "cpu" | "memory" | "gpu" | "threads" | "disk")?,
	descending: boolean?, name: string?, user: string?, cwd: string?,
	limit: number?, tree: boolean?,
}
--- A capped inventory; tree results include ancestors marked context=true.
export type ProcessList = {
	["local"]: boolean, sample: number, total: number, more: number, processes: { ProcessInfo },
}
--- Local process signals; no confirmation or permission policy is added.
export type ProcessSignal = "terminate" | "kill" | "interrupt" | "hangup" | "stop" | "continue"
--- A finished local profile; function counts are sampled stacks, not elapsed times.
export type ProcessProfile = {
	pane: number, pid: number, process: string, show: string, samples: number,
	functions: { { name: string, ["self"]: number, total: number, name_clipped: boolean } },
	first: number, total: number, more: number,
}

--- Desktop window only: the local machine, even while viewing a remote host.
declare extern type ProcsCx with
	--- Await a sampled inventory; default sort CPU descending, limit 100 (1..5000), tree false.
	--- Names/PIDs/users sort ascending by default; amounts descend. Tree keeps matching ancestors.
	--- Cwd is nil if the OS cannot read it. Ports/port filtering are unavailable in the sampler.
	function list(self, options: ProcessQuery?): Awaitable<ProcessList>
	--- Await the busiest name substring match or exact positive PID; nil when not found.
	function find(self, name_or_pid: string | number): Awaitable<ProcessInfo?>
	--- Await immediate children only (not all descendants), capped at 5000.
	function children(self, pid: number): Awaitable<ProcessList>
	--- Send a signal to one positive local PID; OS/validation errors raise with kind/message/pid/signal.
	function signal(self, pid: number, signal: ProcessSignal): { pid: number, signal: string, signaled: boolean }
	--- Open and focus a Processes task-manager block beside the focused pane, or in a new tab if empty.
	function open(self): number
	--- Record a local PID and open a profile block beside focus; await the top 25 self-heavy functions.
	--- seconds defaults to 20 (1..3600). Unsupported profiling/OS errors fail the awaitable.
	--- Plugins use :next(function(result, err, cx) ... end); Carly uses await(cx.procs:profile(pid, opts)).
	function profile(self, pid: number, options: { seconds: number? }?): Awaitable<ProcessProfile>
end

--- Window only: command palette discovery and ordinary action dispatch.
--- Only for report_issue. Submit bypasses the dialog and sends text without a log or screenshot.
export type ReportArgs = {
	kind: ("issue" | "feature" | "performance")?,
	text: string?,
	submit: boolean?,
}

declare extern type ActionsCx with
	--- Lists all actions; optional query matches every word against id, label and group.
	function list(self, query: string?): { PaletteAction }
	--- Runs an id or unique exact label; errors on unknown or ambiguous names.
	function run(self, id_or_label: string, args: ReportArgs?): string
	--- Returns effective chord -> action ids in focus-resolution priority order.
	function keys(self): { [string]: { string } }
	--- Describes an exact action id, including current availability and key chords.
	function describe(self, id: string): PaletteAction
end

--- A local repository; pass this descriptor, its root, a pane id or a resolve spec to git methods.
export type GitRepo = {
	root: string, branch: string?, head: string?, upstream: string?,
	ahead: number, behind: number, operation: string?,
}
--- Either side of a changed path; rename sources and conflict kinds are preserved.
export type GitFile = {
	path: string, old_path: string?, staged: string?, unstaged: string?,
	staged_stat: { number }?, unstaged_stat: { number }?, conflict: string?,
}
--- Changed paths grouped by index, worktree and unmerged state; a path can occur on both sides.
export type GitStatus = {
	staged: { GitFile }, unstaged: { GitFile }, conflicts: { GitFile }, operation: string?,
}
--- What a review compares.
export type GitReviewSource =
	{ kind: "worktree", side: "unstaged" | "staged" }
	--- `base` is set when one was chosen.
	| { kind: "branch", tip: string, base: string? }
	| { kind: "commit", commit: string }
	| { kind: "range", oldest: string, newest: string }
--- Lines of the open diff, 1-based and inclusive; `quote` is the text of line `to`.
export type GitReviewLines = { side: "old" | "new", from: number, to: number, quote: string }
--- What a review block shows; `repo` is the repository's root (GitRepo.root), paths are repo-relative. `repo` and
--- `source` fit GitAnnotationSet as they are.
export type GitReview = {
	repo: string, source: GitReviewSource,
	--- The open file; nil while a source just switched to is still being read.
	path: string?,
	--- The picked lines, else the line the cursor is on; nil without a text diff, while Markdown shows rendered and in
	--- a file's history.
	lines: GitReviewLines?,
	--- Files marked reviewed in what it compares.
	viewed: { string },
}
--- Repository input: descriptor from repo(), path, local pane id, or session:resolve-style spec.
export type GitTarget = GitRepo | string | number
--- Inline note under line `to` of a displayed diff, 1-based; `from` starts an inclusive range, as in GitReviewLines.
--- Use the new path for a rename.
export type GitNoteSpec = {
	path: string,
	id: string,
	side: "old" | "new",
	from: number?,
	to: number,
	title: string?,
	text: string,
	tone: ("info" | "warning" | "error")?,
}
--- Match a selected changes source, a GitReviewSource or a looser one; use full commit ids and exact ref names.
export type GitAnnotationSource =
	{ kind: "worktree", side: ("staged" | "unstaged")? }
	| { kind: "commit", commit: string }
	| { kind: "range", oldest: string, newest: string }
	| { kind: "branch", tip: string, base: string? }
--- A plugin's replacement set on one Git or Review pane.
export type GitAnnotationSet = {
	--- The root of the repository the pane has to show, as GitReview.repo, GitRepo.root and GitChangedEvent.repo name
	--- it. Give it for a late result: a worktree `source` matches in every repository.
	repo: string?,
	source: (GitAnnotationSource | GitReviewSource)?,
	notes: { GitNoteSpec }?,
	files: { [string]: { badge: string } }?,
}
--- Desktop window only: git block reads and mutations; await in Carly, :next(fn) in plugins.
declare extern type GitCx with
	--- What the review in pane `pane` shows now, read at once (not an Awaitable); nil for a missing or remote pane or
	--- one that is not a review.
	function review(self, pane: number | string): GitReview?
	--- Finds a repository from path or local pane/spec (e.g. "@focused"), reporting branch/upstream/state.
	function repo(self, path_or_pane: GitTarget): Awaitable<GitRepo>
	--- Reads fresh staged, unstaged and conflict paths, including rename sources and per-side line counts.
	function status(self, repo: GitTarget): Awaitable<GitStatus>
	--- Reads graph history across refs (default 50, maximum 100000); path follows HEAD file renames.
	function log(self, repo: GitTarget, opts: { limit: number?, path: string? }?): Awaitable<{ any }>
	--- Returns unified patch text: default unstaged, staged=true for index, rev for one commit's patch.
	--- path is a literal repo-relative filename; staged and rev cannot be combined.
	function diff(self, repo: GitTarget, opts: { path: string?, staged: boolean?, rev: string? }?): Awaitable<string>
	--- Stages literal repo-relative paths (including untracked/deleted files); empty paths changes nothing.
	function stage(self, repo: GitTarget, paths: { string }): Awaitable<string>
	--- Unstages literal paths without changing worktree files; include both paths of a rename.
	function unstage(self, repo: GitTarget, paths: { string }): Awaitable<string>
	--- Commits staged changes with a full message; amend=true rewrites HEAD, not the worktree.
	function commit(self, repo: GitTarget, message: string, opts: { amend: boolean? }?): Awaitable<string>
	--- Lists local and remote branches with name/target/remote/upstream/ahead/behind/current/gone fields.
	function branches(self, repo: GitTarget): Awaitable<{ any }>
	--- Checks out a local/remote branch; detached=true checks out a revision without moving a branch.
	function checkout(self, repo: GitTarget, name: string, opts: { detached: boolean? }?): Awaitable<string>
	--- Creates and checks out a branch, at HEAD unless at names another revision.
	function create_branch(self, repo: GitTarget, name: string, opts: { at: string? }?): Awaitable<string>
	--- Stashes tracked and untracked changes, with an optional message.
	function stash_push(self, repo: GitTarget, opts: { message: string? }?): Awaitable<string>
	--- Applies and drops the stash at zero-based index (default newest, 0); conflicts fail normally.
	function stash_pop(self, repo: GitTarget, opts: { index: number? }?): Awaitable<string>
	--- Opens a git block (default focuses one in the tab); how uses native block placement.
	--- All mutations use the block's shared worker, undo journal and refresh; failures reject awaitables.
	function open(self, repo: GitTarget, opts: { how: How? }?): Awaitable<number>
	--- Plugins only: synchronously replaces this plugin's diff notes and file badges; {} clears.
	--- False for a missing, non-Git or remote pane or a repo or source mismatch. A diff note click, or Enter with a
	--- review's line cursor on it, emits annotation.
	function annotate(self, pane: number | string, spec: GitAnnotationSet): boolean
end

--- Description derived from the real preference's serde type, defaults and Rust docs.
export type SettingDescription = {
	type: string, enum: {string}?, range: {min: number, max: number}?,
	default: any, nullable: boolean, doc: string,
}

--- Window only: the whole persisted preferences tree; headless changes remain ephemeral.
declare extern type SettingsCx with
	--- Reads a dotted preference or subtree: get("carly.model"), get("sqlite.drop").
	function get(self, key: string): any
	--- Validates and applies one preference; returns its effective (clamped) value.
	--- Root keys match settings.json; terminal.font_size also aliases font_size. nil clears options.
	function set(self, key: string, value: any): any
	--- Atomically validates a dotted-key table or nested patch; returns effective preferences.
	--- Example: set_many({["carly.model"] = "@smol", notebook = {start_on_open = true}}).
	--- Unknown/type-invalid keys and overlapping paths fail before any changes.
	function set_many(self, values: {[string]: any}): {[string]: any}
	--- Lists every leaf's dotted key and current value; prefix filters without hiding any domain.
	--- Unset optional values stay present as tern.json.null; get(key) returns nil instead.
	function list(self, prefix: string?): {[string]: any}
	--- Describes type, enum spellings, clamp range, default and existing preference documentation.
	function describe(self, key: string): SettingDescription
	--- Lists installed theme ids; set theme_dark/theme_light to one to pin it (its dark or light look), nil to follow omp.
	function themes(self): {string}
	--- Lists the user's overrides (effective bindings are cx.actions:keys()).
	function keybinds(self): {[string]: string | {string}}
	--- Binds a shortcut or sequence to an action id or priority-ordered action ids.
	function bind(self, chord: string, actions: string | {string}): ()
	--- Leaves this shortcut to the program by writing an empty settings.keybinds override;
	--- reset(chord) restores its defaults instead.
	function unbind(self, chord: string): ()
	--- Drops this shortcut's override, however spelled, so its default bindings run again.
	function reset(self, chord: string): ()
end

--- An opaque VM-local connection id returned by cx.db:open; not a pane id.
export type Database = number

--- Exact SQL cells: NULL is tern.json.null, blobs are bytes, large integers are decimal text.
--- Nonfinite reals use {real = "inf" | "-inf"}; finite values are ordinary numbers.
export type DbCell = number | string | JsonNull
	| { integer: string } | { real: string } | { blob: { number } }

--- Positional query rows, aligned with columns even when cells are SQL NULL.
export type DbResult = {
	--- Result column names, in order.
	columns: { string },
	--- Returned rows, capped by query's limit.
	rows: { { DbCell } },
}

--- Options for opening an existing local SQLite database.
export type DbOpenOptions = {
	--- Defaults true; only explicit false permits exec, using a read-write SQLite connection.
	read_only: boolean?,
}

--- Options for a read-only row-producing query.
export type DbQueryOptions = {
	--- Maximum rows returned, default 1000; zero returns only column names.
	limit: number?,
}

--- Desktop window only: VM-owned SQLite connections, all work off the UI thread.
declare extern type DbCx with
	--- Opens an existing local file; relative paths use focused pane cwd (else home). Default read-only.
	function open(self, path: string, opts: DbOpenOptions?): Awaitable<Database>
	--- Lists main database's user tables and views by name, excluding SQLite internal objects.
	function tables(self, db: Database): Awaitable<{ string }>
	--- Returns a table or view's stored CREATE SQL; unknown names fail the awaitable.
	function schema(self, db: Database, table: string): Awaitable<string>
	--- Executes one row-producing read-only statement; writes are refused even on writable handles.
	function query(self, db: Database, sql: string, opts: DbQueryOptions?): Awaitable<DbResult>
	--- Runs SQL statements only for explicitly writable opens; SQLite failures fail the awaitable.
	--- Writes autocommit unless SQL explicitly begins a transaction; success returns tern.json.null.
	function exec(self, db: Database, sql: string): Awaitable<JsonNull>
end

--- A local Markdown path or the numeric id of an open board pane.
export type BoardSpec = string | number
--- Opaque model identity, not a row number; stable across edits, invalid after reload/reopen.
export type BoardId = string
--- New-card fields; subtasks can be strings or records. Omitted metadata is retained by edit.
export type BoardCardEdit = { text: string?, tags: {string}?, due: (string | false)? }
export type BoardNewCard = {
	lane: string, text: string, tags: {string}?, due: (string | false)?,
	subtasks: {string | {text: string, done: boolean?}}?,
}
--- Bounded common block-reader data, with addressable card and lane ids.
export type BoardSnapshot = {
	path: string, phase: string, open: number, done: number, first: number,
	total: number, more: number,
	lanes: {{id: BoardId, title: string?, complete: boolean, more: number,
		cards: {{id: BoardId, text: string, done: boolean, tags: {string}, due: string?}}}},
}
--- Desktop Markdown task boards; all except open return awaitables.
--- Carly uses await(...); plugins use :next(function(result, err, cx) ... end).
declare extern type BoardCx with
	--- Opens or reveals a board; relative paths use focused local cwd; returns its pane.
	function open(self, path: string, opts: {how: "default" | "beside" | "below" | "tab" | "pip" | "preview"}?): number
	--- Open boards plus task/Kanban Markdown files at local pane cwds and checkout roots.
	function boards(self): Awaitable<{{path: string, pane: number?, open: boolean}}>
	--- Reads the live model when open, disk otherwise; rows defaults 25 (max 500), from is a lane.
	--- Card/lane ids stay valid through API edits; external reloads or reopening invalidate them.
	function read(self, board: BoardSpec, opts: {rows: number?, from: number?, max_chars: number?}?): Awaitable<BoardSnapshot>
	--- Adds to a lane by exact title or id; tags omit #, due is YYYY-MM-DD, subtasks are optional.
	function add(self, board: BoardSpec, card: BoardNewCard): Awaitable<BoardId>
	--- Moves the card id from read/add; position is one-based without the card, default append.
	--- Moving into Done checks the card; moving out reopens it.
	function move(self, card: BoardId, lane: string, opts: {position: number?}?): Awaitable<boolean>
	--- Checks/reopens the card and follows the engine's done-lane movement.
	function check(self, card: BoardId, done: boolean): Awaitable<boolean>
	--- Replaces supplied fields only; tags={} clears tags, due=false clears due; keeps notes.
	function edit(self, card: BoardId, fields: BoardCardEdit): Awaitable<boolean>
	--- Removes the card with its notes and subtasks; mounted edits share normal Undo/autosave.
	function remove(self, card: BoardId): Awaitable<boolean>
	--- Inserts a titled lane; position is one-based, default append; returns its stable id.
	function add_lane(self, board: BoardSpec, opts: {title: string, position: number?}): Awaitable<BoardId>
	--- Renames a lane addressed by exact title or id; ambiguous titles require ids.
	function rename_lane(self, board: BoardSpec, lane: string, title: string): Awaitable<boolean>
	--- Removes a lane and all its cards; closed-file changes write atomically.
	function remove_lane(self, board: BoardSpec, lane: string): Awaitable<boolean>
end

--- Window only: shared browser automation, including snapshot and ref-based act.
declare extern type BrowserCx with
	--- Runs a tern browser op; await in Carly, :next(function(result, err, cx) ... end) in plugins.
	--- Carly and plugins share the same browser operations; snapshot/state/blocks/events are reads.
	--- Browser failures resolve with result.error; snapshot never enables Tern's driver/dialog policy.
	--- {op = "pick", block = id} waits for the user to click an element (Escape cancels):
	--- ok = {picked = {ref, selector, tag, role, name?, text?, value?, box}, url, title} or
	--- {cancelled = true, url, title}; act takes picked.ref.
	--- {op = "open", owner = id, url?, corner?, width?, height?, profile?, show?} answers {block, url};
	--- show = false opens it parked (never on screen, no focus), live at width x height.
	function call(self, op: { [string]: any }): Awaitable<BrowserResult>
end

--- A display on this machine; its stable id can be passed to share.
export type ScreenDisplay = {
	id: string, name: string, width: number, height: number, scale: number, primary: boolean,
}
--- Window only: discover displays and share them in screen panes.
declare extern type ScreenCx with
	--- Lists local display ids/names/pixel sizes; await in Carly or use :next in plugins.
	function displays(self): Awaitable<{ScreenDisplay}>
	--- Shares display id (nil or "main" picks primary); how is "view" (default) or "control".
	function share(self, display: string?, opts: {how: "view" | "control"}?): number
	--- Stops sharing by closing the screen pane; accepts an id or session resolve spec.
	function stop(self, pane: number | string): ()
	--- Returns phase, host, display, control, frame and failure for a screen pane.
	function status(self, pane: number | string): {[string]: any}
end

--- Window only: a picture-in-picture corner.
export type Corner = "tl" | "tr" | "bl" | "br"
--- Window only: a tab menu color label.
export type TabColor = "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "purple" | "pink"
--- Reveal a result (default true); plugins and Carly share the same defaults.
export type Reveal = { focus: boolean? }
--- Window only: `cx.layout:float` options. `size = {w, h}` sets its glance size (focusing still grows it): each
--- value up to 1 is that share of the frame it floats over, above 1 about that many terminal cells (columns wide,
--- rows tall); the layout clamps it to the frame.
export type FloatOpts = { focus: boolean?, size: { number }? }
--- Window only: where `cx:new_block` opens its block. `target`/`dir` split that pane on that side (target default
--- the focused pane, dir default right; with how beside or default); `ratio` (0 to 1, exclusive) is the block's
--- share of the split it opens in, set before it shows, so it appears at that width with no resize.
export type BlockOpts = { focus: boolean?, target: number?, dir: Dir?, ratio: number? }
--- Window only: a named session and its ordered tabs.
export type SessionInfo = { id: number, name: string, current: boolean, locked: boolean, tabs: { number } }
--- A split tree: pane and its kind at a leaf; id, [1] left/top and [2] right/bottom at a split.
export type TabTree = { pane: number?, kind: PaneKind?, id: number?, split: ("right" | "down")?, ratio: number?, [number]: TabTree }
--- A floating block and its tiled owner.
export type Float = { pane: number, kind: PaneKind?, over: number, corner: Corner }
--- A tab's current tree, floats, zoom and focused block.
export type TabLayout = { tab: number, root: TabTree, floats: { Float }, zoomed: boolean, focus: number }
--- Every tab's arrangement and parked panes, not programs; restore refuses after blocks open or close.
declare extern type LayoutSnapshot with end
--- A regrouping target; blocks may be ids or resolve specs (parked blocks are dealt into it), empty
--- means rename-only.
export type TabGroup = {
	tab: (number | string)?,
	name: string?,
	color: TabColor?,
	blocks: { number | string },
	split: ("columns" | "rows" | "grid")?,
}
--- Regroups one session; unmentioned blocks stay put, or move to one final Other tab.
export type Arrange = { session: (number | string)?, tabs: { TabGroup }, rest: ("keep" | "last")? }
--- A resulting tab, in one-based session order.
export type TabArrangement = { id: number, position: number, name: string, blocks: { number } }

--- A tab, as `tern.chrome.tab_title` and `cx.session:tabs()` see it.
export type TabInfo = {
	--- Tab id.
	id: number,
	--- Its session, color, one-based position and focused block (also formatter cache keys).
	session: number,
	color: TabColor?,
	position: number,
	pane: number,
	--- Name the user gave it.
	name: string?,
	--- Focused pane's working directory (`""` when unknown).
	cwd: string?,
	--- Focused pane's program.
	program: string,
	--- Focused pane's title.
	title: string,
	--- Number of panes.
	panes: number,
	--- Whether a command is running in it.
	busy: boolean,
}

--- Window only: the window being titled, as a table of its state.
export type WindowInfo = { [string]: any }

--- Window only: a segment of the plugins' status, shown in the widget bar's "Plugin segments" widget.
export type StatusSegment = {
	--- Its text.
	text: string,
	--- Named icon.
	icon: string?,
	--- Tone (`"muted"`, `"error"`, …).
	tone: string?,
	--- Action name run on click (`"new_tab"`, `"plugin.<id>.<cmd>"`).
	command: string?,
}

--- How a widget draws: its text alone, or a bar, ring or sparkline before it.
export type WidgetStyle = "text" | "bar" | "ring" | "graph"

--- A widget a plugin offers the widget bar (`tern.chrome.widget`), from either half.
export type WidgetSpec = {
	--- Its name in the bar's editor.
	name: string,
	--- What it shows, under its name in the editor.
	description: string?,
	--- Named icon drawn before it: the package's own (`[icons]`) first, then Tern's; raises when unknown.
	icon: string?,
	--- The styles the user may pick, the first the default; default `{ "text" }`. Raises on an unknown word.
	styles: { WidgetStyle }?,
	--- What it shows; nil shows nothing. A pure formatter: 4 ms. In a window half it gets the focused pane (nil
	--- when no pane is focused) and is cached per input like the other chrome formatters; in the host half it
	--- gets nil and runs when the widget is registered and at each `tern.chrome.refresh`.
	render: (pane: StatusPaneInfo?) -> WidgetView?,
}

--- What a widget's `render` shows. A field of the wrong type fails the render.
export type WidgetView = {
	--- Its text (may be empty).
	text: string,
	--- Named icon, in place of the declared one.
	icon: string?,
	--- Tone (`"accent"`, `"muted"`, `"error"`, …; the widget's `data-tone`).
	tone: string?,
	--- Tooltip.
	title: string?,
	--- Action name run on click (`"new_tab"`, `"plugin.<id>.<cmd>"`).
	command: string?,
	--- How full the `bar` and `ring` styles draw, 0–1 (clamped).
	value: number?,
	--- The `graph` style's samples, 0–1 each (clamped), oldest first; the newest 120 are kept.
	series: { number }?,
	--- The hover card's rows, in place of `title`'s lines; the first 32 are kept. A row that breaks a bound
	--- below is left out (and logged) without failing the render; a `card` that isn't a list fails it.
	card: { WidgetCardRow }?,
}

--- A row of a widget's hover card.
export type WidgetCardRow = {
	--- The row's id (1–64 characters): its buttons' and its slider's `widget_action` events carry it as `row`,
	--- and its element `data-id`. Required with `actions` or `slider`.
	id: string?,
	--- Label before the text (≤ 200 characters); a heading row's shows quiet at its right.
	label: string?,
	--- Its text (≤ 200 characters). Required unless the row has a `chart`, `tabs` or a `slider`.
	text: string?,
	--- Link the text opens as a plugin view's `href` span does (⌘-click, PC Ctrl-click): an http(s) URL with a
	--- host, a `file:` URL, or a `tern-<plugin>:` URL `tern.route.link` handlers claim.
	href: string?,
	--- Tone of the text (`"accent"`, `"muted"`, `"ok"`, `"warn"`, `"error"`; the row's `data-tone`).
	tone: string?,
	--- Up to 3 small buttons after the text (6 with `tabs`).
	actions: { WidgetCardButton }?,
	--- The row heads a new section of the card: a hairline above it, its text as the section's heading.
	heading: boolean?,
	--- Its `actions` draw as tabs across the row (Tern's segmented control), the `selected` one current.
	tabs: boolean?,
	--- A meter on a line under the label and text: how full, 0–1 (clamped); tone `"warn"` or `"error"` tints it.
	meter: number?,
	--- A chart on a line under the label and text.
	chart: WidgetCardChart?,
	--- A slider at the row's end (on a line under the text when the row has one): letting it go after a click or
	--- a drag delivers `widget_action` with `act = "change"` and the step's `value`.
	slider: WidgetCardSlider?,
}

--- A button of a widget card's row: a click delivers `widget_action` to the plugin.
export type WidgetCardButton = {
	--- The action id (1–64 characters), the event's `act`.
	id: string,
	--- Its label (1–64 characters).
	label: string,
	--- It is the current one: the current tab of a `tabs` row, a pressed button otherwise.
	selected: boolean?,
}

--- A chart under a widget card's row: the `chart` element's `bars` or `spark` series.
export type WidgetCardChart = {
	--- `"bars"` (default; 2 lines tall) or `"spark"` (1 line tall).
	kind: ("bars" | "spark")?,
	--- One bar per entry, in order; the newest 120 are kept. A bare number is `{ value = n }`.
	series: { WidgetCardBar | number },
	--- Up to 4 dashed lines across the chart (a budget, a target).
	marks: { WidgetCardBar | number }?,
	--- The value domain's bottom (default 0) and top (default the largest value or mark); finite numbers.
	min: number?,
	max: number?,
}

--- A slider on a widget card's row, as a view's `slider` element takes its track: a value on `min`..`max`
--- in `step`s, its text beside the track. A slider over more than 1001 steps leaves the row out.
export type WidgetCardSlider = {
	--- The value it shows (put on the nearest step).
	value: number,
	--- The track's lowest value (default 0).
	min: number?,
	--- The track's highest value (default 100; at least `min`).
	max: number?,
	--- How far one step moves it (above 0; default a hundredth of the span's order of magnitude: 1 over 0–100,
	--- 0.01 over 0–1).
	step: number?,
	--- How the value reads: `"number"` (default; the step's decimals, then `unit`), `"percent"` (0.72 reads
	--- `72%`) or `"duration"` (milliseconds as `1.2 s`).
	format: ("number" | "percent" | "duration")?,
	--- Unit after a `"number"` value (≤ 64 characters).
	unit: string?,
}

--- A bar of a widget card's chart, or a mark across it.
export type WidgetCardBar = {
	value: number,
	--- What it is (≤ 200 characters): its tooltip without a `title`.
	label: string?,
	--- Its tooltip (≤ 200 characters).
	title: string?,
	--- Fills it in place of the chart's color (`"accent"`, `"muted"`, `"ok"`, `"warn"`, `"error"`).
	tone: string?,
}

--- A click on a button of a widget's card, or the value its slider was let go at
--- (`tern.on("widget_action", …)`): in the half that offers the widget (the window half when both do).
export type WidgetActionEvent = {
	--- The widget's id within the plugin.
	widget: string,
	--- The row's `id`.
	row: string,
	--- The button's `id`; `"change"` for the row's slider.
	act: string,
	--- The value the row's slider ended on; nil for a button.
	value: number?,
	--- Host only: the key of the window it came from, when known.
	window: string?,
	--- Host only: the sending client's connection, when known (see `PaneEvent.client`).
	client: number?,
}

--- Host only: a message from this plugin's window half (`cx.hosts:send`), for `tern.on("message", …)`. The first
--- hook to return a value other than nil answers it, or one answers later with `ev:reply(value)` (after a process,
--- a timer); later answers are dropped.
export type HostMessage = {
	--- What the window sent, decoded from JSON.
	data: any,
	--- The sending window's key, when it is a window of another process.
	window: string?,
	--- Answers the window's call with `value` (JSON-able).
	reply: (self: HostMessage, value: any) -> (),
}

--- A zero-based position as language servers count it: `character` counts UTF-16 code units.
export type EditorPosition = { line: number, character: number }

--- Window only: the pointer rests on a word in a native file editor (`tern.on("editor_hover", …)`), or the Hover
--- command runs at the caret. Every plugin's handlers hear it; the first `ev:reply` fills the hover card, in place of
--- the language server's. Answer later (after `tern.process.run`, a timer or a `cx` call) while the hover is current:
--- it ends when the pointer leaves the word, the text changes or the pane closes.
export type EditorHover = {
	--- The file pane.
	pane: number,
	--- The file's host name.
	host: string,
	--- The file's path, absolute on its host.
	path: string,
	--- The file's `file://` URI.
	uri: string,
	--- Its language server language id (`"rust"`, `"swift"`), when Tern knows one.
	language: string?,
	--- The text version the position belongs to.
	revision: number,
	--- The byte offset under the pointer, from 0.
	byte: number,
	--- The word under the pointer (letters, digits and `_`).
	word: string,
	--- Where the pointer rests.
	position: EditorPosition,
	--- The word's start and end on its line.
	range: { start: EditorPosition, ["end"]: EditorPosition },
	--- The editor's whole text, unsaved changes included; nil once the text changed.
	read: (self: EditorHover) -> string?,
	--- Shows `markdown` in the hover card, anchored to the word; false when the hover ended, another reply came
	--- first or `markdown` is blank.
	reply: (self: EditorHover, markdown: string) -> boolean,
}

--- Window only: the Files pane as a `tern.files.button` handler sees it.
export type FilesInfo = {
	--- The folder the pane shows, absolute on its host; nil when it shows none.
	root: string?,
	--- That folder's host name (`""` without a folder).
	host: string,
	--- Absolute paths of the selected rows (a selected folder stands for its selected descendants), else the
	--- cursor row's; may be empty.
	selection: { string },
	--- The tab the pane shows.
	tab: "files" | "changes" | "refs",
}

--- Window only: a Files pane header button for `tern.files.button`.
export type FilesButtonDef = {
	--- Id within the plugin (`data-id` on the button).
	id: string,
	--- Tooltip and accessible name.
	title: string,
	--- Named icon (default and unknown: `puzzle`).
	icon: string?,
	--- Runs on click.
	run: (files: FilesInfo, cx: WindowCx) -> (),
}

--- Window only: a git block's repository as a `tern.git.button` handler sees it.
export type GitInfo = {
	--- The git block's pane id; nil from the Files pane's Changes tab.
	pane: number?,
	--- The repository's root, absolute on its host.
	root: string,
	--- That host's name.
	host: string,
}

--- Window only: a changed file as a `tern.git.file_item` handler sees it.
export type GitFileInfo = GitInfo & {
	--- The file, relative to `root`.
	path: string,
}

--- Window only: picked diff lines as a `tern.git.line_item` handler sees them.
export type GitLinesInfo = GitFileInfo & {
	--- The side the numbers count on: `new` when any picked line is there, else `old` (only removed lines).
	side: "old" | "new",
	--- The first picked line, from 1.
	from: number,
	--- The last picked line; lines between the two may be unpicked.
	to: number,
}

--- Window only: a git toolbar button or menu item for `tern.git`.
export type GitEntryDef<Info> = {
	--- Id within the plugin, for this function (`data-id` on a button).
	id: string,
	--- A button's tooltip and accessible name, a menu item's label.
	title: string,
	--- Named icon (default and unknown: `puzzle`).
	icon: string?,
	--- Runs on click.
	run: (info: Info, cx: WindowCx) -> (),
}

--- Window only: a palette command for `tern.command`.
export type CommandDef = {
	--- Id; the action name is `plugin.<plugin>.<id>`.
	id: string,
	--- Palette label.
	title: string,
	--- Optional hint in Settings › Keyboard.
	description: string?,
	--- Named icon: the package's own (`[icons]`) first, then Tern's; unknown is `puzzle`.
	icon: string?,
	--- Palette group (default: the plugin name).
	group: string?,
	--- One of this plugin's blocks (`<plugin>.<block>`), or a built-in one: `"git"` or `"file"`. The
	--- command and its keys apply only while that block has focus and no text field in it has the caret
	--- (a file's editor is not one). Hidden from the palette elsewhere. In a built-in block, default
	--- `keys` need `cmd` on Apple keyboards and `ctrl` on PC keyboards, and never replace Tern's or
	--- the block's own.
	block: string?,
	--- Default chords (`"cmd+shift+h"`, `"ctrl+a>c"`).
	keys: { string }?,
	--- Whether the row shows now (4 ms budget).
	available: ((cx: WindowCx) -> boolean)?,
	--- Runs the command.
	run: (cx: WindowCx) -> (),
}

--- Window only: a file open that `tern.route.open` may claim.
export type OpenRequest = {
	--- Absolute path.
	path: string,
	--- 1-based line to reveal.
	line: number?,
	--- 1-based column to reveal.
	col: number?,
	--- Host the file lives on.
	host: string,
	--- Where it opens.
	how: How,
	--- What asked for it.
	origin: Origin,
}

--- Window only: a link click that `tern.route.link` may claim.
export type LinkRequest = {
	--- The URL.
	url: string,
	--- Pane the link is in.
	pane: number,
	--- Modifiers held: `cmd`, `alt`, `shift`, `ctrl`.
	mods: { cmd: boolean, alt: boolean, shift: boolean, ctrl: boolean },
}

--- Window only: a route's answer, with one of `block`, `url`, `path` or `handled` set; returning nil runs the built-in, as
--- does a route that raises or overruns its 50 ms budget (an error toast says so).
export type RouteDecision = {
	--- Opens a plugin block of this kind (`"plugin.kind"`) instead, on the file's host (`route.open`) or the clicked
	--- pane's (`route.link`); when no Ready plugin there defines it, an error toast names the kind and host.
	block: string?,
	--- Launch arguments of that block.
	args: { string }?,
	--- Opens this URL instead.
	url: string?,
	--- Rewrites the path, then runs the built-in open.
	path: string?,
	--- Where the rewritten path opens.
	how: How?,
	--- True when the plugin handled it; nothing else runs (`tern open` succeeds without a block for that file).
	handled: boolean?,
}

--- Window only: what a new pane runs (default: a shell).
export type Launch = {
	--- Working directory.
	cwd: string?,
	--- Shell command line to run.
	command: string?,
	--- Plugin block kind (`"plugin.kind"`).
	block: string?,
	--- Block launch arguments.
	args: { string }?,
}

--- Window only: a workspace tab for `cx.layout:tab`; `[1]` and `[2]` are the two sides of `split`.
export type TabSpec = {
	--- Working directory.
	cwd: string?,
	--- Tab name.
	name: string?,
	--- Direction of the split between `[1]` and `[2]`.
	split: Dir?,
	--- The first subtree's share (default one half).
	ratio: number?,
	--- What this leaf runs.
	launch: Launch?,
	--- `[1]` and `[2]`: the sides of `split`.
	[number]: TabSpec,
}

--- `command_started` payload: a shell began running a command line.
export type CommandStartedEvent = {
	--- Pane id.
	pane: number,
	--- The command line as the shell's OSC 133;C reports it (typed, not alias-expanded).
	line: string,
	--- Host only: the shell's working directory, when known.
	cwd: string?,
}

--- `command_finished` payload: the command line ended (fires only when its start was seen).
export type CommandFinishedEvent = {
	--- Pane id.
	pane: number,
	--- The command line.
	line: string,
	--- Its exit status.
	status: number,
	--- How long it ran, in milliseconds.
	took_ms: number,
}

--- `cwd` payload: a pane's working directory changed.
export type CwdEvent = {
	--- Pane id.
	pane: number,
	--- The new directory.
	path: string,
}

--- `title` payload: a pane's title changed.
export type TitleEvent = {
	--- Pane id.
	pane: number,
	--- The new title.
	title: string,
}

--- Host only: `pane_exited` payload: a pane's program exited.
export type PaneExitedEvent = {
	--- Pane id.
	pane: number,
	--- Exit status.
	status: number,
}

--- `process_exit` payload: a `tern.process.run` or `tern.process.spawn` child ended after the VM that started it was
--- gone (a reload, or a daemon upgrade in place), so its callbacks went with that VM.
export type ProcessExitEvent = {
	--- Its process id.
	pid: number,
	--- Exit code; -1 when killed (timeout) or ended by a signal.
	status: number,
	--- The last 64 KiB of its stdout.
	stdout: string,
	--- The last 64 KiB of its stderr.
	stderr: string,
	--- True when `timeout_ms` elapsed and the process was killed.
	timed_out: boolean,
}

--- Window only: `focus` payload: the focused pane changed.
export type FocusEvent = {
	--- Focused pane id.
	pane: number,
	--- Its tab id.
	tab: number,
}

--- Window only: `agent_finished` payload: an agent's turn ended, or the agent did. A turn that ends while a
--- prompt waits for the agent is not reported.
export type AgentFinishedEvent = {
	--- Pane id.
	pane: number,
	--- "done" or "failed" as it reported, "exited" when its program exited, "closed" when its block closed.
	result: "done" | "failed" | "exited" | "closed",
}

--- Window only: `agent_state` payload: an agent's state, as `cx.agents:list()` gives it, changed.
export type AgentStateEvent = {
	--- Pane id.
	pane: number,
	--- Its state at the last look; nil for an agent new since.
	old: ("working" | "waiting_input" | "idle" | "exited")?,
	--- Its state now.
	new: "working" | "waiting_input" | "idle" | "exited",
}

--- Window only: `review_changed` payload: a review of a local repository opened, or shows another source, side or
--- file, or other files marked reviewed. `cx.git:review(ev.pane)` reads what it shows now.
export type ReviewChangedEvent = {
	--- The review's pane id.
	pane: number,
}

--- Window only: `git_changed` payload: the refs, working tree or running operation of a local repository Tern
--- follows changed. `cx.git:repo(ev.repo)` and `cx.git:status(ev.repo)` read it now.
export type GitChangedEvent = {
	--- The repository's root, as GitRepo.root and GitReview.repo name it.
	repo: string,
}

--- Window only: `float_moved` payload: a drag or throw let a floating block go. Keyboard moves and plugin calls
--- don't fire it.
export type FloatMovedEvent = {
	--- The floating block.
	pane: number,
	--- Its tab id.
	tab: number,
	--- The block it floats over, or docked beside.
	over: number,
	--- The corner of `over` it snapped to; nil when it docked.
	corner: Corner?,
	--- The edge it slid off, leaving an edge tab (it keeps `corner` to come back to).
	stashed: ("left" | "right")?,
	--- Docked into the split tree on that side of `over`: it no longer floats.
	docked: Dir?,
}

--- Window only: `split_resized` payload: the user moved a split (dragged or double-clicked a divider, a resize
--- chord, or Even out splits); one event per split that changed. `cx.layout` calls (`set_ratio`, `even`,
--- `resize`) don't fire it; a command a plugin runs through `cx:command` (Even out splits) does.
export type SplitResizedEvent = {
	--- The tab id.
	tab: number,
	--- The split's id, as `cx.session:layout` gives it.
	split: number,
	--- Its first side's share now, as `cx.session:layout` gives it.
	ratio: number,
}

--- Window only: `zoom_changed` payload: a tab's focused block began or stopped filling the tab, whatever did it.
export type ZoomChangedEvent = {
	--- The tab id.
	tab: number,
	--- Zoomed now.
	zoomed: boolean,
}

--- Window only: `session_ended` payload: a session went away (closed here or elsewhere, `tern kill session`, or
--- an `--end-on-success` block that exited 0). A shown one's window already shows the session it showed before.
export type SessionEndedEvent = {
	--- Session id, as `cx.session:sessions()` gave it.
	session: number,
	--- Its name.
	name: string,
	--- This window showed it when it ended.
	shown: boolean,
}

--- Window only: `budget` payload: one of this plugin's own hooks paused for running over its budget, or resumed.
export type BudgetEvent = {
	--- The hook: "timer", "command <id>", "status", an event name, ….
	hook: string,
	state: "paused" | "resumed",
	--- The budget it ran over, in ms ("paused" only).
	ms: number?,
	--- How long it is paused, in ms ("paused" only).
	paused_ms: number?,
}

--- Window only: `pane_created` / `pane_closed` payload; both fire for every pane kind.
export type PaneLifecycleEvent = {
	--- Pane id.
	pane: number,
}

--- Window only: `tab_created` / `tab_closed` payload.
export type TabEvent = {
	--- Tab id.
	tab: number,
}

--- `tern.json.null`: stands for JSON null in tables (Lua nil can't).
declare extern type JsonNull with end

--- A pending `tern.timer`.
declare extern type TimerHandle with
	--- Cancels the timer; no effect once it fired.
	function cancel(self): ()
end

--- Host only: the `cx` of lenses and host hooks; effects go to every window of the pane's window key.
declare extern type EffectCx with
	--- Shows a toast; `sub` is a secondary line.
	function toast(self, level: ToastLevel, text: string, sub: string?): ()
	--- Opens a file path or URL through the window's `route.link`, then `route.open` with origin `link`. While
	--- handling a block or lens event (or key), it acts in the window that sent it; `window` names a window key
	--- whose windows act instead.
	function open(self, target: string, opts: { window: string? }?): ()
	--- Copies `text` to the clipboard.
	function copy(self, text: string): ()
end

--- What a block says it is doing (`cx:status`), as a program does with OSC 7501.
export type BlockState = "idle" | "working" | "blocked" | "done" | "error"

--- Details of `cx:status`.
export type BlockStatus = {
	--- A line saying what or why (at most 2048 bytes).
	msg: string?,
	--- What a `blocked` block waits on.
	kind: ("permission" | "question" | "auth")?,
	--- How far a `working` or `blocked` block got, 0–100; without it progress is indeterminate.
	progress: number?,
}

--- Host only: the `cx` of a plugin block.
declare extern type BlockCx extends EffectCx with
	--- Pane id.
	pane: number
	--- Working directory, when known.
	cwd: string?
	--- Width in cells.
	cols: number
	--- Height in cells.
	rows: number
	--- Re-renders the view (after changes from timers or processes).
	function render(self): ()
	--- Runs `save` and persists the result now.
	function save(self): ()
	--- Ends the block with exit `code`.
	function exit(self, code: number): ()
	--- Sends raw TSP frame ops. `{ "focus", id }` gives an `editor` or `input` the caret; `{ "focus", tern.json.null }`
	--- (or a node of another kind) leaves no field focused and ends the user's typing: a touch keyboard goes down.
	function frame(self, ops: { any }): ()
	--- Stores `bytes` of type `mime` (`"image/png"`); returns the blob id for an `image` node's `blob` prop.
	function blob(self, bytes: string, mime: string): string
	--- Says what the block is doing, as a program does with OSC 7501: its tab, the inbox and the Agents widget show
	--- it, and a `working` or `blocked` block asks before its pane closes. nil clears it. Bad states, kinds and a
	--- `msg` over its limit raise.
	function status(self, state: BlockState?, opts: BlockStatus?): ()
end

--- A running child of `tern.process.spawn`.
declare extern type Child with
	--- Its process id.
	pid: number
	--- Queues `data` for the child's stdin; raises once stdin was closed or the child ended.
	function write(self, data: string): ()
	--- Closes the child's stdin after what `write` queued: the child reads the end of its input.
	function close_stdin(self): ()
	--- Ends the child: "terminate" (the default) asks it to (SIGTERM), "interrupt" is ⌃C (SIGINT) and "kill" cannot
	--- be refused (SIGKILL). On Windows each ends the process at once. No effect once it ended.
	function kill(self, signal: ("terminate" | "interrupt" | "kill")?): ()
end

--- A persistent window-authored canvas; view and md are mutually exclusive.
export type CanvasSpec = {
	--- Header title (80 characters maximum).
	title: string,
	--- Drawn root node; input, editor and image kinds are not allowed.
	view: Node?,
	--- Markdown alternative to view.
	md: string?,
	--- Optional bottom bar.
	dock: Node?,
	--- Purpose and authorized actions (2000 characters maximum).
	about: string?,
	--- Placement, default beside.
	how: How?,
	--- Focuses the new pane by default; false preserves shown focus.
	focus: boolean?,
	--- Pane to split (default the focused pane when dir is given); needs how beside or default.
	target: number?,
	--- Side of target the canvas takes (default right when target is given).
	dir: Dir?,
	--- The canvas's share (0 to 1, exclusive) of the split it opens in, set before it shows: a sidebar opens
	--- straight at its saved width. Kept above the minimum pane size; ignored when it opens in a tab of its own.
	ratio: number?,
}

--- An owner-only canvas update; paths refer to keys within the supplied view.
export type CanvasChange = {
	--- New header title.
	title: string?,
	--- New purpose and authorized actions.
	about: string?,
	--- Replaces the drawn view.
	view: Node?,
	--- Markdown alternative to view.
	md: string?,
	--- Replaces the bottom bar.
	dock: Node?,
	--- Replaces keyed nodes; false removes; new keys append under an existing parent.
	set: { [string]: Node | false }?,
}

--- Canvas metadata; list omits the potentially large view and dock.
export type CanvasInfo = {
	--- Pane id.
	pane: number,
	--- Header title.
	title: string,
	--- Purpose and authorized actions.
	about: string,
	--- Creating plugin id, or carly.
	owner: string,
	--- Current drawn root.
	view: Node?,
	--- Current bottom bar.
	dock: Node?,
}

--- A canvas action delivered only to the owner's handlers in this window.
export type CanvasAction = {
	--- Canvas pane.
	pane: number,
	--- Named action.
	act: string,
	--- Clicked node's visible text, quoted as data in Carly's fallback turn.
	text: string?,
	--- Canvas title.
	title: string?,
	--- Purpose and authorized actions.
	about: string?,
	--- Action node id: the container on reorder, or the target on drop.
	node: string,
	--- Item id when the action names one, including the moved child's id on reorder or drop.
	item: string?,
	--- Action value: a 0-based index on reorder, "before" or "after" on drop.
	value: (string | number)?,
	--- Held modifiers.
	mods: { string }?,
	--- Creating owner.
	owner: string,
}

--- Window only: `canvas_resized` payload: the user let go of a split they dragged (or reset) in a canvas this plugin
--- owns. The canvas already keeps `sizes` as that split's `sizes`.
export type CanvasResized = {
	--- Canvas pane.
	pane: number,
	--- Creating owner.
	owner: string,
	--- The split's node id, as a click reports it (`main.regions`).
	node: string,
	--- One share per pane, as drawn, summing to 1.
	sizes: { number },
}

--- A native or Ready plugin block available on the current host.
export type BlockTypeInfo = {
	--- Fully qualified block kind.
	kind: string,
	--- Display title.
	title: string,
	--- Tern icon name; a package's own icon reads `puzzle`.
	icon: string,
	--- Whether the palette offers creation.
	palette: boolean,
	--- Whether the block has its tab to itself.
	fullscreen: boolean,
}

--- A one-based inclusive span of lines touched by a document edit.
export type DocRange = { from: number, to: number }
--- A parsed Markdown heading (ATX or setext; fenced code is excluded).
export type DocHeading = { title: string, level: number, line: number }
--- A case-sensitive literal match; columns count Unicode characters, starting at one.
export type DocMatch = { line: number, column: number, text: string }
--- Exactly one editing form: literal replace, insert before a line, or append to a section.
export type DocEdit = { find: string, replace: string, all: boolean? }
	| { line: number, insert: string } | { heading: string, append: string }

--- Desktop text/Markdown documents; paths resolve like file opens, relative to focused cwd.
--- One-based lines and Unicode scalar columns, end exclusive. Columns are absent for unreadable targets.
export type LspLocation = { path: string, line: number, col: number?, end_line: number, end_col: number? }
--- The server's hover text and optional range, in the same coordinates as LspLocation.
export type LspHover = { contents: string, kind: "markdown" | "plaintext", line: number?, col: number?, end_line: number?, end_col: number? }

--- Desktop only. Requires the lsp grant. Absolute local paths and one-based lines and Unicode scalar columns.
--- Positions use the text sent to the server, including unsaved edits. A timeout cancels the query.
declare extern type LspCx with
	--- Definition targets for the symbol at this position.
	function definition(self, path: string, line: number, col: number): Awaitable<{LspLocation}>
	--- References to this symbol, including its declaration by default.
	function references(self, path: string, line: number, col: number, include_declaration: boolean?): Awaitable<{LspLocation}>
	--- Hover documentation or nil when there is none.
	function hover(self, path: string, line: number, col: number): Awaitable<LspHover?>
end

--- Async methods use the live buffer when open (undo/dirty/autosave), atomic disk writes otherwise.
declare extern type DocsCx with
	--- Opens a document and returns its pane; line is one-based; how defaults to default.
	function open(self, path: string, opts: { how: How?, line: number? }?): number
	--- Reads exact text including unsaved edits and line endings; from defaults to 1, lines to all.
	function read(self, path: string, opts: { from: number?, lines: number? }?): Awaitable<string>
	--- Parses Markdown headings with visible titles, levels and one-based source lines.
	function outline(self, path: string): Awaitable<{DocHeading}>
	--- Replaces the whole text; creates a missing disk file (parent directory must exist).
	function write(self, path: string, text: string): Awaitable<DocRange>
	--- Replaces first/all literal matches, inserts before line, or appends before next same/higher heading.
	--- Heading is its visible title; missing/duplicate headings and missing find text fail without edits.
	function edit(self, path: string, spec: DocEdit): Awaitable<DocRange>
	--- Appends exact text at end; returns the affected inclusive line range.
	function append(self, path: string, text: string): Awaitable<DocRange>
	--- Saves an open buffer and waits for confirmation; closed existing files need no save.
	function save(self, path: string): Awaitable<boolean>
	--- Creates a session-owned note seeded with '# title', then markdown; returns its pane.
	function new_note(self, title: string, markdown: string): number
	--- Finds case-sensitive literal matches in the live document, with line, column and line text.
	function search(self, path: string, query: string): Awaitable<{DocMatch}>
end

--- Persistent panels of UI nodes (`tern.canvas` blocks), capped at 256 KiB per update, 2000 nodes
--- and depth 32. Not whiteboards: canvas blocks (kind `canvas`) are `cx.whiteboard`'s.
declare extern type CanvasCx with
	--- Opens an owner-tagged canvas; unavailable hosts return nil and an error. Unknown fields raise.
	function open(self, spec: CanvasSpec): (number?, string?)
	--- Validates and updates an owned canvas; unknown fields and an empty change raise.
	function set(self, pane: number, change: CanvasChange): ()
	--- Reads any owner's canvas from this window's replica.
	function get(self, pane: number): CanvasInfo?
	--- Lists canvas metadata without view or dock.
	function list(self): { CanvasInfo }
	--- Scrolls a canvas's pane to the Markdown heading `target` names, by its text or a link's fragment
	--- (GitHub's anchors: `notes-1` is the second `Notes`); `false` and why when it draws no such heading.
	--- Exactly one field; a pane that is no canvas raises.
	function reveal(self, pane: number, target: CanvasReveal): (boolean, string?)
end

--- What `cx.canvas:reveal` scrolls to: a heading by its `heading` text (`"Setup guide"`), or by a link's
--- `anchor` (`"setup-guide"`, `"#setup-guide"`).
export type CanvasReveal = { heading: string?, anchor: string? }

--- A whiteboard page area in page units (one view px at 100%).
export type WhiteboardArea = { x: number, y: number, w: number, h: number }

--- What `cx.whiteboard:read` lists: shapes by id (with what is inside them) or meeting `area`.
export type WhiteboardQuery = {
	ids: { string }?,
	area: WhiteboardArea?,
	--- Most shapes listed (default 200, at most 2000).
	max_shapes: number?,
}

--- One whiteboard shape as read; fields at their default are left out.
export type WhiteboardShape = {
	--- 16 hex digits.
	id: string,
	--- rect, ellipse, diamond, triangle, text, arrow, line, polygon, curve, ink, highlight, image or group.
	type: string,
	--- The page box of its frame.
	x: number, y: number, w: number, h: number,
	--- Clockwise degrees.
	rotation: number?,
	text: string?,
	--- Palette name (`blue`, `pale slate`) or `#rrggbb`; fill `none` when cleared.
	color: string?, fill: string?,
	width: number?, dash: string?, font_size: number?, size: number?, opacity: number?,
	start_head: string?, end_head: string?, route: string?,
	--- Arrow and line ends: the shape an end attaches to, else its page point {x, y}.
	from_shape: string?, to_shape: string?, from_point: { number }?, to_point: { number }?,
	--- Point count of a polygon, curve or ink stroke.
	points: number?,
	closed: boolean?,
	--- A group's child count.
	children: number?,
	--- The group the shape is in.
	group: string?,
	locked: boolean?,
}

--- A whiteboard as read.
export type WhiteboardState = {
	--- Pane id.
	block: number,
	look: string,
	paper: string,
	--- The page area the user sees now, and its zoom (1 is 100%).
	view: { x: number, y: number, w: number, h: number, zoom: number },
	--- Selected shape ids.
	selection: { string },
	--- The style new shapes take.
	new_shapes: { [string]: any },
	--- Steps undo and redo can take.
	undo: number, redo: number,
	--- Shapes the query matched, and how many of them `max_shapes` left out.
	total: number, more: number,
	--- Back to front, each group before what is inside it.
	shapes: { WhiteboardShape },
}

--- One whiteboard edit: `op` decides which fields it takes, and any other field fails it.
export type WhiteboardEdit = {
	--- add, move, resize, rotate, text, style, delete, lock, unlock, group, ungroup, duplicate, order,
	--- align, distribute, layout, flip, look, paper or show.
	op: string,
	--- add: rect, ellipse, diamond, triangle (x, y, w, h, text); text (x, y, text; w wraps it); arrow
	--- (from_shape or from_point, to_shape or to_point, text); line (from_point, to_point); polygon
	--- (points, text); curve (points, closed); ink, highlight (points); image (path, x, y; w).
	type: string?,
	--- Names the one shape add, group or duplicate makes, for later edits of the same call.
	ref: string?,
	--- Shape ids or refs; `id` for one.
	ids: { string }?, id: string?,
	--- layout: lists of ids, each list placed as one (instead of `ids`).
	groups: { { string } }?,
	--- Page top-left and size (add, resize, layout, show); move by dx, dy or to x, y.
	x: number?, y: number?, w: number?, h: number?, dx: number?, dy: number?,
	--- rotate: clockwise.
	degrees: number?,
	--- add's label, or text's new text.
	text: string?,
	--- image: a local file.
	path: string?,
	--- Arrow ends: a shape id or ref to attach to, or a page point {x, y}; a line takes points.
	from_shape: string?, to_shape: string?, from_point: { number }?, to_point: { number }?,
	points: { { number } }?,
	closed: boolean?,
	--- order: front, forward, backward or back.
	to: string?,
	--- align: left, center, right, top, middle or bottom; layout: where a row (top, middle, bottom)
	--- or column (left, center, right) lines up across it, default the middle.
	edge: string?,
	--- distribute, layout, flip: horizontal or vertical.
	axis: string?,
	--- distribute: two or more exactly this far apart after the first; layout: default 40.
	gap: number?,
	--- layout: a grid of this many columns, filled row by row, each shape centered in its cell.
	cols: number?,
	--- look: clean, mono or sketch; paper: dots, grid, lines or none.
	look: string?, paper: string?,
	--- Style (add, style): palette name or #rrggbb (fill "none" clears it), outline width, dash,
	--- opacity 0-1, font size, text align and valign, ink size, arrow heads, route
	--- straight|curve|elbow.
	color: string?, fill: string?, width: number?, dash: string?, opacity: number?,
	font_size: number?, align: string?, valign: string?, bold: boolean?, italic: boolean?,
	underline: boolean?, size: number?, start_head: string?, end_head: string?, route: string?,
}

--- What a whiteboard edit did: refs given, the shapes touched as read, those removed, and notes
--- (style fields no shape took, arrows whose two shapes touch and so draw short).
export type WhiteboardResult = {
	refs: { [string]: string },
	shapes: { WhiteboardShape },
	removed: { string }?,
	notes: { string }?,
}

--- Window only (desktop): whiteboards, the canvas blocks of kind `canvas` (shapes, arrows, text and
--- ink on a page, in page units). Not `cx.canvas`, whose panels show UI nodes. A nil `pane` is the
--- focused whiteboard, else the only one open.
declare extern type WhiteboardCx with
	--- Opens an empty whiteboard (how defaults to beside, focus to true); resolves to its pane once
	--- it can be read and edited.
	function open(self, opts: { how: How?, focus: boolean? }?): Awaitable<number>
	--- Its shapes back to front with page boxes and style, and the page area the user sees now.
	function read(self, pane: (number | string)?, query: WhiteboardQuery?): WhiteboardState
	--- Applies `edits` in order as one undo step; a failing edit raises, naming it, and none land.
	function edit(self, pane: (number | string)?, edits: { WhiteboardEdit }): WhiteboardResult
end

--- Window only: `cx.session`, the window's panes and tabs.
declare extern type SessionCx with
	--- Every named session and its ordered tab ids.
	function sessions(self): { SessionInfo }
	--- Split tree, floats, zoom and focus; nil for an unknown tab.
	function layout(self, tab: number): TabLayout?
	--- A one-based position or title words, within session (default current).
	function find_tab(self, spec: string, session: number?): number?
	--- Session by id, exact name, then name ignoring case.
	function find_session(self, spec: string): number?
	--- The tab holding a tiled or floating block.
	function tab_of(self, pane: number): number?
	--- One pane by id or resolve spec, nil when absent from this window.
	function pane(self, pane: number | string): PaneInfo?
	--- What a pane shows, by kind; surfaces included. No focus or browser eval.
	function read(self, pane: number | string, opts: ReadOpts?): (BlockRead | string)?
	--- The selected text in pane (nil: the focused pane's, else any block's); nil when none.
	--- max_chars defaults to 8000, maximum 64000. File selections are in read's selection.
	function selection(self, pane: (number | string)?, opts: { max_chars: number? }?): BlockSelection?
	--- A capped TSP tree for the live surface or newest retained surface.
	function surface(self, pane: number | string, opts: SurfaceOpts?): (SurfaceTree | string)?
	--- Tern's block UI accessibility subtree; nil when hidden or not mounted.
	function view(self, pane: number | string, opts: SurfaceOpts?): (ViewNode | string)?
	--- Sends a TSP event such as {ev = "action", id = "main.button", act = "click"}; a canvas takes
	--- only action events and delivers them to its owner as clicks once the caller returns.
	function event(self, pane: number | string, ev: { [string]: any }): ()
	--- Every pane, parked ones included.
	function panes(self): { PaneInfo }
	--- Every tab.
	function tabs(self): { TabInfo }
	--- The focused pane id.
	function focused(self): number?
	--- Pane id for `spec`: an id, `"@focused"`, a title or a program.
	function resolve(self, spec: string): number?
	--- Clears the pane's alert (its inbox entry and tab mark) without moving the focus; true when it had one.
	function clear_alert(self, pane: number | string): boolean
	--- Plugins only: sets a note over text in the pane's TSP surfaces (a highlight or underline and a badge),
	--- replacing this plugin's note of the same id; false for an unknown pane. Raises on a bad spec.
	function annotate(self, pane: number | string, note: NoteSpec): boolean
	--- Plugins only: removes this plugin's note `id` from the pane, or all of them; true when any went.
	function unannotate(self, pane: number | string, id: string?): boolean
	--- Plugins only: this plugin's notes on the pane, in the order set.
	function annotations(self, pane: number | string): { NoteSpec }
	--- Native and Ready plugin block types on this window's current host.
	function block_types(self): { BlockTypeInfo }
	--- Desktop: waits for the pane's shell command to finish (OSC 133), or the deadline; returns its output text.
	--- Defaults to 30000 ms, capped at 120000; a closed pane fails. Plugins use :next; Carly uses await.
	function settle(self, pane: number, ms: number?): Awaitable<string>
end

--- Window only: `cx.layout`, pane and tab arrangement.
declare extern type LayoutCx with
	--- Opens a tab running launch and reveals it by default.
	function new_tab(self, launch: Launch?, reveal: Reveal?): number?
	--- Splits target; the default gives its tab's focus to the new pane without switching tabs.
	function split(self, target: number, dir: Dir, launch: Launch?, reveal: Reveal?): number?
	--- Focuses a pane in this window and clears its alert (inbox entry and tab mark).
	function focus(self, pane: number): ()
	--- Closes a pane through the raw session operation; no confirmation guard and no return.
	function close(self, pane: number): ()
	--- Move beside target or swap; reveals by default, or preserves shown focus for focus=false.
	function move(self, pane: number, target: number, dir: Dir | "swap", reveal: Reveal?): boolean
	--- Grows (or, negative, shrinks) pane toward dir by cells; false when no divider moved.
	function resize(self, pane: number, dir: Dir, cells: number): boolean
	--- Builds and names a workspace tree; returns tab and any launch failure.
	function tab(self, spec: TabSpec, reveal: Reveal?): (number?, string?)
	--- Moves pane beside the destination tab's focused leaf.
	function move_to_tab(self, pane: number, tab: number, reveal: Reveal?): (boolean, string?)
	--- Moves pane to a new last tab (default its own session), returning the tab.
	function move_to_new_tab(self, pane: number, session: number?, reveal: Reveal?): (number?, string?)
	--- Floats pane over a leaf; defaults to its old-area owner and nearest corner.
	function float(self, pane: number, over: number?, corner: Corner?, opts: FloatOpts?): (boolean, string?)
	--- Docks a floating block; defaults to its original split, else beside its owner.
	function dock(self, pane: number, target: number?, dir: Dir?, reveal: Reveal?): (boolean, string?)
	--- Parks pane in its session's deck, its program still running; its split collapses, or its tab
	--- closes when it was the only pane.
	function park(self, pane: number): (boolean, string?)
	--- Deals a parked pane into the current tab beside its focused block; reveals by default.
	function unpark(self, pane: number, reveal: Reveal?): (boolean, string?)
	--- Gives the tab's tiled blocks equal shares.
	function even(self, tab: number): ()
	--- Sets split's ratio in tab, clamped as a dragged divider; false when the tab has no such split.
	function set_ratio(self, tab: number, split: number, ratio: number): boolean
	--- Names a tab; nil or blank restores its pane's label. Raises for an unknown tab.
	function name_tab(self, tab: number, name: string?): ()
	--- Sets a tab's color; nil clears it. Raises for an unknown tab.
	function color_tab(self, tab: number, color: TabColor?): ()
	--- Reorders a tab at a one-based position within its session.
	function order_tab(self, tab: number, position: number): ()
	--- Renames a session; blank and unknown sessions return false with a reason.
	function rename_session(self, session: number, name: string): (boolean, string?)
	--- Captures all trees, floats, names, colors, tab order and parked panes.
	function snapshot(self): LayoutSnapshot
	--- Restores a snapshot, refusing if blocks opened or closed since.
	function restore(self, snap: LayoutSnapshot): (boolean, string?)
	--- Regroups, renames, recolors and orders tabs atomically; empty tabs close, no program ends.
	--- Keeps focus on the same block and shows the tab now holding it.
	function arrange(self, spec: Arrange): ({ TabArrangement }?, string?)
end

--- Full notebook output; MIME values retain JSON values and base64 binary payloads.
export type NotebookOutput =
	{ type: "stream", name: "stdout" | "stderr", text: string }
	| { type: "display_data", data: { [string]: any }, metadata: { [string]: any },
		display_id: string? }
	| { type: "execute_result", count: number?, data: { [string]: any },
		metadata: { [string]: any } }
	| { type: "error", ename: string, evalue: string, traceback: { string } }

--- A notebook cell; numeric id is stable while its loaded notebook view lives.
export type NotebookCell = {
	id: number, nbformat_id: string, kind: "code" | "markdown" | "raw",
	source: string, count: number?, state: "idle" | "queued" | "running",
	outputs: { NotebookOutput },
}

--- Live kernel details; absent values are tern.json.null in returned tables.
export type NotebookKernel = {
	status: "not_started" | "starting" | "idle" | "busy" | "dead",
	label: string, python: string?, version: string?, implementation: string?,
	env: string?, pid: number?, waiting: number, running: number, dead: string?,
	input: { prompt: string, password: boolean }?,
}

--- Window only: notebooks, undoable cell edits and asynchronous Python execution.
declare extern type NotebookCx with
	--- Opens the path beside the focused pane; returns its notebook pane id.
	function open(self, path: string): number
	--- All loaded cells in document order, including complete source and outputs.
	function cells(self, nb: number): { NotebookCell }
	--- Runs exactly one stable cell id or all=true; awaits full output snapshots in run order.
	--- Python exceptions are error outputs; kernel loss or replaced cells fail the awaitable.
	function run(self, nb: number, opts: { cell: number?, all: boolean? }): Awaitable<{ NotebookCell }>
	--- Inserts an undoable cell and returns its id; no after appends, after=0 prepends.
	function add(self, nb: number, opts: {
		kind: "code" | "markdown" | "raw", source: string, after: number?
	}): number
	--- Undoably replaces source, preserving outputs; queued or running cells cannot be replaced.
	function edit(self, nb: number, cell: number, source: string): ()
	--- Reads interpreter, execution/input state and any kernel failure.
	function kernel_status(self, nb: number): NotebookKernel
	--- Restarts without a confirmation sheet; awaits the new kernel's idle status.
	function kernel_restart(self, nb: number): Awaitable<NotebookKernel>
end

--- Opaque host-owned view of a native capability (no pane, row or process ownership).
declare extern type DatasetHandle with
end
export type DatasetRange = { from: number?, rows: number? }
export type DatasetPage = { revision: number, len: number, rows: { { key: number, record: any } } }
declare extern type CapabilityCx with
	--- Host-authorize a read-only terminal or private web leaf in this plugin's running pane (a pane id)
	--- or one of its own window mounts (a `tern.ui.mount` id). `token` names that replica's nativeLeaves
	--- request. `source` is an existing pane on the recipient's connection, never a URL.
	function embed(self, kind: "terminal" | "web", recipient: number | string, token: string, source: number): ()
	--- Every method below reaches only the names in plugin.toml `capabilities` that the user approved
	--- for the window entry (Settings › Plugins); declaring one grants nothing.
	--- A view in the capability's own order for `params` (sort, filter…), independent of any pane.
	function open(self, name: string, params: any?): DatasetHandle
	--- One-based pages of 1..128 rows (default 25).
	function pull(self, view: DatasetHandle, range: DatasetRange?): DatasetPage
	--- A pure read, answered now.
	function request(self, name: string, op: string, args: any?): any
	--- An effect the capability may confirm with the user first.
	function call(self, name: string, op: string, args: any?): Awaitable<any>
	--- The next revision after `revision`; pauses while the window is hidden, rejects on revocation or VM teardown.
	function subscribe(self, target: DatasetHandle | string, revision: number): Awaitable<number>
end

--- Window only: the `cx` of window handlers, valid only during the call.
--- Plugins and Carly share ordinary window capabilities, reveal defaults and raw closes.
--- Argument validation, target lookup and operation errors still apply.
declare extern type WindowCx with
	cap: CapabilityCx
	--- Panes and tabs.
	session: SessionCx
	--- Named sessions across attached machines.
	sessions: SessionsCx
	--- Machines, connections, identities and remote shell tabs.
	hosts: HostsCx
	--- Pane and tab arrangement.
	layout: LayoutCx
	--- Owner-tagged persistent panels of UI nodes (`tern.canvas`), not whiteboards.
	canvas: CanvasCx
	--- Whiteboards (canvas blocks): shapes read and edited by id (desktop only).
	whiteboard: WhiteboardCx
	--- Desktop text/Markdown files and session-owned notes.
	docs: DocsCx
	--- Read-only language server queries (desktop only, requires the lsp grant).
	lsp: LspCx
	--- Desktop Markdown task boards, lanes and stable card references.
	board: BoardCx
	--- Browser automation; snapshot reads and ref-based actions return awaitables.
	browser: BrowserCx
	--- Desktop SQLite queries and explicit writes on VM-owned connections.
	db: DbCx
	--- Whole-tree validated preferences, theme catalog and user keybind overrides.
	settings: SettingsCx
	--- Local repository reads, staging, commits, branches and stashes through the git block engine.
	git: GitCx
	--- Notebook cells and asynchronous kernel execution.
	notebook: NotebookCx
	--- Palette actions and the effective keymap, including plugin commands.
	actions: ActionsCx
	--- Agent conversations, progress-aware waits and omp chat transcripts.
	agents: AgentsCx
	--- Local-machine processes, signals, task manager and sampled profiles (desktop only).
	procs: ProcsCx
	--- Display discovery and screen sharing.
	screen: ScreenCx
	--- Types `text` into `pane` (end with `"\r"` to run it).
	function run(self, pane: number, text: string): ()
	--- Opens a file path or URL (plugin calls skip routes; Carly files use origin `carly`, URLs use link routes).
	function open(self, target: string, how: How?, reveal: Reveal?): ()
	--- Opens a plugin block of `kind` (`"plugin.kind"`) on the window's current host; returns its pane (nil, with no
	--- toast, when no Ready plugin there defines it).
	function new_block(self, kind: string, args: { string }?, how: How?, opts: BlockOpts?): number?
	--- Runs a built-in command by id (`"new_tab"`; built-in ids only, else ``unknown command `<id>` ``); overrides don't re-run.
	function command(self, id: string): ()
	--- Runs any action name, including plugin.<id>.<command> and keymap/view actions.
	--- Plugins and Carly use the same ordinary action dispatch.
	function action(self, name: string, args: ReportArgs?): ()
	--- Opens Carly and asks a shown question from a plugin callback.
	function ask_carly(self, text: string): ()
	--- Asks the user to choose one of `opts.items` in a picker over the focused pane; resolves with
	--- the chosen item (the table passed in), nil when the user dismissed the picker.
	function pick(self, opts: PickOptions): Awaitable<PickItem?>
	--- Asks the user to type a line in a field over the focused pane; resolves with the text,
	--- nil when the user dismissed it.
	function prompt(self, opts: PromptOptions?): Awaitable<string?>
	--- Shows a toast; `sub` is a secondary line.
	function toast(self, level: ToastLevel, text: string, sub: string?): ()
	--- Plugins only: posts a system notification under Tern's name while Tern is not the active app; true when it
	--- posted, false while Tern is active (toast instead). A click brings Tern forward on `pane` and delivers
	--- `notification_action` (NotificationActionEvent) to this plugin.
	function notify(self, opts: NotifyOptions): boolean
	--- Plugins only: takes back this plugin's notification `id` (default `""`), shown or not.
	function remove_notification(self, id: string?): ()
	--- Copies `text` to the clipboard.
	function copy(self, text: string): ()
	--- This window's key, as `tern … --window KEY` takes it and `tern inspect` lists it (`""` for the first
	--- window). Processes `tern.process.run` starts in the window context get it as `TERN_WINDOW_KEY`.
	function window_key(self): string
end

--- Window only: one choice of `cx:pick`. Other fields ride along to the answer.
export type PickItem = {
	--- What the row says; typing filters on it.
	label: string,
	--- Dim text after the label.
	detail: string?,
	--- Heading over a run of consecutive items with the same group.
	group: string?,
	--- A Tern icon name (default: the picker's icon).
	icon: string?,
	--- Shows a check: the current choice.
	current: boolean?,
	[string]: any,
}

--- Window only: what `cx:notify` posts.
export type NotifyOptions = {
	--- The bold first line (required).
	title: string,
	--- The text below it.
	body: string?,
	--- The plugin's own id for it (default `""`): a newer one with the same id replaces it.
	id: string?,
	--- `false` posts it without a sound.
	sound: boolean?,
	--- A block (usually one of this plugin's) a click brings Tern forward on.
	pane: number?,
}

--- Window only: a click on one of this plugin's notifications (`tern.on("notification_action", …)`).
export type NotificationActionEvent = {
	--- The `id` it was posted with (`""` without one).
	id: string,
	--- The block Tern came forward on; nil when it named none or the block closed.
	pane: number?,
}

--- Window only: what `cx:pick` asks.
export type PickOptions = {
	--- The choices, listed in this order; at least one.
	items: { PickItem },
	--- The empty field's hint, also the picker's accessible name.
	placeholder: string?,
	--- The field's Tern icon name (default `puzzle`).
	icon: string?,
	--- What ↵ does, in the key legend (default `select`).
	action: string?,
}

--- Window only: what `cx:prompt` asks.
export type PromptOptions = {
	--- The text the field starts with, selected.
	value: string?,
	--- The empty field's hint, also the field's accessible name.
	placeholder: string?,
	--- The field's Tern icon name (default `puzzle`).
	icon: string?,
	--- What ↵ does, in the key legend (default `confirm`).
	action: string?,
}

--- Desktop window only: durable Carly task. Exactly one of when/on is required.
export type TaskSpec = {
	--- Nonempty title, at most 60 characters.
	title: string,
	--- "in 20m", "at 15:00", "at 2026-10-04 09:00", "every 30m",
	--- "daily 09:00", "weekdays 09:00" or "mon,thu 18:30".
	--- Intervals >= 5 minutes for model turns; >= 1 minute for promptless checks.
	when: string?,
	--- Window event: command_finished, command_started, pane_closed, pane_created,
	--- tab_created, tab_closed, title, cwd, focus or agent_finished. Needs a check or pane.
	on: string?,
	--- Luau source returning function(ev, cx, state), never a saved closure.
	--- nil is quiet; false ends the task; string/table escalates with prompt.
	--- A string without prompt is shown directly. Compile/dry-run errors name check.
	check: string?,
	--- Self-contained instructions for the turn; defaults to title when check is absent.
	prompt: string?,
	--- Anchor pane in the creating window.
	pane: number?,
	--- End after first escalation; defaults true for in/at and event tasks.
	once: boolean?,
	--- Event watch lifetime, duration such as "12h"; default 12h, maximum 7d.
	expires: string?,
	--- Replace this task while retaining its history; built-in task 0 cannot be replaced.
	id: number?,
}

export type TaskRun = {
	at: string,
	outcome: "quiet" | "said" | "failed" | "missed" | "skipped",
	text: string?,
}

--- All windows' tasks, including the built-in heartbeat (id 0).
export type TaskInfo = TaskSpec & {
	id: number,
	window: string,
	by: string, -- "carly", "user", "plugin:<id>" or "heartbeat"
	paused: boolean,
	next: string?, -- RFC 3339; nil for event tasks
	runs: { TaskRun }, -- last ten runs
}

--- The marker `ExportCall:wait` returns: an export returns it to answer from a later callback.
declare extern type ExportWait with end

--- Callback-safe handle for one Carly export; retained after its scoped cx expires.
declare extern type ExportCall with
	--- True after cancellation, expiry, reply or plugin reload.
	cancelled: boolean
	--- Answers once; JSON-safe values only, at most 1 MiB encoded (a longer string is cut and ends with
	--- `[… N bytes cut]`); false after completion.
	function reply(self, value: any): boolean
	--- Fails once; false after completion.
	function fail(self, message: string): boolean
	--- Return this marker to answer from a later callback (default 30000, max 120000 ms).
	function wait(self, ms: number?): ExportWait
end

--- Signature and purpose shown by help("plugins.<id>").
export type ExportSpec = {
	--- Luau signature, 1–1024 bytes.
	sig: string,
	--- Plain-language documentation, 1–1024 bytes.
	doc: string,
}

declare tern: {
	--- Pure pane UI only. These helpers render keyed native markup and do not reach the service.
	kit: {
		badge:(PaneUI,string,string,string,string?)->string,
		button:(PaneUI,string,string,string,string?)->string,
		toggle:(PaneUI,string,string,string,boolean)->string,
		card:(PaneUI,string,string,string,string?)->string,
		empty:(PaneUI,string,string,string,string?)->string,
		field:(PaneUI,string,string,string,string,boolean?)->string,
		detail:(PaneUI,string,string,{name:string,facts:string,detail:string},{row:string,name:string,facts:string,detail:string})->(),
		kv:(PaneUI,string,string,string,string)->string,
		stat:(PaneUI,string,string,string,string,string?)->string,
		tabs:(PaneUI,string,string,string,{{id:string,label:string}},string,{string}?)->{string},
		breadcrumbs:(PaneUI,string,string,string,{{id:string,label:string}},{string}?)->{string},
		picker:(PaneUI,string,string,string,{{id:string,label:string}},string,{string}?)->{string},
		pref:(PaneUI,string,string,string,string?)->string,
		chart:(PaneUI,string,string,string,{number})->string,
		--- Keyed view helpers: `parent` is a node a view's pass declared; handlers get `(ui, …, ev)`.
		on:(node:any,ev:string,handler:(ui:PaneUI,ev:PaneEvent,node:any)->())->(),
		select:(parent:any,key:string|number,props:{[string]:any},
			options:{{id:string,label:string,icon:string?,keys:string?,disabled:boolean?,destructive:boolean?} | string},
			value:string?,pick:((ui:PaneUI,id:string,ev:PaneEvent)->())?,placeholder:string?)->any,
		switch:(parent:any,key:string|number,props:{[string]:any},on:boolean,
			change:((ui:PaneUI,on:boolean,ev:PaneEvent)->())?,label:string?,hint:string?)->any,
		--- The native slider; `change` hears values in the model's units, never its own writes.
		slider:(parent:any,key:string|number,props:{[string]:any},value:number?,
			opts:{min:number?,max:number?,step:number?,label:string?,unit:string?,width:number?,height:number?}?,
			change:((ui:PaneUI,value:number,ev:PaneEvent)->())?)->any,
		tooltip:(parent:any,key:string|number,target:any,text:string,
			opts:{side:string?,gap:number?,margin:number?,keys:{string}?,open:boolean?,class:string?,
				hover:boolean?,delay:number?}?)->any,
		table:(parent:any,key:string|number,props:{[string]:any},
			columns:{{id:string,head:string?,align:("center"|"end")?,mono:boolean?,sortable:boolean?}},
			rows:{{id:string,cells:{[any]:any}?,disabled:boolean?}},
			opts:{selected:string?,selectable:boolean?,sort:{col:string,dir:("asc"|"desc")}?,empty:string?,
				onSort:((ui:PaneUI,column:string,dir:"asc"|"desc",ev:PaneEvent)->())?,
				onSelect:((ui:PaneUI,id:string,ev:PaneEvent)->())?,
				onActivate:((ui:PaneUI,id:string,ev:PaneEvent)->())?,
				cell:((cell:any,row:any,column:any,value:any)->())?}?)->any,
	},
	--- Window only: exports/context, durable scheduling and Carly canvas handlers.
	carly: {
		--- Registers/replaces an export; name matches [a-z][a-z0-9_]{0,23}, max 16.
		--- Receives positional JSON-safe args followed by a fresh cx and ExportCall.
		--- Carly calls await(plugins[id][name](...)); returns cross as one value or an array.
		export: (name: string, spec: ExportSpec, fn: (...any) -> ...any) -> (),
		--- Registers/replaces request data; fn(cx) returns string or nil, budget 4 ms.
		--- Loaded providers appear, capped at 400 chars each and 1600 total.
		context: (fn: (cx: WindowCx) -> string?) -> (),
		--- Desktop scoped window call; loaded plugins record by = "plugin:<id>".
		--- Returns an id; invalid fields and check compile/dry-run failures raise.
		schedule: (spec: TaskSpec) -> number,
		--- Every window's tasks, including heartbeat task 0.
		tasks: () -> { TaskInfo },
		--- False when missing; built-in heartbeat task 0 cannot be deleted.
		cancel: (id: number) -> boolean,
		--- Carly VM only: canvas action handler; return true to suppress the quoted fallback turn.
		on_canvas: (fn: (ev: CanvasAction, cx: WindowCx) -> boolean?) -> (),
	},
	--- Which half of the plugin this VM runs.
	context: Context,
	--- The loaded plugin.
	plugin: PluginInfo,
	--- The machine and VM.
	runtime: RuntimeInfo,
	--- Plugin translations and locale-sensitive formatting.
	i18n: I18nApi,

	--- Logging to Tern's log (target `tern::plugin`); arguments are joined with tabs via `tostring` (global `print` is `info`).
	--- The default filter drops info/debug: set e.g. `STENCIL_LOG=warn,stencil=info,tern::plugin=debug`.
	log: {
		--- Logs at debug level.
		debug: (...any) -> (),
		--- Logs at info level.
		info: (...any) -> (),
		--- Logs at warn level.
		warn: (...any) -> (),
		--- Logs at error level.
		error: (...any) -> (),
	},

	--- JSON conversion.
	json: {
		--- Encodes `value` as JSON, indented when `pretty`; tables with keys 1..n become arrays.
		encode: (value: any, pretty: boolean?) -> string,
		--- Decodes JSON `text`; arrays come back array-tagged, null object members are dropped, member order is lost,
		--- numbers outside i64 become floats.
		decode: (text: string) -> any,
		--- Tags `t` (or a new empty table) as a JSON array, so an empty one encodes as `[]`.
		array: (<T>(t: T) -> T) & (() -> { any }),
		--- JSON null, for array items and explicit nulls.
		null: JsonNull,
	},

	--- Base64 conversion of binary strings.
	base64: {
		--- Encodes `bytes` in the standard alphabet with padding; `url = true` uses the URL-safe alphabet without padding.
		encode: (bytes: string, opts: { url: boolean? }?) -> string,
		--- Decodes the standard or URL-safe alphabet, padding optional, ASCII whitespace ignored;
		--- invalid input raises `tern.base64.decode: <reason>`.
		decode: (text: string) -> string,
	},

	--- SHA-256 of `data`'s bytes as 64 lowercase hex digits.
	sha256: (data: string) -> string,

	--- Monotonic milliseconds (fractional).
	now: () -> number,

	--- The value of environment variable `name` in this context's process, or nil.
	getenv: (name: string) -> string?,

	--- Calls `fn` once after `ms` milliseconds; in the window context it receives a fresh `cx`.
	timer: (ms: number, fn: (cx: WindowCx?) -> ()) -> TimerHandle,

	--- Resolves after finite, nonnegative `ms` milliseconds on the owner's timer clock.
	sleep: (ms: number) -> Awaitable<nil>,

	--- Persistent key/value store of JSON values in `<data>/kv.json`, shared by both halves and every window: each
	--- VM reads the file again when it changed on disk, so gets see other VMs' sets.
	--- A missing store is empty. Read/invalid-JSON errors raise, retain the last
	--- successful cache and retry on the next call; errors never overwrite it.
	kv: {
		--- The value stored under `key`, or nil.
		get: (key: string) -> any,
		--- Stores `value` under `key`; nil deletes it.
		set: (key: string, value: any) -> (),
	},

	--- Window only (plugin halves, not Carly's VM): this plugin's secrets in the system keychain, account
	--- `plugin.<id>.<name>`; headless sessions keep them in memory. Names match [a-z0-9][a-z0-9._-]{0,63}.
	--- Bad names, values over 64 KiB and store failures fail the awaitable.
	secrets: {
		--- The secret stored under `name` (any bytes), or nil.
		get: (name: string) -> Awaitable<string?>,
		--- Stores `value` under `name`, replacing any; nil deletes it.
		set: (name: string, value: string?) -> Awaitable<nil>,
	},
	--- Window only: Tern's built-in host tools and workspace context, backed by the same registry Carly uses.
	--- Requires approved `tools` capability in the manifest for read access and `tools.write` for mutating tools.
	tools: {
		--- Host tool definitions the plugin is currently authorized to call.
		list: () -> { ToolDef },
		--- Workspace context (time, window outline, focused block or `target` pane preview).
		context: (target: number?) -> string,
		--- Invokes host tool `name` with JSON-safe object `args`; settles with `{ text, error, images? }`.
		call: (name: string, args: { [string]: any }?) -> Awaitable<ToolResult>,
	},

	--- Synchronous file access on this context's machine; relative paths resolve against the plugin dir, failures raise.
	fs: {
		--- Reads raw bytes (no UTF-8 check). With max_bytes, requires a regular
		--- non-symlink file and rejects oversize input before allocating/reading it.
		--- Raced growth is bounded too; nonregular targets never block on open.
		--- Without max_bytes a FIFO or a stalled mount blocks until data comes, the window
		--- half's UI thread included; no budget interrupts it.
		read: (path: string, max_bytes: number?) -> string,
		--- Writes `text` to a file, replacing it.
		write: (path: string, text: string) -> (),
		--- Entry names of a directory, sorted.
		list: (path: string) -> { string },
		--- Whether the path exists.
		exists: (path: string) -> boolean,
		--- Creates a directory and its parents.
		mkdir: (path: string) -> (),
		--- Removes a file, or a directory recursively.
		remove: (path: string) -> (),
	},

	--- Child processes on this context's machine.
	process: {
		--- Runs `argv`; without `cb` returns an awaitable, otherwise calls `cb` (window: plus a fresh `cx`); spawn failures raise. Raises on iOS.
		--- The process starts on the calling thread (the UI thread in the window half) before this returns. A child
		--- still running when its VM goes (a reload, a daemon upgrade in place) runs on; its end comes as a
		--- `process_exit` event in the plugin's new VM instead of `cb`.
		run: ((argv: { string }, opts: ProcessOptions?, cb: (result: ProcessResult, cx: WindowCx?) -> ()) -> ())
			& ((argv: { string }, cb: (result: ProcessResult, cx: WindowCx?) -> ()) -> ())
			& ((argv: { string }, opts: ProcessOptions?) -> Awaitable<ProcessResult>),
		--- Starts `argv` and returns its handle at once; its output streams to `opts.stdout` and `opts.stderr` and its
		--- end to `opts.exit`, each on the VM's thread. Spawn failures raise. Raises on iOS and in Carly's VM.
		--- At most 16 MiB of output wait for the callbacks; past that the child's writes block until they catch up.
		--- A child still running when its VM goes (a reload, a daemon upgrade in place) has its stdin closed and runs
		--- on; its end comes as a `process_exit` event in the plugin's new VM. Stop the children you supervise in
		--- `unload`.
		spawn: (argv: { string }, opts: SpawnOptions?) -> Child,
	},

	--- Sends an HTTP(S) request; without `cb` returns an awaitable, otherwise calls `cb` with the whole response
	--- (window: plus a fresh `cx`); a malformed URL, method or header raises, network failures set `result.error`.
	fetch: ((url: string, opts: FetchOptions?, cb: (result: FetchResult, cx: WindowCx?) -> ()) -> ())
		& ((url: string, cb: (result: FetchResult, cx: WindowCx?) -> ()) -> ())
		& ((url: string, opts: FetchOptions?) -> Awaitable<FetchResult>),

	--- View builders, the same ones Tern's built-in lenses use, and in a window entry its mounts (`UiMounts`).
	ui: UiMounts & {
		--- A span of `t` styled with the tokens `s`.
		span: (t: string, s: string?) -> Span,
		--- A span of `t` linking to `href`.
		link: (t: string, href: string, s: string?) -> Span,
		--- A `path` span linking to the file (relative paths resolve against `cwd`; unlinked without it).
		path: (p: string, cwd: string?) -> Span,
		--- A text node of `spans`.
		text: (spans: Spans) -> Node,
		--- A vertical stack of parts, small gaps between them.
		col: (children: { Node }) -> Node,
		--- Lines of one text stream stacked with no gap.
		lines: (children: { Node }) -> Node,
		--- A horizontal row, small gaps between children.
		row: (children: { Node }) -> Node,
		--- A card headed by `head`; `props` adds `icon`, `meta`, `end` and common props.
		card: (head: Spans, children: { Node }, props: CardProps?) -> Node,
		--- A lighter disclosure group headed by `head`.
		section: (head: Spans, children: { Node }) -> Node,
		--- A divider, labeled when `label` isn't empty.
		rule: (label: Spans) -> Node,
		--- A pill chip of `t` in `tone`.
		badge: (t: string, tone: string) -> Node,
		--- A push button labeled `text` (nil or `""` with an `icon`: icon-only).
		button: (text: string?, props: ButtonProps?) -> Node,
		--- A well of stat tiles side by side, wrapping when narrow.
		stats: (items: { StatItem }) -> Node,
		--- An aligned key/value list of `{keySpans, valueSpans}` pairs.
		kv: (items: { { Spans } }) -> Node,
		--- A table; `rows[i][j]` is the cell of `cols[j]` (row id `r<i-1>`), or a `TableRow` with its own id.
		table: (cols: { Col }, rows: { { Cell } | TableRow }, opts: TableOpts?) -> Node,
		--- A meter cell at `value` (0–1), tinted warn/bad at or above `thresholds` `{warn, bad}`.
		meter_cell: (value: number, thresholds: { number }?) -> MeterCell,
		--- A meter cell stacking `{value, themeToken}` parts from the left.
		meter_parts_cell: (parts: { { any } }) -> MeterCell,
		--- A disclosure tree.
		tree: (nodes: { TreeNode }) -> Node,
		--- A list of items.
		list: (items: { Item }) -> Node,
		--- Highlighted code in `lang`; line numbers show from `start` when given.
		code: (text: string, lang: string?, start: number?) -> Node,
		--- A unified diff; `path` picks the grammar.
		diff: (text: string, path: string?) -> Node,
		--- Markdown; `opts` shape its code blocks' Run and heads.
		md: (text: string, opts: MdOpts?) -> Node,
		--- A meter at `value` (0–1) labeled `label`.
		meter: (value: number, label: Spans) -> Node,
		--- A progress bar at `value` (0–1), indeterminate when nil.
		progress: (value: number?, label: Spans) -> Node,
		--- A bar chart of `{label, value}` pairs.
		bars: (series: { { any } }) -> Node,
		--- A sparkline of `{label, value}` pairs.
		spark: (series: { { any } }) -> Node,
		--- A mini terminal showing ANSI `text`.
		ansi: (text: string) -> Node,
		--- A diagnostic card; its location links to the file (relative paths resolve against `cwd`).
		diagnostic: (d: Diag, cwd: string?) -> Node,
		--- A pass/fail/skip meter with counts and an optional duration.
		test_summary: (passed: number, failed: number, skipped: number, took: string?) -> Node,
		--- A muted "… N more (Raw shows everything)" line.
		overflow: (hidden: number) -> Node,
		--- Any TSP node: `{k = kind, p = props, c = children}`: a `tabs` strip takes `variant: TabsVariant`, an
		--- `overlay` takes `OverlayProps`.
		node: (kind: string, props: { [string]: any }?, children: { Node }?) -> Node,
		--- A generic HTML-subset element `tag` (`div`, `form`, `label`, `button`, `input`, …); props: `class`,
		--- `attrs` (`data-*`, `aria-*`, `role`, `colspan`, `rowspan`), `text`, common props; `input` takes `type`
		--- (`checkbox`|`radio`), `name`, `value`, `checked`, `disabled`.
		el: (tag: string, props: { [string]: any }?, children: { Node }?) -> Node,
	},

	--- Output parsers, the same ones Tern's built-in lenses use.
	parse: {
		--- Reads whitespace-aligned lines (the first is the header) as a table; nil for prose.
		columns: (lines: { string }) -> Columns?,
		--- Splits packed multi-column listings (`ls`) into their entries.
		packed: (lines: { string }) -> { string },
		--- A JSON document (or stream of documents) as a collapsible tree; nil when not JSON.
		json_tree: (text: string) -> Node?,
		--- `file:line[:col]` at the start of `s`: path, line, column.
		location: (s: string) -> (string?, number?, number?),
		--- Human size (`"4.0K"`, `"1.2GB"`) in bytes.
		size: (s: string) -> number?,
	},

	--- Host only: plugin block types.
	block: {
		--- Host only: implements manifest block `id` (kind `<plugin>.<id>`); annotate `def` as `BlockDef<MyState>` to type its state.
		define: (id: string, def: BlockDef<any>) -> (),
	},

	--- Host only: command lenses.
	lens: {
		--- Host only: implements manifest lens `id` (matched by its `match` globs); annotate `def` as `LensDef<MyState>` to type its state.
		define: (id: string, def: LensDef<any>) -> (),
	},

	--- Host only: the host's panes.
	pane: {
		--- Host only: writes `text` into a pane's pty (`cmd .. "\r"` runs it).
		write: (pane: number, text: string) -> (),
		--- Host only: every pane on this host.
		list: () -> { PaneInfo },
	},

	--- Subscribes `fn` to lifecycle event `name`; annotate its parameters with the payload types.
	--- Both: `unload(cx)` before a reload replaces the plugin or it is turned off (stop the processes it supervises),
	--- and `process_exit(ev: ProcessExitEvent, cx)`.
	--- Host: `spawn(spec: SpawnSpec) -> SpawnSpec?` and `reopen(ev: ReopenEvent) -> string?` (sync filters; a string
	--- replaces `ev.command`) and `(ev, cx: EffectCx)` for `command_started`,
	--- `command_finished`, `cwd`, `title`, `pane_exited`, `widget_action` (WidgetActionEvent), and
	--- `message(ev: HostMessage, cx: EffectCx) -> any` (a window half's `cx.hosts:send`; a non-nil return answers it).
	--- Both deliver `locale(ev: LocaleEvent)` when their locale changes; window handlers also receive `cx`.
	--- Window: `window_start(cx: WindowCx)` and `(ev, cx: WindowCx)`
	--- for `focus`, `pane_created`, `pane_closed` (PaneLifecycleEvent), `tab_created`, `tab_closed` (TabEvent), `command_started`, `command_finished`, `cwd`,
	--- `title`, `agent_finished`, `agent_state` (AgentStateEvent), `review_changed` (ReviewChangedEvent),
	--- `git_changed` (GitChangedEvent),
	--- `float_moved` (FloatMovedEvent), `split_resized` (SplitResizedEvent), `zoom_changed` (ZoomChangedEvent), `session_ended` (SessionEndedEvent), `budget`
	--- (BudgetEvent), `canvas_action(ev: CanvasAction, cx) -> boolean?` (truthy consumes the owner's click),
	--- `canvas_resized` (CanvasResized; every owner handler runs),
	--- `widget_action(ev: WidgetActionEvent, cx) -> boolean?` (truthy takes the click; none toasts),
	--- `annotation(ev: AnnotationEvent, cx) -> boolean?` (one of this plugin's session notes clicked,
	--- hovered or left, or one of its Git notes clicked; truthy stops the plugin's later handlers),
	--- `notification_action` (NotificationActionEvent; a click on one of this plugin's `cx:notify` notifications) and
	--- `editor_hover(ev: EditorHover, cx)` (a file editor's pointer rests on a word; `ev:reply` fills its hover card).
	--- `window_start` runs once per plugin per window. The `spawn` and `reopen` waits (50 ms) count from when the
	--- request is queued.
	on: ((name: "locale", fn: (ev: LocaleEvent, cx: WindowCx) -> ()) -> ())
		& ((name: "locale", fn: (ev: LocaleEvent) -> ()) -> ())
		& ((name: "editor_hover", fn: (ev: EditorHover, cx: WindowCx) -> ()) -> ())
		& ((name: "annotation", fn: (ev: AnnotationEvent, cx: WindowCx) -> boolean?) -> ())
		& ((name: "message", fn: (ev: HostMessage, cx: EffectCx) -> any) -> ())
		& ((name: string, fn: (...any) -> ...any) -> ()),

	--- Window only: adds a palette command, also bindable as action `plugin.<plugin>.<id>`.
	command: (def: CommandDef) -> (),

	--- Window only: binds `chord` to an action name (`"new_tab"`, `"plugin.*"`; not `"unbind"`) or a function; binds whose
	--- chord or action doesn't parse, or whose chord the preset takes, are left out.
	bind: (chord: string, action: string | ((cx: WindowCx) -> ())) -> (),

	--- Window only: runs `fn` before built-in command `command_id` (built-in ids only, else ``unknown command `<id>` ``);
	--- any truthy return skips the built-in.
	override: (command_id: string, fn: (cx: WindowCx) -> boolean?) -> (),

	--- Window only: routing of file opens and link clicks.
	route: {
		--- Window only: may claim file opens; nil runs the built-in open.
		open: (fn: (req: OpenRequest, cx: WindowCx) -> RouteDecision?) -> (),
		--- Window only: may claim link clicks; nil runs the built-in handling.
		link: (fn: (link: LinkRequest, cx: WindowCx) -> RouteDecision?) -> (),
	},

	--- Pure formatters for window chrome. In the window half they are cached per input (cleared on reload, a
	--- registration or `refresh`), and the chrome redraws on session changes and pane output; `refresh` redraws it
	--- for anything else. The host half has `widget` and `refresh` alone: its widgets render on the host.
	chrome: {
		--- Window only: a tab's title; nil keeps the default.
		tab_title: (fn: (tab: TabInfo) -> string?) -> (),
		--- Window only: the window's title; nil keeps the default.
		window_title: (fn: (win: WindowInfo) -> string?) -> (),
		--- Window only: segments for the focused pane, shown in the widget bar's "Plugin segments" widget; nil
		--- adds none.
		status: (fn: (pane: StatusPaneInfo) -> { StatusSegment }?) -> (),
		--- Offers widget `id` (`^[a-z][a-z0-9-]{0,31}$`) to the widget bar, where the user places it (palette › Edit
		--- widgets…) as `<plugin>/<id>`. Registering an id again replaces it in place; nil takes it away. Raises on a
		--- bad id, a missing name or render, an unknown icon or style. In the host half, `render` runs on the host
		--- (the session daemon) with no pane, when the widget is registered and at each `tern.chrome.refresh`; what
		--- it returns reaches every window attached to that host, on this machine or another, so a widget can show
		--- state only the host has. A window half's widget of the same id wins in its window; with several hosts
		--- offering it, the focused pane's host's shows.
		widget: (id: string, spec: WidgetSpec?) -> (),
		--- Window only: the icon tabs, pane rows and parked cards show for `program`: a program key (`codex`, `vim`,
		--- `shell`; the icons' `data-program`) or a command name (`nvim`, `npm`; `TabInfo.program`). `icon` is a Tern
		--- icon name (`provider-openai`, `provider:openai`, `sparkle`); nil takes this plugin's choice back. Wins over
		--- the `program_icons` setting; the first plugin in id order wins a program. Raises on an unknown icon.
		program_icon: (program: string, icon: string?) -> (),
		--- In a window half, drops this window's cached formatter results and redraws its tabs, widgets and title on
		--- the next frame, so answers that depend on more than their input (a clock, a file, a process result) show.
		--- In the host half, renders this plugin's host widgets again once the current call returns and sends every
		--- attached window those that changed. Call it from a timer, event, process or fetch callback or command,
		--- not from a formatter or `render` (that raises an error).
		refresh: () -> (),
	},

	--- Window only: the Files pane.
	files: {
		--- Window only: adds a button to the Files pane's header, before More (`.ft-plugin[data-plugin][data-id]`);
		--- a click runs `run` with the pane's folder and selection (hook `files button <id>`, 50 ms). Registering an
		--- `id` again replaces that button in place. Raises ``tern.files.button: bad id `<id>` ``.
		button: (def: FilesButtonDef) -> (),
	},

	--- Window only: the git blocks. Each function adds an entry after Tern's own; registering an `id` again with it
	--- replaces that entry in place, and all go when the plugin unloads. Clicks run hook `git.<function> <id>`
	--- (50 ms). Each raises ``tern.git.<function>: bad id `<id>` ``.
	git: {
		--- Window only: adds a button to every git block's toolbar (`.gb-plugin[data-plugin][data-id]`). Reviews and
		--- phones have no toolbar.
		button: (def: GitEntryDef<GitInfo>) -> (),
		--- Window only: adds an item to a changed file's context menu, in git blocks, reviews and the Files pane's
		--- Changes tab. Folders and several files picked together don't show it.
		file_item: (def: GitEntryDef<GitFileInfo>) -> (),
		--- Window only: adds an item to the context menu of the lines picked in a git block's or review's diff.
		line_item: (def: GitEntryDef<GitLinesInfo>) -> (),
	},

	--- Window only: installs global CSS as sheet `plugin:local:<id>:<name>`, replacing an earlier one of that name.
	--- Plugin blocks carry `data-surface="plugin.<plugin>.<block>"` on `.sf-main`/`.sf-dock`/`.sf-layer`; lens blocks
	--- are `.sf-block[data-role='lens.plugin.<plugin>.<lens>']`. The web tab runs no window entry, so `tern.css`
	--- sheets don't reach it; manifest `styles` do.
	css: (name: string, source: string) -> (),
}

--- `tern.ui`'s window mounts: the plugin's `ui` bundle in a window slot or one of its own lens blocks, with no pane.
export type UiMounts = {
	--- Window only: mounts (or replaces) mount `id` (letters, digits, `_`, `-`). `slot` is `"sidebar.panel"`,
	--- `"statusbar.widget"`, `"statusbar.popover"`, `"overlay.modal"`, `"overlay.panel"`, `"context.menu"` or `"inline.lens"`; a lens mount
	--- names `pane` and the plugin's `lens` id and takes that pane's newest block of it. Switching tabs never
	--- hides a window mount. `event` hears what the bundle sends (`ui.send` or a bound event without its own
	--- handler) as the event table a pane's service gets; `closed` hears why it went without `unmount`:
	--- `"dismissed"` (Escape, a press outside a popover or menu), `"detached"` (its lens block closed) or `"failed"`
	--- (with the error). A reload drops every mount. Raises for a pane slot or an entry the package lacks.
	--- The floating slots (popover, modal, menu) give a layer only: the entry's `styles` place and dress the mount.
	--- `"overlay.panel"` floats over the stage, top-right by default, under dialogs; nothing dismisses it.
	mount: (id: string, spec: UiMount) -> (),
	--- Window only: hands mount `id`'s bundle a new model (its `update`); its nodes stay. Raises for an unknown id.
	update: (id: string, model: any) -> (),
	--- Window only: removes mount `id` without calling `closed`; false when there was none.
	unmount: (id: string) -> boolean,
}

--- `tern.ui.mount`'s spec.
export type UiMount = {
	--- The `[ui.<name>]` entry to mount (`"main"` when absent).
	ui: string?,
	slot: "sidebar.panel" | "statusbar.widget" | "statusbar.popover" | "overlay.modal" | "overlay.panel" | "context.menu" | "inline.lens",
	model: any?,
	pane: number?,
	lens: string?,
	event: ((ev: { key: string, ev: string, value: string, [string]: any }, cx: WindowCx) -> ())?,
	closed: ((reason: "dismissed" | "detached" | "failed", error: string?, cx: WindowCx) -> ())?,
}

--- One host tool entry returned by `tern.tools.list()`.
export type ToolDef = {
	name: string,
	label: string,
	description: string,
	parameters: { [string]: any },
	access: "read" | "write" | "read_write",
}

--- One base64-encoded image returned in `ToolResult.images` (e.g. `canvas_shot`).
export type ToolImage = {
	mime: string,
	data: string,
}

--- Result resolved by `tern.tools.call(name, args)`.
export type ToolResult = {
	text: string,
	error: boolean,
	images: { ToolImage }?,
}
