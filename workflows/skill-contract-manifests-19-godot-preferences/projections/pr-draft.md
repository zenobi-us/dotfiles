---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-19-godot-preferences
receipt_id: implementation-0002
source_commit: e286b535992582b448654b4c5975f6660f81f463
source_tree: 60d9df3edea29e36a6e73d4352ac2262c564e509
---
# Godot preference contracts

Ticket: tracker/tickets/skill-contract-manifests-19-godot-preferences.md

## Implementation

The godot-mentor owner now provides one command for personal preference reads and authorized merges. Current records use godot-project-preferences/v1. Both supported unversioned shapes use the explicit legacy detector and a declared lossless upgrade before mutation. Read-only operations do not convert records. Project identity checks reject collisions and unknown identities without changing source bytes. Nested metadata survives authorized changes.

Brainstorming uses the owner to remember instructions-section refusal. The shell project reader uses the same owner validator. The TypeScript session hook remains unchanged. Mentor restoration decisions stay outside this ticket.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-brainstorming/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-brainstorming/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/references/preferences-legacy.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/references/preferences.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/references/upgrade-preferences.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/state.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh

The existing commit hook also updated the developer bundle version to 0.2.87 in the two plugin metadata files. No shared contract owner changed.

## Verification

The owner suite passed: 7 tests, 41 assertions. All 9 public manifest validate/resolve operations passed from /tmp. The committed-source shell smoke preserved mentor behavior and suppressed an already declined offer. The baseline restored a record for a different project; the changed shell reader rejected that fixture and preserved its bytes. Current, full legacy, and refusal-only legacy owner reads and authorized writes passed. Unknown versions, malformed identifiers, projectless state, invalid values, unsafe numbers, collisions, and symlink mutation were rejected.

Bash syntax and scoped strict TypeScript checks passed. The standard developer-bundle typecheck could not start because its Bun type package was absent. An isolated environment used TypeScript 7.0.2, @types/bun 1.4.5, and Ajv 8.20.0 to check the changed scripts and their imported contract code. Exact argv, cwd, exit status, stdout/stderr, persisted content, and checksum-bound artifacts are retained under artifacts/evidence/implementation-0002/.

## Internal review

Standards: checked the source diff and authored files against the repository rules. The change reuses the shared manifest resolver and safe-upgrade writer. Spec: checked every ticket criterion against commands, contracts, guidance, and persisted-content evidence. No unresolved implementation finding was identified. This is an implementation self-check, not the independent workflow review or a review verdict.

## Limits and open questions

Native Windows execution was not available. Drive/Git Bash spelling equivalence was exercised through the real owner command on Linux. Noncanonical or projectless historical records require a user decision; the owner does not guess their identity. No service was started. The assigned agent process remains live for parent-owned terminal closure. No merge, push, finish, or ticket completion occurred. No implementation question remains open.

## Review history

Review `review-0005`: FAILURE for `e286b535992582b448654b4c5975f6660f81f463` against base `492ad060f650a47d48d0f1b3962df5f6ab0655aa`.
Standards: no findings. Spec: unresolved `SPEC-1` (high) and `SPEC-2` (medium). No findings resolved. Source remains unmerged and unpushed.
Parent validation: 7 tests and 41 assertions pass; owner merge/read smoke passes. Review terminal closed; shutdown confirmed.
[Review artifact](../artifacts/reviews/review-review-0005.md), [review receipt](../events/review-0005.yaml), [completion receipt](../events/review-complete-0006.yaml), [parent evidence](../artifacts/evidence/review-0005/parent-validation.json).
