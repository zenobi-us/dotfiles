# Review review-0011

## Verdict

FAILURE

## Scope

Timestamp: 2026-12-02T01:08:20.755335+00:00.

Ticket: `tracker/tickets/skill-contract-manifests-24-learning-records.md`; backend `local-markdown`; status remains claimed. Initiative: `tracker/initiatives/skill-contract-manifests/index.md`.

Source branch: `feature/skill-contract-manifests-24-learning-records`; base branch: `master`. Frozen commit: `18abf6d247f6919195120af440d0bc5c8c5a9606`. Frozen tree: `d6e4274996be5aa1b1c26e1e318b7e259a5140e7`. Exact review_base_commit: `ce27d24c681f9e1fab94409ea30eb0fbaa52de85`.

Full source comparison: `git diff ce27d24c681f9e1fab94409ea30eb0fbaa52de85...18abf6d247f6919195120af440d0bc5c8c5a9606`. All 15 changed source files are in scope. Fix delta: `git diff 4f5f8715a45208905dd069bb92f5576acecd6b89..18abf6d247f6919195120af440d0bc5c8c5a9606`. Ownership fix resolves to `dd46a8c80932d63a25b8f4e1d778c50a8515d1e6`. Base-only workflow metadata is not source deletion.

Changed scope:
- **Path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach`.
- **Path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`.
- **Path:** `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`.

