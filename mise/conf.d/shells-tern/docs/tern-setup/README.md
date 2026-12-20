# Tern configuration and plugin links

Tern reads `settings.json` from the directory in `TERN_CONFIG_DIR`. Dotfiles points Tern directly at the module’s `config/` directory so that Tern can write its configuration in place.

## How bootstrap sets the configuration directory

- **Linux:** The [Linux configuration](../../mise.linux.toml) sets `TERN_CONFIG_DIR` for systemd user sessions.
- **macOS:** The [macOS configuration](../../mise.macos.toml) runs a launch agent that sets the variable at login.
- **Windows:** The [Windows setup script](../../windows-setup.ps1) sets the variable for the current user and uses `tern.com` to link plugins.

The [Mise configuration](../../mise.toml) also sets the variable for shells that load it. After Dotfiles deploys its files, the platform setup script links each prototype with a `plugin.toml`. Each link points to the plugin’s source directory instead of copying the plugin.

For Linux and macOS, see [Link and verify the local Tern plugins](HOWTO.md).
