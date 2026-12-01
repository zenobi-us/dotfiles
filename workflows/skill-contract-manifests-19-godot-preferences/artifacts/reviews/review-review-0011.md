# Godot preference contract review — attempt 2

## Verdict

FAILURE. Standards: 0 findings. Spec: 1 blocking finding, medium severity (P2). Both prior findings are resolved. No source changes were made.

## Frozen scope

- **Ticket:** tracker/tickets/skill-contract-manifests-19-godot-preferences.md
- **Initiative:** tracker/initiatives/skill-contract-manifests/index.md
- **Source branch:** feature/skill-contract-manifests-19-godot-preferences
- **Base branch:** master
- **Source commit:** 718bd1df693d564556b37c13cbb68b8bcf439a44
- **Source tree:** 6a7f88a761747efff68f5f17f973edc9c19ea025
- **review_base_commit:** 29dcd93c625ccbde488c843eb9f86f04c972125a
- **Timestamp:** 2026-11-30T21:39:35.859068Z
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles
- **Diff:** git diff 29dcd93c625ccbde488c843eb9f86f04c972125a...718bd1df693d564556b37c13cbb68b8bcf439a44
- **Commits:** e286b535 implementation; 36ff88f6 SPEC-1 fix; 718bd1df SPEC-2 fix.

### changed_scope

- **Path:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor
- **Path:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-brainstorming
- **Path:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project
- **Path:** mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- **Path:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

### affected_contracts

- **Contract:** godot-project-preferences/v1
- **Contract:** godot-project-preferences-legacy/v1
- **Contract:** skill-contract-manifest/v1
- **Contract:** personal preference canonical path/storage/collision identity
- **Contract:** mentor and brainstorming producers / shell project consumer
- **Contract:** generated developer plugin version metadata

## Standards

No actionable documented-standard violations or baseline code smells found in the reviewed changes. The three manifests keep produced and accepted contracts separate and reference the godot-mentor owner definition. The owner adapter uses the shared upgrade writer rather than a second upgrade implementation. Current and historical validation remain distinct; explicit legacy tags are rejected. The path fix reprocesses drive prefixes exposed by normalization. Preference guidance, owner commands, shell readers, and generated plugin versions agree. Reviewed all 16 changed files, including both fixes. This was a read-only source review. No build, lint, test, formatter, or behavioral checks ran; the parent owns verification. NO ADR: the supplied ADR index contains no Godot-specific decision.

Standards sources: supplied AGENTS.md; CONTEXT-MAP.md; CONTEXT.md; docs/agents/domain.md; docs/adr/index.md; skill-contracts manifest and upgrade ownership rules. The ADR index lists only the unrelated Pi Ink cleanup decision. No Godot ADR applies. Generated plugin and marketplace versions both read 0.2.89 in the frozen diff.

## Spec

Static review of the full frozen diff and both fixes. The explicit legacy-identity rejection and exposed-drive-prefix normalization fixes address their documented cases. Shared definitions, independent production/acceptance declarations, collision checks, authorized merges, and historical handling are present. One remaining repository-storage boundary gap. Mentor restoration stays outside this review. No source changes or build, lint, test, formatter, or runtime checks were run, as instructed. Parent must verify the proposed rejection scenario.

The review owner confirmed the proposed storage finding through the real owner command. The finding is no longer an inference.

### SPEC-3 — medium (P2) — Personal preferences can enter the game repository

**NO ADR:** No Godot ADR exists. The canonical ticket's acceptance criterion states: “Do not move personal preferences into a game repository.” This explicit storage boundary governs the finding.

**File and line:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts:29-31; the containment helper at lines 64-66 receives only the engine project directory.

**Description:** A game repository can contain its Godot project under source/. The physical storage check compares HOME state only with that source/ directory. With HOME set to the repository's personal/ sibling, the owner creates personal/.godot-prompter/state/<key>.json inside the game repository and exits 0. An external HOME whose state directory links into another repository sibling also creates the preference file and exits 0. Both cases violate the repository-storage requirement even though storage is outside source/.

**Evidence:** The repeatable spec3-probe.ts initializes an isolated Git game repository with source/project.godot. It exercises a direct repository HOME and an external HOME with a state-directory symlink. Both merges return 0 and persist a current mentor record in the repository. The acceptance probe returns 1 because both operations should reject without creating state. Full argv, cwd, HOME, output and persisted bytes are in commands.json.

**Required change:** Check the physical storage destination against the containing game repository, not only the selected engine project directory. Reject direct and symlinked repository destinations before creating preference state. Keep valid external HOME storage and lexical project identity working. Cover nested engine-project layouts through the actual owner command.

**Validation command:** Run from /tmp. The probe currently exits 1. After the fix, it must exit 0, both merges must reject, and neither destination may contain a preference file.

```sh
/home/zenobius/.local/share/mise/installs/bun/latest/bin/bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/review-0011/spec3-probe.ts
```

## Prior finding resolution