Publication checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`. Source checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Both use the publication checkout Git common directory. All review publication stays outside frozen source.

## Standards

Reviewed all 15 changed files at 18abf6d247f6919195120af440d0bc5c8c5a9606 against ce27d24c681f9e1fab94409ea30eb0fbaa52de85, including the complete follow-up diff from 4f5f8715a45208905dd069bb92f5576acecd6b89. Read the canonical ticket, initiative, domain guidance, context documents, teach guidance, and shared contract rules. The indexed Pi Ink ADR does not govern this change. The workspace selector now rejects nested owner lookalikes before shared persistence. Learning detection no longer reserves title words alone. One documented-standard breach remains: the shared mq wrapper enables HTTP imports without disabling caller-directory lockfile writes. This makes owner validation hooks impure and can change unrelated caller state during resume or a rejected conversion. This finding follows the mq CLI's documented default lockfile behavior; I did not run a runtime reproduction. No source changes, tests, builds, or formatters ran. Parent-owned CLI verification remains required. No additional concrete ownership, identity, definition, or smell finding met the reporting threshold.

### STD-02 — medium

NO ADR: The indexed Pi Ink cleanup ADR does not govern teach records. This finding uses the ticket and owning contract rules.

File: `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts:130`.

The mq wrapper uses --allow-http-import for every read and owner hook but omits --no-lockfile. The mq CLI documents ./mq.lock as its default integrity-record target. In a fresh caller directory, parsing can therefore create unrelated persistent state before any authorized artifact write, including during resume and refused conversion. This violates skill-contracts/references/upgrades.md, Owner adapter: hooks must not change other state. WORKSPACE-CONTRACTS.md also promises resume does not touch other files. Runtime reproduction was not performed under the read-only review assignment. Parent execution confirmed mq.lock appears in a previously empty caller directory during the refused resume; valid resume also leaves that unrelated file present.

Required change: Disable caller-directory mq.lock creation in the shared mq wrapper, for example with --no-lockfile, or supply an explicitly managed immutable lock policy outside consumer state. Keep owner validation and read-only resume free of caller-file writes.

Validation command: `From an empty temporary caller directory, run "$TEACH_SKILL_ROOT/scripts/workspace.ts" resume --workspace "$VALID_TEACH_FIXTURE"; verify no mq.lock appears. Repeat an unsupported conversion and verify both caller contents and source bytes remain unchanged.`

Blocking reason: This breaks an explicit read-only or workspace-ownership promise in an actual owning command.

## Spec

Reviewed the full 15-file diff at 18abf6d247f6919195120af440d0bc5c8c5a9606 against ce27d24c681f9e1fab94409ea30eb0fbaa52de85, plus the follow-up diff from 4f5f8715a45208905dd069bb92f5576acecd6b89. Read the complete originating ticket, initiative, owner assessment, domain context, definitions, commands, guidance and regression coverage.

SPEC-02: Workspace ownership remains incomplete in record discovery. Nested learning-record lookalikes enter resume and numbering although the documented owner accepts only direct learning-records/NNNN-slug.md paths. Parent CLI evidence corrects the predicted mechanism: discovery rejects the nested subtree before printing records or allocating a sequence. Both resume and create fail with the filename error. The unrelated nested bytes remain unchanged.

Prior SPEC-01 disposition: The reported reserved-title rejection is fixed for explanatory learning records without a complete specialized shape. The detector no longer rejects Mission:, Resources or Glossary words alone, and the regression covers historical and current records.

No competing definitions or retired Cyberpunk/Cyberwise skills were introduced. Production and acceptance are declared separately. Shared safe upgrades precede existing-record mutation. No source files changed. No tests, builds or owning CLI scenarios ran, as instructed; the parent must exercise SPEC-02 before the final verdict.

### SPEC-02 — medium

NO ADR: The indexed Pi Ink cleanup ADR does not govern teach records. This finding uses the ticket and owning contract rules.

File: `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts:117`.

The ticket requires actual workspace operations to preserve learning history and unrelated fields. Discovery recursively selects every path beginning learning-records/. Nested unrelated content then causes listRecords to reject the workspace. In an isolated workspace with a valid root mission and direct owned history, adding learning-records/other-project/0001-note.md makes resume and create learning-record both exit 1: "Learning record filenames must use sequential numbers and dash-case slugs." The same workspace resumes successfully without the nested subtree. The child predicted later output/NaN behavior; actual execution rejects earlier, but confirms the ownership defect.

Required change: Apply the same direct-child ownership predicate used by contained() during discovery, before resume validation and sequence-number allocation. Ignore nested lookalikes as unrelated content. Keep direct malformed record rejection intact.

Validation command: `With a valid root MISSION.md, a direct learning-records/0001-owned.md, and an unrelated valid learning-records/other-project/0001-note.md, run: "$TEACH_SKILL_ROOT/scripts/workspace.ts" resume --workspace "$FIXTURE"; then "$TEACH_SKILL_ROOT/scripts/workspace.ts" create learning-record --workspace "$FIXTURE" --from "$VALID_LEARNING_INPUT" --slug next. Resume must exclude the nested content; create must persist learning-records/0002-next.md and preserve nested bytes.`

Blocking reason: This breaks an explicit read-only or workspace-ownership promise in an actual owning command.

## Prior findings

- **STD-01 resolved:** Selected nested paths now refuse before shared writes. The actual nested mission upgrade exited 1 and preserved bytes. SPEC-02 concerns separate discovery, not conversion authorization.
- **SPEC-01 resolved:** Historical `Managing Resources` resumed unchanged. Authorized append upgraded it to v2 and preserved learner choices, unknown metadata, explanation and prior history. Complete specialized overlap still refused unchanged.

## Validation

- **Exit 0:** `["mise", "exec", "--", "bun", "test", "mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/workspace-tests.log`.
- **Exit 0:** `["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts", "validate", "--skill", "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/manifest-validation.log`.
- **Exit 0:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "create", "mission", "--workspace", "/tmp/review-0011-4le62k5u/course", "--from", "/tmp/review-0011-4le62k5u/mission.md"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/owning-create-mission.log`.
- **Exit 0:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "create", "learning-record", "--workspace", "/tmp/review-0011-4le62k5u/course", "--from", "/tmp/review-0011-4le62k5u/learning.md", "--slug", "resources"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/owning-create-learning.log`.
- **Exit 0:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "resume", "--workspace", "/tmp/review-0011-4le62k5u/course"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/owning-resume.log`.
- **Exit 0:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "append", "--workspace", "/tmp/review-0011-4le62k5u/course", "--record", "learning-records/0002-history.md", "--request", "/tmp/review-0011-4le62k5u/append.json"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/owning-append-historical.log`.
- **Exit 1:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "upgrade", "--workspace", "/tmp/review-0011-4le62k5u/course", "--artifacts", "/tmp/review-0011-4le62k5u/selection.json"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/owning-nested-refusal.log`.
- **Exit 1:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "upgrade", "--workspace", "/tmp/review-0011-4le62k5u/course", "--artifacts", "/tmp/review-0011-4le62k5u/selection.json"]`. Cwd `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records`. Full log `artifacts/evidence/review-0011/owning-ambiguity-refusal.log`.
- **Exit 1:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "resume", "--workspace", "/tmp/review-0011-boundary-lpt6wq62/course"]`. Cwd `/tmp/review-0011-boundary-lpt6wq62/caller`. Full log `artifacts/evidence/review-0011/finding-std-resume.log`.
- **Exit 0:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "resume", "--workspace", "/tmp/review-0011-boundary-lpt6wq62/course"]`. Cwd `/tmp/review-0011-boundary-lpt6wq62/caller`. Full log `artifacts/evidence/review-0011/finding-std-clean-resume.log`.
- **Exit 1:** `["/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts", "create", "learning-record", "--workspace", "/tmp/review-0011-boundary-lpt6wq62/course", "--from", "/tmp/review-0011-boundary-lpt6wq62/input.md", "--slug", "next"]`. Cwd `/tmp/review-0011-boundary-lpt6wq62/caller`. Full log `artifacts/evidence/review-0011/finding-spec-create.log`.

