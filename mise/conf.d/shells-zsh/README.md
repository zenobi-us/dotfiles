# ZSH Configuration

A modular zsh configuration using [zinit](https://github.com/zdharma-continuum/zinit) as the plugin manager, organized around shell phases and functionality domains.

---

## Quick Reference

### Everyday Commands

| Command | Description |
|---------|-------------|
| `dotfiles` | **Interactive fzf selector** (ESC or empty = apply all) |
| `dotfiles shells` | Apply only the `shells` manifest |
| `dotfiles shells,git` | Apply multiple manifests (comma-separated) |
| `assume` | AWS profile switcher (granted) |

### Git Utilities

| Command | Description |
|---------|-------------|
| `resign-commits [email]` | Re-sign commits with GPG for a given email |
| `git_forge_all_commits [email] [name]` | Rewrite all commit authors (use carefully) |

### Keybindings (Selection Mode)

| Keys | Action |
|------|--------|
| `Shift+←/→` | Select character left/right |
| `Shift+↑/↓` | Select line up/down |
| `Shift+Home/End` | Select to start/end of line |
| `Ctrl+Shift+←/→` | Select word left/right |
| `Ctrl+←/→` | Move word (deselects) |
| `Del / Backspace` | Delete selected region |

---

## Architecture

```
.zshenv          # Entry point: sets DOTFILE_ROOT, loads env modules
    └── zinit.zsh
        └── zinit_load_env_modules()

.zprofile        # Login shells: loads profile modules
    └── zinit.zsh
        └── zinit_load_profile_modules()

.zshrc           # Interactive shells (external, sources zprofile patterns)
    └── zinit_load_interactive_modules()
```

### Module Naming Convention

Modules follow a `<domain>__<phase>.zsh` pattern:

| Suffix | Phase | When Loaded | Example |
|--------|-------|-------------|---------|
| `__env` | Environment | Every shell (`.zshenv`) | `mise__env.zsh` |
| `__profile` | Login | Login shells (`.zprofile`) | `alacritty__profile.zsh` |
| `__config` | Interactive | Interactive shells | `mise__config.zsh` |
| `__aliases` | Interactive | Interactive shells | `dotfiles__aliases.zsh` |

---

## How Zinit Loads

### Bootstrap (`zinit.zsh`)

```zsh
# Auto-installs zinit if missing
ZINIT_HOME="${XDG_DATA_HOME:-${HOME}/.local/share}/zinit/zinit.git"
[ ! -d $ZINIT_HOME/.git ] && git clone https://github.com/zdharma-continuum/zinit.git "$ZINIT_HOME"
source "${ZINIT_HOME}/zinit.zsh"
```

### Local Module Loader

```zsh
zinit_load_local_module() {
  local module_file="$DOTFILE_ROOT/modules/$1"
  [[ -f "$module_file" ]] && zinit snippet "$module_file"
}
```

### Phase Functions

| Function | Called From | Purpose |
|----------|-------------|---------|
| `zinit_load_env_modules` | `.zshenv` | PATH, exports, env vars |
| `zinit_load_profile_modules` | `.zprofile` | Login-time setup |
| `zinit_load_interactive_modules` | `.zshrc` | Completions, aliases, keybindings |

### Bundled Plugins

| Plugin | Purpose |
|--------|---------|
| `junegunn/fzf` | Fuzzy finder (installed from gh-r) |
| `Aloxaf/fzf-tab` | Tab completion via fzf |
| `loiccoyle/zsh-github-copilot` | Copilot suggestions |

---

## Helper Libraries (`lib/`)

Portable shell functions sourced by modules or scripts.

### `logging.sh`

Colored, leveled logging for scripts.

```bash
source "$DOTFILE_ROOT/lib/logging.sh"

info "Starting process"       # [INFO] Starting process
success "Completed"           # [SUCCESS] Completed
warning "Check this"          # [WARNING] Check this
error "Something failed"      # [ERROR] Something failed
debug "Verbose info"          # Only shows if DEBUG is set
fatal "Unrecoverable"         # Prints and exits 1
```

### `bashkit.sh`

Argument and environment validation.

```bash
source "$DOTFILE_ROOT/lib/bashkit.sh"

require_arg "$1" "filename"           # Exits if $1 is empty
require_envvar "API_KEY"              # Exits if $API_KEY is unset
requires_command "jq" "jq is needed"  # Exits if jq not found
confirm "Continue? [y/N]"             # Prompts, exits on non-y
```

### `osinformation.sh`

Platform detection.

```bash
source "$DOTFILE_ROOT/lib/osinformation.sh"

echo "$MACHINE_OS"          # "darwin" or "linux"
echo "$MACHINE_PROCESSOR"   # "m1", "x86_64", etc.
```

### `absolutepath.sh`

```bash
source "$DOTFILE_ROOT/lib/absolutepath.sh"

absolute_path "../relative/path"   # /full/resolved/path
```

### `case.sh`

```bash
source "$DOTFILE_ROOT/lib/case.sh"

tolowercase "HELLO"   # hello
```

---

## The `dotfiles` Command

The `dotfiles__aliases.zsh` module wraps `mise bootstrap`.

### Usage

```zsh
# Apply full bootstrap
dotfiles

# Apply one bootstrap phase
dotfiles --only dotfiles
dotfiles --only tools

# Preview changes
dotfiles --dry-run
```

### How It Works

1. **Root Detection** (`_dotfiles_repo_root`)
   - Uses `$DOTFILE_REPO_ROOT` if set
   - Falls back to `git rev-parse --show-toplevel`

2. **Apply** (`dotfiles`)
   - Runs `mise -C "$repo_root" bootstrap --yes "$@"`

3. **Completion** (`_dotfiles_completion`)
   - Completes known `mise bootstrap` part names
   - Supports multiple completion systems (compdef, _comps, zicompdef, zpcompdef)

---

## Extending the Configuration

### Adding a New Module

1. Create `modules/<domain>__<phase>.zsh`:

```zsh
# modules/myapp__config.zsh
if command -v myapp &>/dev/null; then
  eval "$(myapp init zsh)"
  alias ma='myapp'
fi
```

2. Register in `zinit.zsh` under the appropriate phase function:

```zsh
zinit_load_interactive_modules() {
  # ... existing modules ...
  zinit_load_local_module "myapp__config.zsh"
}
```

### Adding a Platform-Specific Module

Use conditional loading for OS-specific config:

```zsh
# In zinit.zsh
zinit_load_interactive_modules() {
  zinit_load_local_module "keybindings__config.zsh"
  [[ "$OSTYPE" == linux* ]] && zinit_load_local_module "keybindings__config-linux.zsh"
  [[ "$OSTYPE" == darwin* ]] && zinit_load_local_module "keybindings__config-darwin.zsh"
}
```

### Adding a New Zinit Plugin

```zsh
# In zinit.zsh, after bootstrap

# Simple light load
zinit light author/plugin

# With ice modifiers (download binary from GitHub releases)
zi ice from"gh-r" as"program"
zi light author/cli-tool

# With compile-time setup
zinit ice as"command" from"gh-r" \
    atclone"./tool init zsh > init.zsh" \
    atpull"%atclone" src"init.zsh"
zinit light author/tool
```

### Adding Helper Functions

Create or extend files in `lib/`:

```bash
# lib/myhelpers.sh
my_function() {
  local arg="$1"
  # ...
}
```

Source in modules:

```zsh
source "$DOTFILE_ROOT/lib/myhelpers.sh"
```

---

## Environment Variables

| Variable | Set In | Purpose |
|----------|--------|---------|
| `DOTFILE_ROOT` | `.zshenv` | Path to `.mise/conf.d/shells-zsh/` |
| `DOTFILE_REPO_ROOT` | `.zshenv` | Git root of dotfiles repo |
| `HEREDIR` | `.zshenv` | Alias for config directory |
| `MACHINE_OS` | `osinformation.sh` | `darwin` or `linux` |
| `MACHINE_PROCESSOR` | `osinformation.sh` | CPU architecture |
| `MISE_ACTIVATED` | `mise__env.zsh` | Marker that mise is active |

---

## Troubleshooting

### Zinit Not Loading

```zsh
# Check zinit location
ls -la "${XDG_DATA_HOME:-$HOME/.local/share}/zinit/zinit.git"

# Re-clone if corrupt
rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/zinit"
source ~/.zshenv
```

### Completions Not Working

```zsh
# Rebuild completion cache
rm -f ~/.zcompdump
autoload -Uz compinit && compinit
```

### Module Not Loading

```zsh
# Debug: check if file exists
ls -la "$DOTFILE_ROOT/modules/mymodule__config.zsh"

# Debug: manually source
source "$DOTFILE_ROOT/modules/mymodule__config.zsh"
```

---

## File Structure

```
.mise/conf.d/shells-zsh/
├── .zshenv              # Entry point (env vars, PATH)
├── .zprofile            # Login shell setup
├── .zcompdump           # Completion cache (generated)
├── zinit.zsh            # Plugin manager + phase loaders
├── README.md            # This file
├── lib/                 # Portable shell helpers
│   ├── absolutepath.sh
│   ├── bashkit.sh
│   ├── case.sh
│   ├── logging.sh
│   └── osinformation.sh
└── modules/             # Domain-specific configs
    ├── *__env.zsh       # Environment phase
    ├── *__profile.zsh   # Login phase
    ├── *__config.zsh    # Interactive phase
    └── *__aliases.zsh   # Commands & aliases
```

## Notable items

- **[Zsh phase loader](docs/zsh-loader/README.md)** — Load explicitly registered shell modules through Zinit.
- **[fzf command](docs/fzf/README.md)** — Acquire the fzf command through Zinit GitHub releases.
- **[fzf-tab completion plugin](docs/fzf-tab/README.md)** — Choose completion candidates through the fzf-tab plugin.
- **[Mise shell integration](docs/mise-shell-integration/README.md)** — Activate mise for environment, login, and interactive Zsh phases.
- **[dotfiles bootstrap command](docs/dotfiles-command/README.md)** — Forward bootstrap options to the detected Dotfiles repository.
- **[McFly history search](docs/mcfly/README.md)** — Initialise McFly history search in interactive Zsh.
- **[Selection-aware Zsh keybindings](docs/keybindings/README.md)** — Provide word movement and selection-aware editing widgets.
- **[Clipboard image path helper](docs/clipimg/README.md)** — Save a Wayland clipboard image as a temporary PNG for terminal tools.
- **[Terminal font picker](docs/shellfont/README.md)** — Choose an installed font and update a supported terminal configuration.
- **[Git history rewrite helpers](docs/git-history-helpers/README.md)** — Provide explicit commit re-signing and author-rewrite functions.
- **[Home Assistant vault command](docs/hass-local/README.md)** — Run Home Assistant CLI with a vault-selected fnox profile.
- **[Zellij helper commands](docs/zellij-helpers/README.md)** — Select a Zellij session or reload the configured agent-thread plugin.
- **[Granted AWS profile integration](docs/granted-integration/README.md)** — Source assume and add Granted completion directories to Zsh.
- **[WSL environment integration](docs/wsl-integration/README.md)** — Select the WSL2 mise environment and add limited Windows interop paths.
- **[Prompt and terminal environment](docs/prompt-terminal-integration/README.md)** — Initialise Starship and set terminal capability environment in Zsh.
- **[Worktrunk shell integration](docs/worktrunk-shell-integration/README.md)** — Initialise Worktrunk shell support when wt is available.

The original guide above remains preserved. Current item guides distinguish active loader calls from dormant fragments and note source/guide discrepancies.
