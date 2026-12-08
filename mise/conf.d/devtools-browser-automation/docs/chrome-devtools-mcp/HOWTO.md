# Inspect a page with the Chrome DevTools CLI

## Result

List the pages in an isolated Chrome browser and inspect a page with a text snapshot.

## Prerequisites

Install mise and Chrome. The session examples use `uuidgen`. Run the commands from the Dotfiles repository root.

## Use an isolated browser

1. If the CLI is not installed, install the package declared by Dotfiles:

   ```sh
   mise install npm:chrome-devtools-mcp
   ```

2. Generate a fresh session ID. List pages to start a headless, isolated browser:

   ```sh
   session_id=$(uuidgen)
   mise exec -- chrome-devtools list_pages --sessionId="$session_id"
   ```

   If the CLI cannot find Chrome, start the same session with the path to your Chrome executable. Then list pages again:

   ```sh
   mise exec -- chrome-devtools start --sessionId="$session_id" --executablePath="/path/to/chrome"
   mise exec -- chrome-devtools list_pages --sessionId="$session_id"
   ```

3. Take a snapshot with the page ID from the list. This example uses page `1`:

   ```sh
   mise exec -- chrome-devtools take_snapshot 1 --sessionId="$session_id"
   ```

4. When you finish, stop the daemon for this session:

   ```sh
   mise exec -- chrome-devtools stop --sessionId="$session_id"
   ```

In a mise-activated shell, omit `mise exec --` to run `chrome-devtools` directly.

## Verification

The snapshot shows the page URL and its structure. If the browser opened a blank page, expect `about:blank`.

## Attach to an existing Chrome Beta session

Use this option only with the user's authorization. Chrome Beta must already be running with remote debugging enabled.

```sh
session_id=$(uuidgen)
mise exec -- chrome-devtools start --sessionId="$session_id" --autoConnect --channel=beta
mise exec -- chrome-devtools list_pages --sessionId="$session_id"
```

Approve the connection in Chrome if prompted. Use the same session ID for later commands. Stop only the daemon you started when you finish.

## Recovery

If mise cannot find the CLI, run `mise which chrome-devtools` from the repository root. If page lookup fails, list pages again with the same session ID.

[Chrome DevTools overview](README.md).

