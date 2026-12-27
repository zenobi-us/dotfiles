---
alwaysApply: true
description: Stop after Git authentication fails and prevent interactive credential prompts.
---

# Git authentication: fail closed

- Before any Git network operation, disable credential prompts: `GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=/usr/bin/false SSH_ASKPASS=/usr/bin/false GCM_INTERACTIVE=never`. Apply these settings to Bash, PTY commands, eval subprocesses, scripts, and delegated work.
- Use the configured remote and existing credentials. Keep all prompt guards enabled. Never open a credential dialog or browser login for Git.
- If Git reports an authentication failure, missing credentials, HTTP 401, HTTP 403, or a cancelled credential prompt, stop the current turn immediately. Report the failed operation without exposing credentials. Wait for the user to resolve authentication and explicitly authorize another attempt.
- After that failure, do not retry, loop, start background work, change HTTPS to SSH, change remotes or credential helpers, launch a login flow, or delegate another attempt. Do not continue unrelated work in that turn.
- Treat a closed password dialog as a refusal, not a retry signal.