All validation binds the frozen commit and tree above. Four owning tests passed with 39 assertions. Public manifest validation resolved declarations. Actual CLI creation, historical/current resume, append and both refusal scenarios ran. Boundary probes exposed STD-02 and SPEC-02; their nonzero exits are not passing acceptance. Temporary fixture workspaces were removed. Source remained clean and unchanged. No full historical matrix reran.

## Affected contracts

- **Contract:** `teach-mission/v1`.
- **Contract:** `teach-mission/v2`.
- **Contract:** `teach-resources/v1`.
- **Contract:** `teach-resources/v2`.
- **Contract:** `teach-glossary/v1`.
- **Contract:** `teach-glossary/v2`.
- **Contract:** `teach-learning-record/v1`.
- **Contract:** `teach-learning-record/v2`.
- **Contract:** `skill-contract-manifest/v1`.
- **Contract:** `shared safeUpgrade/bulkUpgrade owner adapter`.
- **Contract:** `matt-pocock plugin/marketplace version coherence`.

Required integration checks:
- **Command:** `["mise", "exec", "--", "bun", "test", "mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts"]`.
- **Command:** `["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts", "validate", "--skill", "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach"]`.

## Concurrency and shutdown

The existing review-start-0010 authorized this fresh review. Inspection found valid history and exact clean source; its generic unknown-owner warning refers to the already dispatched parent session. No takeover, claim change or integration occurred. Campaign work owns ttrpg-gm. Marketplace overlap concerns different bundle entries; later integration must preserve unrelated entries and verify matt-pocock plugin/marketplace coherence at 0.1.28. Incomplete coordination inventory concerns unrelated stale linked tickets and malformed historical Pi goals, which remain untouched.

Fresh Standards and Spec children ran concurrently in the source workspace. Their delivered review-axis/v1 results were read and hash-acknowledged separately. Both owned tabs were closed and removed. Resource observations confirm shutdown for both runs. Desktop creation used non-focusing router launches; no selection command ran. This reviewer remains for parent closure.

## Axis totals

Standards: one blocking medium finding. Spec: one blocking medium finding. No cross-axis ranking. Parent must record completion, then dispatch a fresh fix for STD-02 and SPEC-02.
