# Worktree Sidebar

A native Tern sidebar panel that groups occupied worktrees by Git remote. Host badges show the session host.

The panel remains available across tabs. The toggle command shows or hides the panel without changing pane layouts.

Each host runs one parked Git worker, including the local host. Git and Worktrunk must be available on each host that owns worktrees.

The window sends discovery requests and worktree actions to these workers. It does not run Git or Worktrunk directly.

A worker starts when its host is current. Until then, its worktrees wait for Git data and Git actions remain unavailable.

Git block browsing remains local-only. Branch discovery and worktree operations always use the owning host worker.

## Previews

These previews show the earlier pane-based layout. The native panel keeps the same worktree grouping and context actions.

### Sidebar

![Worktree sidebar grouped by Git remote with session-host badges](previews/sidebar.png)

### Pane context menu

![Pane context menu with session, worktree, and close actions](previews/pane-context-menu.png)

### Remote context menu

![Remote context menu with collapse, open worktree, and create worktree actions](previews/remote-context-menu.png)
