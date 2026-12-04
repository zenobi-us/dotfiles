---
name: yubikey-bazzite
description: Diagnoses YubiKey OpenPGP, GnuPG, gopass, pcscd (sometimes called pscd), and missing PIN prompts on Bazzite. Uses service, USB, and pinentry evidence to choose safe recovery and verify the affected operation.
---
# YubiKey on Bazzite

Separate card access from PIN entry. A successful restart is recovery, not proof of the cause.

## Inspect before changing

1. Confirm the affected host is Bazzite. Use the host environment, not a toolbox or distrobox service namespace. Locate the existing dotfiles configuration before adding persistent settings. Load the mise skill for bootstrap or managed configuration changes.
2. Record the exact prompt text and whether failure follows idle, suspend, unplug, or another smart-card client. A dialog without an input field can request insertion or touch; it does not prove a pinentry failure.
3. Run the read-only checks below as the normal user. Keep card identifiers and logs private. Do not read vault entries, private key files, or PINs.

## Choose one branch

| Evidence | Next action |
| --- | --- |
| Card status succeeds; gopass prompt fails | Inspect pinentry and agent environment, then retry the original operation. |
| Card status fails; socket is disabled or inactive | Inspect the unit and policy. If PC/SC is the selected backend, restore socket activation with administrator approval. |
| Card status fails; service is healthy | Try the user-level recovery below. Investigate reader ownership if it persists. |
| USB pipe errors or device loss | Match kernel and pcscd timestamps to unplug, suspend, and hub events. Test a direct USB port before persistent changes. |
| Failure has already cleared | Report recovered/unconfirmed. Capture the next failure before another restart. |

### Card and service checks

```sh
gpgconf --list-dirs
timeout 15s gpg --card-status
systemctl status pcscd.socket pcscd.service --no-pager
systemctl cat pcscd.socket pcscd.service
journalctl -b -u pcscd.service --no-pager -n 60
journalctl -b -k --no-pager -g "usb|Yubico|YubiKey" -n 60
```

An inactive pcscd.service can be normal when socket activation and --auto-exit are configured. An active socket does not prove card I/O works. Inspect the installed unit instead of assuming distro defaults.

Start recovery with the smallest affected process. Cancel the pending prompt first; killing scdaemon interrupts other active GnuPG card operations:

```sh
gpgconf --kill scdaemon
timeout 15s gpg --card-status
```

GnuPG starts scdaemon on demand. If this fails, inspect the current journal and device state before escalating to an administrator restart of pcscd.service. Do not run gpg or gopass with sudo. Do not grant passwordless sudo, relax device permissions, or schedule blind restarts.

GnuPG can use its own CCID driver or PC/SC. Inspect the active GnuPG home from gpgconf and its scdaemon.conf, plus system configuration. Consider disable-ccid only when evidence supports moving card access to PC/SC or resolving competing reader ownership. Check that the installed scdaemon supports it, preserve unrelated settings, and restart only scdaemon after an approved change. Do not force this setting for every failure.

### PIN prompt checks

If card status works, inspect gpgconf --check-programs and the active gpg-agent.conf for pinentry-program. Missing gpgsm alone does not establish an OpenPGP failure. Confirm that the selected pinentry exists and matches the desktop or terminal session.

For terminal pinentry, inspect tty and GPG_TTY. Set GPG_TTY from a real terminal and update the agent's startup terminal only when that branch applies. For graphical pinentry, inspect the agent's display/session environment. Do not force terminal pinentry to work around a reader error. Retry the original operation without logging its secret output.

### USB and idle failures

Use lsusb and udevadm info to locate the current YubiKey and parent hub. Read their power/control and runtime_status under /sys/bus/usb/devices. Discover the path each time; never copy a device number from an old incident.

power/control=auto permits runtime suspend; it does not prove suspend caused the failure. LIBUSB_ERROR_NO_DEVICE during an intentional unplug is expected. LIBUSB_ERROR_PIPE alone does not identify autosuspend, permissions, or reader contention as the cause.

If a repeatable idle failure supports a power-management experiment, change only the affected device first. Explain the hypothesis and rollback before writing. A persistent, approved trial uses /etc/udev/rules.d on Bazzite, scoped to the observed vendor/product IDs. Match usb_device and an existing power/control attribute. Reload rules and replug or trigger only the matching device. Record the previous value, remove only the rule added for the trial to roll back, then restore the previous value or replug. Do not disable USB power saving globally or edit /usr.

## Example and completion

Example: card status works after a pcscd restart; earlier pipe errors coincide with replugging; power/control is auto. Verdict: recovered, cause unconfirmed. Capture a future failure before restarting. Neither keep-alive configuration nor autosuspend changes are a proven fix from these observations.

After each change, run gpg --card-status and ask the user to retry the original gopass operation without revealing the secret. Verify idle/suspend recovery across the original trigger before calling that failure fixed. Report observed results, remaining uncertainty, persistent files changed, and rollback. Never reset the YubiKey, change its PIN, or change key material as troubleshooting.
