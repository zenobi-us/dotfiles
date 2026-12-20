# Link and verify the local Tern plugins

Use this procedure on Linux or macOS to link the Dotfiles prototypes after installing Tern. Run it from the root of your Dotfiles checkout.

1. Make sure that `tern` is on your `PATH`:

   ```sh
   tern --version
   ```

2. Back up the `.path` files for the two Dotfiles prototypes. The backup records which files were absent.

   **Caution:** If `prototypes/` contains other plugins, do not use this procedure. The backup covers only the two IDs shown.
   Setup replaces links one at a time. If a replacement fails, earlier changes remain and the failed link can be absent.

   ```sh
   tern_root="$PWD/mise/conf.d/shells-tern"
   links="$tern_root/config/plugins"
   backup=$(
     set -eu
     dir=$(mktemp -d "${TMPDIR:-/tmp}/tern-links.XXXXXXXX")
     for id in worktree-sidebar-demo context-explorer-prototype; do
       if [ -f "$links/$id.path" ]; then
         cp "$links/$id.path" "$dir/"
       else
         touch "$dir/$id.absent"
       fi
     done
     printf '%s\n' "$dir"
   )
   ```

   If the backup fails, stop before setup. Keep the backup and use the same shell until setup or rollback is complete.

3. Run the [Unix setup script](../../unix-setup.sh) that Dotfiles bootstrap uses:

   ```sh
   sh "$tern_root/unix-setup.sh" "$tern_root/config" "$tern_root/prototypes"
   ```

4. Make sure that Tern lists `worktree-sidebar-demo` and `context-explorer-prototype` as linked plugins:

   ```sh
   TERN_CONFIG_DIR="$tern_root/config" tern plugin list
   ```

## Roll back the whole setup

1. If setup fails, restore both link entries from the backup. This command copies and compares the saved files byte for byte. It removes a link only if the backup records its prior absence.

   ```sh
   (
     set -eu
     : "${backup:?Run the backup step first}"
     for id in worktree-sidebar-demo context-explorer-prototype; do
       link="$links/$id.path"
       if [ -f "$backup/$id.path" ]; then
         cp "$backup/$id.path" "$link"
         cmp "$backup/$id.path" "$link"
       elif [ -f "$backup/$id.absent" ]; then
         rm -f "$link"
       else
         printf 'No backup record for %s\n' "$id" >&2
         exit 1
       fi
     done
   )
   ```

2. Make sure that each restored `.path` points to a package with a `plugin.toml` that declares the recorded ID.
   If the target or manifest is missing, or the ID differs, stop. Restore the original package at the saved path.
   Do not run `tern plugin link` on a package with a different ID. It can replace an unrelated link.
3. After Tern loads the configuration again, run `tern plugin list` as in step 4 of setup. Make sure that Tern reports no load error for the restored plugins.

A successful rollback restores the link entries only. It does not restore the packages or reload Tern.

If the setup script skips the links because it cannot find `tern`, correct your `PATH` and repeat setup.
If a desktop launch uses the wrong configuration directory, sign out and sign back in after Dotfiles bootstrap.

Return to [Tern configuration and plugin links](README.md) for the platform setup details.
