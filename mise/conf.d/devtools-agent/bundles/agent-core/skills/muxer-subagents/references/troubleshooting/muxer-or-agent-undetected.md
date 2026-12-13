# Troubleshooting: muxer or agent comes back unknown unexpectedly

## Symptom

`scripts/router.ts detect-muxer` prints `unknown-muxer`, or `detect-agent` prints `unknown-agent`, even though a muxer or agent is actually active.

## Cause

Detection checks these agent markers in priority order: `OMPCODE=1` (omp), `PI_CODING_AGENT=true` or `AI_AGENT=pi` (pi), `AGENT=zot` (zot), `AGENT=codex` (codex), and `CLAUDECODE=1` (claude). If none match, the router returns `unknown-agent`. Pi's SDK-embedded mode does not set its markers; its CLI-launched sessions do.

Muxer detection checks Herdr TUI, Zellij, tmux, Tern, then herdr-app. Tern requires a non-empty `TERN_PANE`; `TERN_WINDOW_KEY` (including the valid empty first-window key) and `TERN_DAEMON_SOCKET` alone do not select it. Nested Herdr TUI, Zellij, and tmux markers win over an inherited Tern pane. Read `../muxers/tern.md`.

Anything outside those markers reports `unknown-muxer`/`unknown-agent` on purpose, rather than guessing from a weaker signal like a binary being on `PATH`.

For the desktop app, a non-empty `HC_TERMINAL_ID` selects `herdr-app` only when no explicit nested muxer marker wins. The older TUI still uses `HERDR_ENV=1`. A core address does not prove that the window is open; check `herdr-app ls` before launching. Read `../muxers/herdr-app.md`.

For Tern, a non-empty `TERN_PANE` selects `tern` only when no nested tmux, Zellij, or Herdr TUI marker wins. `TERM_PROGRAM=tern` alone is not a marker. Read `../muxers/tern.md`.

## Fix

- Pass the override explicitly to the installed router: `"$SKILL_DIR/scripts/router.ts" contracts --muxer tern --agent omp`, after confirming the active muxer and agent. Pass the same explicit options to `spawn` when detection cannot see the caller pane.
- If a new, real, confirmed signal appears, update the owning muxer or agent module, its registration in `scripts/modules/index.ts`, and its matching contract reference. Do not add weak signals such as executable availability.
- Never silently pick a muxer or agent when detection returns `unknown-muxer`/`unknown-agent` and no override was given — ask the user.

