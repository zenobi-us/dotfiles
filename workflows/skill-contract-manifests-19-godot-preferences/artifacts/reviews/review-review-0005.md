# Godot preference contract review

## Verdict

FAILURE

Standards: 0 findings. Spec: 2 blocking findings; highest severity: high. No fixes were made.

## Scope

- **Ticket:** tracker/tickets/skill-contract-manifests-19-godot-preferences.md
- **Initiative:** tracker/initiatives/skill-contract-manifests/index.md
- **Source branch:** feature/skill-contract-manifests-19-godot-preferences
- **Base branch:** master
- **Source commit:** e286b535992582b448654b4c5975f6660f81f463
- **Source tree:** 60d9df3edea29e36a6e73d4352ac2262c564e509
- **Frozen review_base_commit:** 492ad060f650a47d48d0f1b3962df5f6ab0655aa
- **Timestamp:** 2026-11-30T08:49:25.118Z
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles
- **Diff:** git diff 492ad060f650a47d48d0f1b3962df5f6ab0655aa...e286b535992582b448654b4c5975f6660f81f463
- **Commit list:** e286b535 feat: tracker/tickets/skill-contract-manifests-19-godot-preferences.md

### changed_scope

- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-brainstorming
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

### affected_contracts

- godot-project-preferences/v1
- godot-project-preferences-legacy/v1
- skill-contract-manifest/v1
- personal preference path normalization and hash collision identity
- mentor/brainstorming preference writes and shell project reads
- developer plugin generated version metadata

## Standards

The independent Standards reviewer found no documented violations or supported judgement-call smells. It reviewed the owner, upgrade integration, manifests, guidance, shell reader, tests, and generated metadata. It skipped tool-enforced rules. It ran no tests, builds, linters, or formatters.

Standards sources: supplied AGENTS.md; CONTEXT-MAP.md; CONTEXT.md; docs/agents/domain.md; docs/adr/index.md; skill-contracts ownership rules. The ADR index lists only the unrelated Pi Ink trust-boundary decision. No Godot ADR applies.

## Spec

The independent Spec reviewer found SPEC-1. The review owner confirmed it through the actual owner command and added SPEC-2 after another boundary check.

### SPEC-1 — high — Project normalization persists unreadable state

**NO ADR:** No Godot ADR applies. The canonical ticket and the delivered preference definition govern this behavior.

**Location:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/state.ts:17-24. The creation path at scripts/preferences.ts:31-32 writes before its final validation.

**Requirement:** “Define canonical project-path normalisation, the path-derived storage key, collision checks”. The owner definition requires a canonical stored project.

**Description:** Normalization handles a Git Bash drive prefix before collapsing parent segments. For the valid absolute input /tmp/../c/game, the first call returns /c/game; the next returns C:/game. The storage key re-normalizes the path. New-file creation writes project /c/game to the key for C:/game. Both merge and read exit 1 with “Unsupported or invalid preference contract.” The failed merge leaves a preference file that the owner cannot read or update.

**Required change:** Make canonical normalization idempotent across drive and POSIX spellings. Compute storage identity from that stable result. Validate the complete new record before opening its destination. Add an owner-command regression for normalized paths that expose a drive-like prefix.

**Validation command:** Run from /tmp. The captured result exits 1 before a fix; it must exit 0 after a fix.

~~~sh
/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun -e 'const {mkdtempSync,existsSync,readFileSync}=require("node:fs"); const h=mkdtempSync("/tmp/godot-path-check-"); const run=(...a)=>Bun.spawnSync([process.execPath,"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",...a],{cwd:"/tmp",env:{...process.env,HOME:h}}); const p="/tmp/../c/game"; const m=run("merge",p,'\''{"mode":"mentor"}'\''); const r=run("read",p); console.log(JSON.stringify({merge_exit:m.exitCode,read_exit:r.exitCode,merge_error:m.stderr.toString(),read_error:r.stderr.toString()})); if(m.exitCode!==0||r.exitCode!==0)process.exit(1);'
~~~

**Observed result:** merge exit 1; read exit 1. The persisted object has schemaVersion godot-project-preferences/v1, project /c/game, and mode mentor.

### SPEC-2 — medium — Explicitly tagged legacy input bypasses its declared shape

**NO ADR:** No Godot ADR applies. The authoritative legacy definition and ticket rejection criterion govern this behavior.

**Location:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/state.ts:47-54.

**Requirement:** The ticket requires “Reject unsupported identities without changing the source.” The delivered references/preferences-legacy.md says “No schemaVersion or schema field is present” and “An explicit legacy identifier is not supported on disk.”

**Description:** validate accepts the legacy identifier whenever identity(value) returns it. It does not require schemaVersion to be absent for that contract. A file with schemaVersion godot-project-preferences-legacy/v1 is read successfully. An authorized merge upgrades and rewrites it. This accepts a shape excluded by the authoritative definition and changes bytes that must be rejected unchanged.

**Required change:** Reject an explicit identifier for the unversioned legacy contract in its owner validator. Keep supported untagged legacy reads and lossless merges working. Cover tagged legacy read and merge rejection with exact byte preservation.

**Validation command:** Run from /tmp. The captured result exits 1 before a fix; it must exit 0 after a fix.