| Finding | Independent post-fix result | Assessment |
| --- | --- | --- |
| SPEC-1: unstable normalization and creation before validation | Exact prior probe exits 0; merge and read both exit 0 | Resolved. Normalization reprocesses exposed drive prefixes. New records validate before destination creation. |
| SPEC-2: explicit legacy tag accepted | Exact prior probe exits 0; read and merge both exit 1; unchanged is true | Resolved. Explicit legacy tags fail owner validation; supported untagged states still read and merge. |

The two exact commands were selected from review-review-0005.md with mq and executed unchanged from /tmp. Their complete command text and output are in commands.json. Prior reported failures remain established history; this review checks their post-fix behavior.

## Integration checks

| Check | Observed result |
| --- | --- |
| mise exec -- bun test preferences.test.ts | 9 pass, 0 fail, 73 assertions |
| bash -n session_start.sh | Exit 0 |
| Public skill-contracts validate for all three manifests | All exit 0 |
| Public resolve of current and legacy contracts for all three skills | All six exit 0; each points to the mentor definition |
| Current owner read and authorized merge | Read preserves bytes; merge preserves unrelated nested metadata |
| Historical mentor and refusal states | Both read unchanged; authorized merges add current identity and preserve metadata |
| Unknown, malformed, schema-field and explicitly tagged legacy identities | Reads and merges reject; exact bytes remain unchanged |
| Stored project collision | Read and merge reject; exact bytes remain unchanged |
| Shell consumer: current and each historical fixture | Correct mentor-card and refusal behavior; reads preserve bytes |
| Shell consumer: rejected states | Emits the session card without mentor state; reports rejection; preserves bytes |
| Exact prior SPEC-1 and SPEC-2 probes | Both exit 0 |
| New SPEC-3 acceptance probe | Exit 1; both forbidden writes succeed and persist repository files |

### integration_checks

The authoritative receipt records 23 actual argv/cwd/exit/source-bound integration checks. Full logs for all 43 commands reside in checksum-bound commands.json, not receipt bodies. They include the required regression command, shell syntax, every public manifest validation/resolution, owner current and historical reads/merges, rejection checks, shell consumption, exact prior probes, and the SPEC-3 reproducer.

## Validation limits

Native Windows execution was unavailable. Drive and Git Bash path spellings ran on Linux through the owner regression suite. Isolated HOME owner operations used installed Bun directly from /tmp. The shell smoke used MISE_BUN_VERSION=1.4.4 and the installed MISE_DATA_DIR. The TypeScript mentor-restoration behavior remains outside this ticket. No build, lint, formatter, native Windows, or merge-candidate check is claimed.

## Provenance and concurrency

The publication and source checkouts share the same physical Git common directory, /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. Read implementation-0002, review-0005 and its immutable artifact, fix-0008, fix-complete-0009, the fix snapshot, and review-start-0010 from publication storage. Read-only inspection found valid history and a clean frozen source. Its generic unknown-owner warning does not replace the assigned parent handoff. The parent review-start-0010 records same-parent ownership, prior process shutdown, and no concrete review blocker.

The full frozen diff covers 16 files. The two new axis sessions ran concurrently and independently: Standards 60fbf2f1-3d8c-45d7-861e-445a22be9e5a and Spec dd954f40-527e-4c2e-9b2e-0bd5bebdd595. Their bounded reports were verified and acknowledged. The review-axis/v1 label is a local transport handoff for prose, not a supported code-review persistent contract. Neither child changed source or ran checks. Standards and Spec remain separate above.

Both child terminals were closed with hc kill/rm and are absent from the app listing. Spec process shutdown is confirmed. Standards cleanup remains pending: owned PID 3778599, boot ID 5991de78-8389-4819-a4c0-3afc5e717e55, startTicks 16352691. /proc reports state T (stopped), not exited. The resource observer still reports shutdown pending. The parent explicitly declined out-of-band signal approval and instructed preservation. No signal was sent outside normal terminal closure. This cleanup limit does not invalidate the source review or block publication. No services were started. The assigned review terminal stays open for parent validation and closure.

Generated metadata overlaps other streams; ticket 18 overlaps manifest ownership. This review writes no source, shared owner runtime, tracker or projections. Before merge, the parent must assess generated versions and any retained external declarations against the moving integration base. Base movement alone does not invalidate this frozen source review.

## Evidence

Evidence store: repository. Independently resolved run: workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/review-0011.

- **commands.json:** Full argv, cwd, exit codes, selected environment, source identities, stdout and stderr.
- **persisted-content.json:** Original and persisted fixture content, including repository-storage violations.
- **source-identities.json:** Source and publication identity observations.
- **source.diff:** Complete frozen three-dot diff.
- **inspection.json:** Read-only workflow inspection.
- **axis-launches.json:** Fresh child run and delivery identities.
- **axis-reports.json:** Separate bounded child reports.
- **resources.json:** Ownership and terminal observations.
- **shutdown-final.json:** Final cleanup_pending observation and parent instruction.
- **spec3-probe.ts:** Repeatable real owner-command regression probe.

Full finding descriptions exist only in this immutable review artifact. The phase result carries compact metadata and checksum-bound outputs.

Standards: 0 findings. Spec: 1 blocking finding, medium severity. Verdict: FAILURE.
