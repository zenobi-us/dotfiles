---
title: Diagnose YubiKey access on Bazzite
---

1. Ask the agent: "Use yubikey-bazzite to diagnose my GPG/gopass card or PIN prompt failure."
2. Leave the failed state intact until the agent captures service and USB evidence. Share the prompt text, not your PIN or vault content.
3. Cancel a pending prompt before a proposed scdaemon restart. Approve any system change separately.
4. Retry the original vault operation privately. For an idle or suspend failure, repeat that trigger before treating the issue as fixed.