~~~sh
/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun -e 'const {mkdtempSync,mkdirSync,writeFileSync,readFileSync}=require("node:fs"); const h=mkdtempSync("/tmp/godot-legacy-check-"); const run=(...a)=>Bun.spawnSync([process.execPath,"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",...a],{cwd:"/tmp",env:{...process.env,HOME:h}}); const p="/tmp/game"; const f=run("path",p).stdout.toString().trim(); mkdirSync(h+"/.godot-prompter/state",{recursive:true}); const original=JSON.stringify({schemaVersion:"godot-project-preferences-legacy/v1",project:p,mode:"mentor"}); writeFileSync(f,original); const r=run("read",p); const m=run("merge",p,'\''{"mode":"normal"}'\''); const unchanged=readFileSync(f,"utf8")===original; console.log(JSON.stringify({read_exit:r.exitCode,merge_exit:m.exitCode,unchanged})); if(r.exitCode===0||m.exitCode===0||!unchanged)process.exit(1);'
~~~

**Observed result:** read exit 0; merge exit 0; original bytes changed. The merged object uses the current identifier.

## Integration checks and validation

| Check | Observed result |
| --- | --- |
| Required preferences.test.ts command | 7 pass, 0 fail, 41 assertions |
| Required bash -n session_start.sh | Exit 0 |
| Public skill-contracts validate for mentor, brainstorming, project | All three exit 0; declarations resolve to the shared owner |
| Actual owner read and authorized current merge | Personal state persisted; nested custom metadata and existing preferences retained |
| Actual owner reads and merges for both untagged historical shapes | Reads preserve exact bytes; merges add current identity and preserve custom metadata |
| Actual owner unknown v99 read and merge | Both exit 1; exact source bytes preserved |
| Shell consumer with isolated HOME and configured Bun version | Exit 0; mentor card restored; declined offer suppressed |
| Shell consumer before isolated mise version configuration | Exit 0, but stderr reports no Bun shim version; mentor card absent |
| SPEC-1 correctness probe | Exit 1; confirmed blocking defect |
| SPEC-2 rejection and preservation probe | Exit 1; confirmed blocking defect |

The first shell smoke used an isolated HOME without a mise Bun selection. Setting MISE_BUN_VERSION=1.4.4 and the installed MISE_DATA_DIR made the real hook work. Owner commands used installed Bun directly from /tmp. Native Windows execution was not available. The existing test covers native-drive and Git Bash spellings on Linux.

### integration_checks

These arrays are actual commands. Unknown-v99 rejection scenarios intentionally return nonzero. The two correctness probes above fail acceptance.

~~~json
[
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "test",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.test.ts"
    ]
  },
  {
    "argv": [
      "bash",
      "-n",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "validate",
      "--skill",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "validate",
      "--skill",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-brainstorming"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "validate",
      "--skill",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "read",
      "/tmp/godot-review-smoke-7IRXkA/game"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/godot-review-smoke-7IRXkA/game",
      "{\"mode\":\"mentor\",\"level\":\"intermediate\",\"language\":\"csharp\"}"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/godot-review-smoke-7IRXkA/game",
      "{\"section_offer\":\"declined\"}"
    ]
  },
  {
    "argv": [
      "bash",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "read",
      "/tmp/godot-review-smoke-7IRXkA/game"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/godot-review-smoke-7IRXkA/game",
      "{\"language\":\"csharp\"}"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "read",
      "/tmp/godot-review-smoke-7IRXkA/game"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/godot-review-smoke-7IRXkA/game",
      "{\"language\":\"csharp\"}"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "read",
      "/tmp/godot-review-smoke-7IRXkA/game"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/godot-review-smoke-7IRXkA/game",
      "{\"mode\":\"normal\"}"
    ]
  },
  {
    "argv": [
      "bash",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "read",
      "/tmp/godot-review-smoke-7IRXkA/game"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/godot-review-smoke-7IRXkA/game",
      "{\"mode\":\"normal\"}"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "path",
      "/tmp/../c/game"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "merge",
      "/tmp/../c/game",
      "{\"mode\":\"mentor\"}"
    ]
  },
  {
    "argv": [
      "/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts",
      "read",
      "/tmp/../c/game"
    ]
  }
]
~~~

## Provenance and concurrency

Read implementation-0002.yaml, start-complete-0003.yaml, the implementation PR draft, and review-start-0004.yaml from the publication checkout. Read-only inspection reports valid receipt history and the frozen clean source. Its unknown-owner recovery warning concerns the parent session. The authoritative review-start-0004 supplies same-parent ownership and implementation shutdown evidence. This assigned review does not resume the implementation child.

Both checkouts resolve to the same real Git common directory: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. The parent scope assessment records no concrete review blocker. Generated metadata and ticket 18 declarations overlap other streams. Review made no source writes. Preserve existing pinned definitions and validate generated version metadata against the integration base before merge. Base-only movement does not invalidate this source review.

Standards run b6c362ec-a1ce-4899-afee-e8ef2630e759 and Spec run 1c22df95-d9cf-4981-bb7b-17da16378840 used fresh independent sessions concurrently. Both delivered review-axis/v1 reports. Their hashes were verified and acknowledged. Both child terminals were removed. Both retained resource reports confirm process shutdown. No service was started. The review terminal remains for parent closure.

## Evidence

- **Command log:** workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/review-0005/commands.json
- **Persisted content:** workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/review-0005/persisted-content.json
- **Resource evidence:** workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/review-0005/resources.json

Standards: 0 findings. Spec: 2 findings, high and medium. Verdict: FAILURE.

