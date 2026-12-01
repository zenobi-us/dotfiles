# Campaign persistence formal review — attempt 4

Review the full owner feature for the parent workflow coordinator.
Date: 2026-12-01T05:42:08.897Z. Reader: parent reviewer and campaign-persistence maintainer.

## Overview

Verdict: FAILURE for a8c8b7e38483706ed8cc92a875f87a090cf512c0, tree a0de2f71dd385d52c070387f2c98066865aaa4c0. Standards: 0 findings. Spec: 1 blocking finding, P-008 (medium).

The scoped suite passes (9 tests, 638 assertions). Independent command scenarios pass for the named prior fixes. New real-command proof confirms valid deeper-heading and inline narrative rejection. Passing tests do not remove that blocker.

Navigation: [Scope](#scope), [Standards](#standards), [Spec](#spec), [Prior finding dispositions](#prior-finding-dispositions), [Acceptance criteria](#acceptance-criteria), [Validation](#validation), [Ownership and limits](#ownership-and-limits), [Validation appendix](#validation-appendix).

## Scope

Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md (local-markdown). Initiative: tracker/initiatives/skill-contract-manifests/index.md.
Source branch: feature/skill-contract-manifests-21-campaign-persistence. Base branch: master. Exact review_base_commit: 0aa723a07b21c15566da9bd25d7ef57af5fea615.
Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence. Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.

Both scoped comparisons were inspected: `git diff 0aa723a07b21c15566da9bd25d7ef57af5fea615...a8c8b7e38483706ed8cc92a875f87a090cf512c0 -- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm` and `git diff 0aa723a07b21c15566da9bd25d7ef57af5fea615 a8c8b7e38483706ed8cc92a875f87a090cf512c0 -- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm`. Their scoped diff bytes are identical (78264 characters). Merge-base is 13151e9e41a6e939c96da356415271428b1179bd. Direct full-repository differences include unrelated base advancement and are not owner feature scope. No merged-base acceptance is claimed.

Commits:

```text
a8c8b7e3 fix: skill-contract-manifests-21-campaign-persistence boundaries
01dccb90 docs: skill-contract-manifests-21-campaign-persistence resumes
34f62e66 fix: skill-contract-manifests-21-campaign-persistence sections
a0d1887d docs: skill-contract-manifests-21-campaign-persistence recovery
eb4bd735 fix: skill-contract-manifests-21-campaign-persistence safety fields
964fd6f2 fix: skill-contract-manifests-21-campaign-persistence runtime
4456c369 docs: skill-contract-manifests-21-campaign-persistence identity
56e5d423 fix: skill-contract-manifests-21-campaign-persistence identity
6ec5219d fix: skill-contract-manifests-21-campaign-persistence title
0e94094f docs: skill-contract-manifests-21-campaign-persistence usage
0b00bb24 feat: skill-contract-manifests-21-campaign-persistence saves
```

All changed owner paths:

- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts.json`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts`
- **Owner file:** `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md`

Affected contracts:

- **Contract boundary:** ttrpg-campaign/v1
- **Contract boundary:** ttrpg-campaign/v2
- **Contract boundary:** skill-contract-manifest/v1
- **Contract boundary:** shared skill-contracts UpgradeOwner safeUpgrade API
- **Contract boundary:** campaign HTML comment and START/END delimiter privacy boundary
- **Contract boundary:** SKILL_CONTRACTS_ROOT installed shared-runtime lookup
- **Contract boundary:** ttrpg-gm .skill archive create/read/update commands

Authoritative owner-request-4 evidence names session-management.md Campaign File Format, SKILL.md Campaign File and package.ts. It assigns ttrpg-gm as sole owner. The ticket, initiative, domain context, instructions, phase-start, implementation-0002, fix-0020, fix-complete-0021 and immutable snapshot were consumed. Only the unrelated Pi Ink ADR exists in the index; NO ADR applies. Fix evidence is not a formal verdict. No old formal review body or verdict was reused.

## Standards

No blocking documented-standard breach found. Verdict: PASS for this read-only Standards axis.

Reviewed all 13 changed owner files under `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm`, not only the latest patch. Source: `a8c8b7e38483706ed8cc92a875f87a090cf512c0`; supplied tree: `a0de2f71dd385d52c070387f2c98066865aaa4c0`. Base: `0aa723a07b21c15566da9bd25d7ef57af5fea615`. Both requested diff forms were inspected.

### Findings

The manifest declares produced and accepted contracts separately. Local definition references follow the installed-owner rule in `skill-contracts/references/manifest.md`. The adapter retains owner validation and the declared conversion; authorized existing-file writes use shared `safeUpgrade`. This follows `skill-contracts/references/upgrades.md` rather than adding a competing shared writer.

New runtime files contain purpose comments. Non-obvious offset and comment-preservation rules have local explanations, consistent with the code-comments skill. Runtime-only loading uses the installed shared owner; TypeScript-only imports use `import type`.

The source addresses the named review targets: validated title selection, narrative identity boundaries, exact adult fields, unique safety fields, comment-aware sections, bounded hook updates, private recovery, and public-only resume guidance. No additional baseline smell warrants a report. Optional smells and pre-existing package conventions were not promoted to blockers. NO ADR applies.

### Limits

Static source review only. No source, tests, configuration, tracker, or workflow files were edited. No builds, lints, tests, formatters, or campaign commands ran. LSP was unavailable and was not initialized. Runtime correctness, extracted-package execution, privacy projections, and rejected-write byte equality remain unproved here; the parent must exercise them. This axis does not replace the independent Spec review.


## Spec

P-008 — medium; NO ADR. Static finding, runtime unproved.

File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:121–122.

The ticket requires “compatible declarations and historical readers” and preservation of “authored narrative”. Both owner definitions require unique visible **level-two** sections and keep unknown narrative opaque.

sectionRange searches unanchored substrings. Consequently, a valid subordinate heading such as “### Current Situation” in GM Notes matches “## Current Situation” at its second character. The duplicate check then rejects the whole save. This blocks creation, reload and authorized updates for otherwise supported v1/v2 records. It does not prove a privacy leak.

Required fix: locate and count complete level-two heading lines in comment-masked content. Ignore deeper headings and inline occurrences. Keep existing comment masking and byte offsets. Cover both supported inputs and owning commands.

Reproduction command from the source root, for the parent to run:

~~~~sh
export S=mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm
mise exec -- mq --allow-http-import -I raw -F raw 'import "github.com/harehare/okf.mq" | .' "$S/examples/campaign-v2.md" | mise exec -- bun -e 'const {default:o}=await import("./"+process.env.S+"/scripts/campaign-owner.ts");const s=await Bun.stdin.text();console.log(o.validate("ttrpg-campaign/v2",s),o.validate("ttrpg-campaign/v2",s+"\n## GM Notes\n### Current Situation\nPrivate note\n"));'
~~~~

Expected: true true. Static prediction: true false. Confirm through campaign.ts create/read with an isolated fixture before accepting this blocker.

## Limits

Reviewed all 13 changed owner files against exact base 0aa723a07b21c15566da9bd25d7ef57af5fea615, using both requested comparisons. Source: a8c8b7e38483706ed8cc92a875f87a090cf512c0; tree: a0de2f71dd385d52c070387f2c98066865aaa4c0. Read both exact spec sources and applicable guidance.

Manifest declarations, historical readers, owning commands, shared upgrade persistence, privacy projection, examples and guidance are present. No other spec omission or unrequested scope found. Prior risk areas received independent source review.

No source, tests, configuration, tracker or workflow edits. No builds, tests, lints, formatters or LSP initialization. Runtime acceptance, manifest resolution and leak checks remain with the parent. Verdict: FAILURE pending reproduction of P-008.

The Spec axis originally marked P-008 unproved. The independent parent review command proof below confirms it. The final finding is:

### P-008 — medium — NO ADR

The section locator counts substrings, not complete level-two heading lines. In an unknown GM Notes section, either `### Current Situation` or `See ## Current Situation` triggers the duplicate-section check. The save still has exactly one visible level-two Current Situation section.

Location: [campaign-owner.ts:118–124](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts#L118-L124), specifically lines 121–122. Both owner definitions promise unique visible level-two sections and opaque unknown narrative. The ticket requires compatible historical readers and preservation of authored narrative.

This blocks completion because valid v1 and v2 saves become unreadable and cannot accept authorized updates. Baseline reads succeeded. For each input version, both deeper-heading and inline-prose fixtures rejected default read, private GM read, update, upgrade and create: 20 rejected owning commands. Existing bytes remained identical. This is an availability and compatibility defect, not an observed disclosure.

Required fix: find and count complete level-two heading lines in comment-masked content. Ignore deeper headings and inline occurrences. Preserve original offsets and comment masking. Keep genuine duplicate, reversed and missing section rejection. Add consumer-visible regression coverage for both supported inputs.

Reproduce by restoring the P-008 script from the validation appendix to /tmp/campaign-review4-p008.ts, then run:

`mise exec -- bun /tmp/campaign-review4-p008.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence`

The proof exits 0 only when the defect is reproduced. Its actual owning command logs are retained below. A fixed implementation must accept these narrative fixtures instead.


## Prior finding dispositions

| Finding | Exact-source disposition and evidence |
|---|---|
| S-001 / P-001 | Resolved: validated title selected; unknown private title omitted. Scoped suite and independent v1/v2 public/GM reads. |
| P-002 | Resolved: actual package.ts archive extracted outside repository; installed SKILL_CONTRACTS_ROOT create/read/update/upgrade succeed. Missing and invalid runtime preserve bytes. |
| P-003 | Resolved: prose schema words survive; actual identity injection rejects unchanged. |
| S-002 | Resolved: opaque adult notes survive; scoped regression suite and independent NOTES/header/suffix fixture. |
| R-001 | Resolved: only actual visible Adult Mode and SETTINGS adult_mode change together; exact saved-byte comparison. |
| P-005 | Resolved: Lines/Veils updates and duplicate rejection preserve bytes. |
| P-004 | Resolved: recovery guidance keeps corrupt source and private draft local; corrupt reads emit no state. Guidance walkthrough, not live GM proof. |
| S-003 | Resolved for its comment-boundary defect: private comment headings do not select or truncate visible sections. Independent reads/upgrades pass. P-008 is a different remaining substring-boundary defect. |
| P-006 | Resolved: resume guidance uses only default projection. Independent public-only walkthrough excludes all private sentinels; no live GM behavior claim. |
| P-007 | Resolved: exact bounded hooks update retains opaque comments and following unknown sections; stale/injection/comment-loss/join requests reject unchanged. |


## Acceptance criteria

| Ticket criterion | Result |
|---|---|
| Identify structure, privacy delimiters, readers and owner | Met by owner definitions and commands; P-008 violates declared section matching. |
| Update creation, reading and authorized mutation with historical readers | Implemented and exercised; not fully met because P-008 rejects supported narrative. |
| Preserve narrative, hidden state, safety and unrelated bytes; reject lossy changes | Authorized tested updates preserve exact bytes; P-008 still rejects valid opaque narrative. |
| Real save/reload and rejected-write proof | Exercised through actual source and extracted installed commands. |
| Independent produces/accepts and public resolution | Met: v2 produced; v1/v2 accepted; manifest plus both definitions resolve. |
| Guidance/examples match behavior and exemptions | Updated privacy, recovery, resume and hooks guidance; examples validated. Prose/archive assets have no campaign label. |


## Validation

The suite and manifest/resolution checks ran once after both source-only axes completed. The subsequent independent smoke performed 142 logged commands. P-008 proof performed 24 logged commands. Temporary fixtures and scripts are outside source/workflow. Scripts are retained in this artifact and removed locally after publication.

- **Observed scenario:** v1: resume walkthrough uses only default projection; not live GM execution
- **Observed scenario:** v1: create/read/default/GM/upgrade, exact authorized hooks/adult/location/safety updates, stale/unsafe/unknown/mixed/malformed and visible section rejection preserve bytes
- **Observed scenario:** v2: resume walkthrough uses only default projection; not live GM execution
- **Observed scenario:** v2: create/read/default/GM/upgrade, exact authorized hooks/adult/location/safety updates, stale/unsafe/unknown/mixed/malformed and visible section rejection preserve bytes
- **Observed scenario:** Real package.ts archive extraction and installed shared-runtime create/read/update/upgrade pass; absent/invalid runtime rejects without changes
- **Observed scenario:** Corruption recovery walkthrough: rejected reads print no state; retain private draft and offer public recap only. Guidance has no full-state chat fallback. No live GM claimed.

## Ownership and limits

Original parent session 01a22b6d-657f-7207-bca7-30e91da11bd8 retains ownership. Reviewer session 01a23017-4cba-73f7-97bb-7d654cbba88c, terminal t2zd, assigned run/operation 52b0f649-a3a6-40bb-bb7a-06f888646ae7. The parent closes this main terminal.

Fresh Standards and Spec agents ran concurrently in the source workspace. Both results were validated and acknowledged. Their terminals were removed and owning process shutdown is confirmed. Standards initially retained two owned processes after closure. The parent approved scoped TERM then CONT, contingent on exact boot/start identities. Fresh identity checks passed, signals were sent only to those identities, and the observer confirmed shutdown. No unrelated resources were signaled.

Cross-initiative observation has no direct blockers, proposed reservations or observed overlaps. Inventory remains incomplete for unrelated historical roots, tracker-copy drift and unknown legacy scopes. Godot and domain-records paths are distinct. Unknown scopes are not compatibility proof. Integration must re-evaluate the current base and affected contracts.

The parent corrected a duplicated absolute publication prefix in the temporary handoff. Shared-context resolution and this artifact use only the canonical publication workflow path. Source and publication checkouts share the same real Git common directory.

No source, tests, configuration, generated files, tracker or projections were changed. No staging, commits, merge, rebase or push. Frozen source was clean and exact immediately before artifact publication. No static typechecking or LSP initialization was attempted. Runtime validation used Bun. Recovery and resume checks are guidance walkthroughs, not live GM execution. No personal campaigns were used. No new privacy disclosure was observed. No separate evidence run was resolved or invented.

## Validation appendix

### Source-bound integration logs

```json
[
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "test",
      "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "stdout": "bun test v1.4.4 (38afee6c8)\n",
    "stderr": "\nmise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts:\n(pass) current and historical campaigns reload privately and save only authorized changes [2155.46ms]\n(pass) unsafe campaigns and hidden-only headers never leak or change bytes [3230.08ms]\n(pass) public reload selects the validated title, not an unknown private heading [374.87ms]\n(pass) narrative schema words stay opaque while declaration fields fail closed [6350.18ms]\n(pass) adult metadata updates ignore opaque notes and target both real settings [1529.29ms]\n(pass) safety fields are unique within Safety Settings and rejected writes preserve bytes [2879.10ms]\n(pass) opaque comment headings do not change visible section boundaries [2641.42ms]\n(pass) hooks updates retain opaque comments and all bytes outside the selected section [2224.60ms]\n(pass) real skill archives use the installed shared runtime outside the repository [860.61ms]\n\n 9 pass\n 0 fail\n 638 expect() calls\nRan 9 tests across 1 file. [22.29s]\n"
  },
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "--install=fallback",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "validate",
      "--skill",
      "mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "stdout": "{\n  \"manifest\": {\n    \"schemaVersion\": \"skill-contract-manifest/v1\",\n    \"produces\": [\n      \"ttrpg-campaign/v2\"\n    ],\n    \"accepts\": [\n      \"ttrpg-campaign/v1\",\n      \"ttrpg-campaign/v2\"\n    ],\n    \"contracts\": {\n      \"ttrpg-campaign/v1\": \"file:contracts/campaign-v1.json\",\n      \"ttrpg-campaign/v2\": \"file:contracts/campaign-v2.json\"\n    },\n    \"upgrades\": [\n      {\n        \"from\": \"ttrpg-campaign/v1\",\n        \"to\": \"ttrpg-campaign/v2\",\n        \"procedure\": \"file:contracts/upgrade-v1-v2.json\"\n      }\n    ]\n  },\n  \"definitions\": {\n    \"ttrpg-campaign/v1\": {\n      \"reference\": \"file:contracts/campaign-v1.json\",\n      \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json\",\n      \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v1\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"structure\\\": [\\n    \\\"One visible # <name> - Session Summary title in the header before Current Situation.\\\",\\n    \\\"One visible Character, Location, Session, Universe and Adult Mode bold metadata line in that header. Hidden-only fields are invalid; comments are removed before player projection. Adult Mode is enabled or disabled.\\\",\\n    \\\"Ordered unique visible level-two sections: Current Situation; Player Character; World State; Companions; NPC-NPC Relationships; Locations Discovered; Active Objectives; Inventory & Resources; Key Decisions & Consequences; Pending Consequences; Safety Settings; Next Session Hooks. Headings inside HTML comments do not define sections or boundaries.\\\",\\n    \\\"One INTERNAL_STATE HTML comment within Current Situation. GAUGES and SETTINGS are opaque authored text; SETTINGS contains one two-space-indented adult_mode boolean matching Adult Mode.\\\",\\n    \\\"One ordered pair of PC, FACTION, COMPANION, NPC_NPC, LOCATION, QUEST, INVENTORY, CONSEQUENCE and DELAYED START/END HTML comments inside their respective sections.\\\",\\n    \\\"Safety Settings contains Lines and Veils bold metadata. Preserve both.\\\",\\n    \\\"Comments must balance and cannot nest. Unknown comments, fields and narrative remain opaque and must be preserved.\\\"\\n  ],\\n  \\\"privacy\\\": \\\"Only title, five metadata lines and Current Situation outside comments are player-facing. All remaining sections and unknown content are GM-only. Never display a full save as a backup in player chat.\\\",\\n  \\\"updates\\\": \\\"Authorized replacement uses section, expected and text strings only. Sections are the nine marker names, INTERNAL_STATE body, SITUATION text before INTERNAL_STATE, Character, Location, Session, Universe, Lines, Veils or Next Session Hooks. Next Session Hooks selects its full body up to the next visible level-two heading or EOF; retain existing opaque comments verbatim and in order. If another section follows, a nonempty replacement must end with LF to preserve its heading boundary. New comments, delimiters, headings and identity declarations are forbidden in replacements. adult_mode uses true/false strings and changes both settings together. Compare exact selected bytes. Preserve every byte outside the selected content, including unknown fields. Replacing selected content requires authorization for all changes within it. Historical artifacts are read-only. Reject malformed or ambiguous content before writing.\\\",\\n  \\\"exemptions\\\": \\\"Ordinary prose references and packaged tar assets have no campaign identity.\\\",\\n  \\\"identity\\\": \\\"Unversioned historical template only. A machine declaration is a schema or schemaVersion key with a colon at the start of a line (optional spaces/tabs), or either key immediately after an HTML comment opener (optional spaces/tabs). Comment declarations with missing colons are malformed. Neither key may occur at these boundaries. Other prose is opaque. No explicit v1 field is supported.\\\",\\n  \\\"reader\\\": \\\"Read-only detection requires the complete valid historical template. Reads never stamp it.\\\"\\n}\\n\"\n    },\n    \"ttrpg-campaign/v2\": {\n      \"reference\": \"file:contracts/campaign-v2.json\",\n      \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json\",\n      \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v2\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"structure\\\": [\\n    \\\"One visible # <name> - Session Summary title in the header before Current Situation.\\\",\\n    \\\"One visible Character, Location, Session, Universe and Adult Mode bold metadata line in that header. Hidden-only fields are invalid; comments are removed before player projection. Adult Mode is enabled or disabled.\\\",\\n    \\\"Ordered unique visible level-two sections: Current Situation; Player Character; World State; Companions; NPC-NPC Relationships; Locations Discovered; Active Objectives; Inventory & Resources; Key Decisions & Consequences; Pending Consequences; Safety Settings; Next Session Hooks. Headings inside HTML comments do not define sections or boundaries.\\\",\\n    \\\"One INTERNAL_STATE HTML comment within Current Situation. GAUGES and SETTINGS are opaque authored text; SETTINGS contains one two-space-indented adult_mode boolean matching Adult Mode.\\\",\\n    \\\"One ordered pair of PC, FACTION, COMPANION, NPC_NPC, LOCATION, QUEST, INVENTORY, CONSEQUENCE and DELAYED START/END HTML comments inside their respective sections.\\\",\\n    \\\"Safety Settings contains Lines and Veils bold metadata. Preserve both.\\\",\\n    \\\"Comments must balance and cannot nest. Unknown comments, fields and narrative remain opaque and must be preserved.\\\"\\n  ],\\n  \\\"privacy\\\": \\\"Only title, five metadata lines and Current Situation outside comments are player-facing. All remaining sections and unknown content are GM-only. Never display a full save as a backup in player chat.\\\",\\n  \\\"updates\\\": \\\"Authorized replacement uses section, expected and text strings only. Sections are the nine marker names, INTERNAL_STATE body, SITUATION text before INTERNAL_STATE, Character, Location, Session, Universe, Lines, Veils or Next Session Hooks. Next Session Hooks selects its full body up to the next visible level-two heading or EOF; retain existing opaque comments verbatim and in order. If another section follows, a nonempty replacement must end with LF to preserve its heading boundary. New comments, delimiters, headings and identity declarations are forbidden in replacements. adult_mode uses true/false strings and changes both settings together. Compare exact selected bytes. Preserve every byte outside the selected content, including unknown fields. Replacing selected content requires authorization for all changes within it. Historical artifacts are read-only. Reject malformed or ambiguous content before writing.\\\",\\n  \\\"exemptions\\\": \\\"Ordinary prose references and packaged tar assets have no campaign identity.\\\",\\n  \\\"identity\\\": \\\"Exactly one <!-- schemaVersion: ttrpg-campaign/v2 --> followed by LF at byte zero. A machine declaration is a schema or schemaVersion key with a colon at the start of a line (optional spaces/tabs), or either key immediately after an HTML comment opener (optional spaces/tabs). Comment declarations with missing colons are malformed. No schema field or other schemaVersion declaration is permitted. Other prose is opaque.\\\",\\n  \\\"reader\\\": \\\"Current output for create, update and upgrade.\\\"\\n}\\n\"\n    }\n  },\n  \"procedures\": [\n    {\n      \"reference\": \"file:contracts/upgrade-v1-v2.json\",\n      \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json\",\n      \"content\": \"{\\n  \\\"from\\\": \\\"ttrpg-campaign/v1\\\",\\n  \\\"to\\\": \\\"ttrpg-campaign/v2\\\",\\n  \\\"procedure\\\": \\\"Validate full unversioned template. Prepend exactly <!-- schemaVersion: ttrpg-campaign/v2 --> and LF. Preserve all original bytes. Validate v2 and compare preservation snapshots with only this prefix removed.\\\",\\n  \\\"authorization\\\": \\\"Only before an authorized update or explicit upgrade. Reads and installation do not convert.\\\",\\n  \\\"rejections\\\": \\\"Reject unknown or mixed identity, malformed comments, duplicate or reversed delimiters, missing sections, unsafe encodings, mismatched adult settings and immutable artifact paths. Preserve source bytes.\\\",\\n  \\\"implementation\\\": \\\"scripts/campaign-owner.ts; shared skill-contracts safeUpgrade owns atomic persistence.\\\"\\n}\\n\"\n    }\n  ]\n}\n",
    "stderr": ""
  },
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "--install=fallback",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "resolve",
      "--skill",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm",
      "--contract",
      "ttrpg-campaign/v1"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "stdout": "{\n  \"reference\": \"file:contracts/campaign-v1.json\",\n  \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json\",\n  \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v1\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"structure\\\": [\\n    \\\"One visible # <name> - Session Summary title in the header before Current Situation.\\\",\\n    \\\"One visible Character, Location, Session, Universe and Adult Mode bold metadata line in that header. Hidden-only fields are invalid; comments are removed before player projection. Adult Mode is enabled or disabled.\\\",\\n    \\\"Ordered unique visible level-two sections: Current Situation; Player Character; World State; Companions; NPC-NPC Relationships; Locations Discovered; Active Objectives; Inventory & Resources; Key Decisions & Consequences; Pending Consequences; Safety Settings; Next Session Hooks. Headings inside HTML comments do not define sections or boundaries.\\\",\\n    \\\"One INTERNAL_STATE HTML comment within Current Situation. GAUGES and SETTINGS are opaque authored text; SETTINGS contains one two-space-indented adult_mode boolean matching Adult Mode.\\\",\\n    \\\"One ordered pair of PC, FACTION, COMPANION, NPC_NPC, LOCATION, QUEST, INVENTORY, CONSEQUENCE and DELAYED START/END HTML comments inside their respective sections.\\\",\\n    \\\"Safety Settings contains Lines and Veils bold metadata. Preserve both.\\\",\\n    \\\"Comments must balance and cannot nest. Unknown comments, fields and narrative remain opaque and must be preserved.\\\"\\n  ],\\n  \\\"privacy\\\": \\\"Only title, five metadata lines and Current Situation outside comments are player-facing. All remaining sections and unknown content are GM-only. Never display a full save as a backup in player chat.\\\",\\n  \\\"updates\\\": \\\"Authorized replacement uses section, expected and text strings only. Sections are the nine marker names, INTERNAL_STATE body, SITUATION text before INTERNAL_STATE, Character, Location, Session, Universe, Lines, Veils or Next Session Hooks. Next Session Hooks selects its full body up to the next visible level-two heading or EOF; retain existing opaque comments verbatim and in order. If another section follows, a nonempty replacement must end with LF to preserve its heading boundary. New comments, delimiters, headings and identity declarations are forbidden in replacements. adult_mode uses true/false strings and changes both settings together. Compare exact selected bytes. Preserve every byte outside the selected content, including unknown fields. Replacing selected content requires authorization for all changes within it. Historical artifacts are read-only. Reject malformed or ambiguous content before writing.\\\",\\n  \\\"exemptions\\\": \\\"Ordinary prose references and packaged tar assets have no campaign identity.\\\",\\n  \\\"identity\\\": \\\"Unversioned historical template only. A machine declaration is a schema or schemaVersion key with a colon at the start of a line (optional spaces/tabs), or either key immediately after an HTML comment opener (optional spaces/tabs). Comment declarations with missing colons are malformed. Neither key may occur at these boundaries. Other prose is opaque. No explicit v1 field is supported.\\\",\\n  \\\"reader\\\": \\\"Read-only detection requires the complete valid historical template. Reads never stamp it.\\\"\\n}\\n\"\n}\n",
    "stderr": ""
  },
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "--install=fallback",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts",
      "resolve",
      "--skill",
      "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm",
      "--contract",
      "ttrpg-campaign/v2"
    ],
    "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
    "exit_code": 0,
    "stdout": "{\n  \"reference\": \"file:contracts/campaign-v2.json\",\n  \"path\": \"/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json\",\n  \"content\": \"{\\n  \\\"contract\\\": \\\"ttrpg-campaign/v2\\\",\\n  \\\"owner\\\": \\\"ttrpg-gm\\\",\\n  \\\"mediaType\\\": \\\"text/markdown; charset=utf-8\\\",\\n  \\\"validator\\\": \\\"scripts/campaign-owner.ts\\\",\\n  \\\"encoding\\\": \\\"Lossless UTF-8, LF only. No NUL.\\\",\\n  \\\"structure\\\": [\\n    \\\"One visible # <name> - Session Summary title in the header before Current Situation.\\\",\\n    \\\"One visible Character, Location, Session, Universe and Adult Mode bold metadata line in that header. Hidden-only fields are invalid; comments are removed before player projection. Adult Mode is enabled or disabled.\\\",\\n    \\\"Ordered unique visible level-two sections: Current Situation; Player Character; World State; Companions; NPC-NPC Relationships; Locations Discovered; Active Objectives; Inventory & Resources; Key Decisions & Consequences; Pending Consequences; Safety Settings; Next Session Hooks. Headings inside HTML comments do not define sections or boundaries.\\\",\\n    \\\"One INTERNAL_STATE HTML comment within Current Situation. GAUGES and SETTINGS are opaque authored text; SETTINGS contains one two-space-indented adult_mode boolean matching Adult Mode.\\\",\\n    \\\"One ordered pair of PC, FACTION, COMPANION, NPC_NPC, LOCATION, QUEST, INVENTORY, CONSEQUENCE and DELAYED START/END HTML comments inside their respective sections.\\\",\\n    \\\"Safety Settings contains Lines and Veils bold metadata. Preserve both.\\\",\\n    \\\"Comments must balance and cannot nest. Unknown comments, fields and narrative remain opaque and must be preserved.\\\"\\n  ],\\n  \\\"privacy\\\": \\\"Only title, five metadata lines and Current Situation outside comments are player-facing. All remaining sections and unknown content are GM-only. Never display a full save as a backup in player chat.\\\",\\n  \\\"updates\\\": \\\"Authorized replacement uses section, expected and text strings only. Sections are the nine marker names, INTERNAL_STATE body, SITUATION text before INTERNAL_STATE, Character, Location, Session, Universe, Lines, Veils or Next Session Hooks. Next Session Hooks selects its full body up to the next visible level-two heading or EOF; retain existing opaque comments verbatim and in order. If another section follows, a nonempty replacement must end with LF to preserve its heading boundary. New comments, delimiters, headings and identity declarations are forbidden in replacements. adult_mode uses true/false strings and changes both settings together. Compare exact selected bytes. Preserve every byte outside the selected content, including unknown fields. Replacing selected content requires authorization for all changes within it. Historical artifacts are read-only. Reject malformed or ambiguous content before writing.\\\",\\n  \\\"exemptions\\\": \\\"Ordinary prose references and packaged tar assets have no campaign identity.\\\",\\n  \\\"identity\\\": \\\"Exactly one <!-- schemaVersion: ttrpg-campaign/v2 --> followed by LF at byte zero. A machine declaration is a schema or schemaVersion key with a colon at the start of a line (optional spaces/tabs), or either key immediately after an HTML comment opener (optional spaces/tabs). Comment declarations with missing colons are malformed. No schema field or other schemaVersion declaration is permitted. Other prose is opaque.\\\",\\n  \\\"reader\\\": \\\"Current output for create, update and upgrade.\\\"\\n}\\n\"\n}\n",
    "stderr": ""
  }
]
```

### Independent smoke script

Restore this script to /tmp/campaign-review4-smoke.ts and run `mise exec -- bun /tmp/campaign-review4-smoke.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence`.

```typescript
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=process.argv[2];
const owner=source+'/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm';
const root=await mkdtemp('/tmp/campaign-review4-');
const runtime='/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts';
const logs:any[]=[], checks:string[]=[];
async function command(argv:string[],env:any={}) {const p=Bun.spawn(argv,{cwd:root,env:{...process.env,...env},stdout:'pipe',stderr:'pipe'});const [stdout,stderr,exit_code]=await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);const r={argv,cwd:root,exit_code,stdout,stderr};logs.push(r);return r;}
async function fixture(path:string,text:string) {const p=Bun.spawn(['mise','exec','--','mq','--allow-http-import','-I','raw','-F','raw','--no-clobber','-o',path,'import "github.com/harehare/okf.mq" | .'],{cwd:root,stdin:'pipe',stdout:'pipe',stderr:'pipe'});p.stdin.write(text);p.stdin.end();const e=await p.exited;assert.equal(e,0,await new Response(p.stderr).text());}
let cli=owner+'/scripts/campaign.ts';
const saves=root+'/saves';await mkdir(saves);
async function run(...args:string[]) {return command(['mise','exec','--','bun','--install=fallback',cli,...args],{TTRPG_CAMPAIGNS:saves,SKILL_CONTRACTS_ROOT:runtime});}
async function request(section:string,expected:string,text:string){const p=root+'/request.json';await writeFile(p,JSON.stringify({section,expected,text}));return p;}
async function exact(name:string,text:string){assert.equal(await readFile(saves+'/'+name+'.md','utf8'),text);}
const prefix='<!-- schemaVersion: ttrpg-campaign/v2 -->\n';
try {
for(const version of ['v1','v2']) {
 const seed=await command(['mise','exec','--','mq','--allow-http-import','-I','raw','-F','raw','import "github.com/harehare/okf.mq" | .',owner+'/examples/campaign-'+version+'.md']);assert.equal(seed.exit_code,0);
 let input=seed.stdout.replace('# Ash Harbour - Session Summary','# secret-title\n# Ash Harbour - Session Summary').replace('<!-- INTERNAL_STATE\n','<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\n').replace('GAUGES:\n','NOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n').replace('[What player doesn\'t know]','secret-agenda');
 const marker='## Next Session Hooks\n';const start=input.indexOf(marker)+marker.length;
 const comment='<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->';
 const old='\n- Old hook\n'+comment+'\n\n';const next='\n- New hook\n'+comment+'\n\n';const suffix='## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n';
 input=input.slice(0,start)+old+suffix;
 const draft=root+'/'+version+'-draft.md';await fixture(draft,input);
 assert.equal((await run('create','new-'+version,draft)).exit_code,0);
 const current=(version==='v1'?prefix:'')+input;await exact('new-'+version,current);
 assert.equal((await run('create','new-'+version,draft)).exit_code,1);await exact('new-'+version,current);
 await fixture(saves+'/'+version+'.md',input);
 const pub=await run('read',version);assert.equal(pub.exit_code,0);assert(pub.stdout.startsWith('# Ash Harbour - Session Summary\n'));assert(!pub.stdout.includes('secret-'));
 assert.equal((await run('read',version,'--gm')).stdout,input);await exact(version,input);
 const resume='## CAMPAIGN SUMMARY: Ash Harbour\n'+pub.stdout;assert(!resume.includes('secret-'));checks.push(version+': resume walkthrough uses only default projection; not live GM execution');
 let req=await request('Next Session Hooks',old,next);assert.equal((await run('update',version,req)).exit_code,0);
 let expected=current.replace(old,next);await exact(version,expected);
 assert.equal((await run('read',version,'--gm')).stdout,expected);
 assert.equal((await run('update',version,req)).exit_code,1);await exact(version,expected);
 for(const text of [next.trimEnd(),next+'## Injected\n',next+'schema: bad\n',next+'<!-- New -->\n',next+'<!-- PC_START -->\n',next.replace(comment,''),next.replace('secret-hook','changed')]) {req=await request('Next Session Hooks',next,text);assert.equal((await run('update',version,req)).exit_code,1);await exact(version,expected);}
 req=await request('adult_mode','false','true');assert.equal((await run('update',version,req)).exit_code,0);
 expected=expected.replace('**Adult Mode:** disabled','**Adult Mode:** enabled').replace('SETTINGS:\n  adult_mode: false','SETTINGS:\n  adult_mode: true');await exact(version,expected);assert(expected.includes('NOTES:\n  adult_mode: true'));
 req=await request('Location','[Current place]','The temple schema: seven doors');assert.equal((await run('update',version,req)).exit_code,0);expected=expected.replace('**Location:** [Current place]','**Location:** The temple schema: seven doors');await exact(version,expected);
 for(const section of ['Lines','Veils']) {const before=section==='Lines'?'[Topics never included]':'[Topics off-screen only]';req=await request(section,before,'No gore');assert.equal((await run('update',version,req)).exit_code,0);expected=expected.replace('**'+section+':** '+before,'**'+section+':** No gore');await exact(version,expected);}
 assert.equal((await run('upgrade',version)).exit_code,0);await exact(version,expected);
 await fixture(saves+'/upgrade-'+version+'.md',input);assert.equal((await run('upgrade','upgrade-'+version)).exit_code,0);await exact('upgrade-'+version,current);
 const invalid=[input.replace('## Safety Settings\n','## Safety Settings\n**Lines:** second\n'),input+'\n## Current Situation\nDuplicate\n',input.replace('## Next Session Hooks\n','## Missing\n'),input.replace('## Safety Settings\n','## SWAP\n').replace('## Next Session Hooks\n','## Safety Settings\n').replace('## SWAP\n','## Next Session Hooks\n'),input.replace('<!-- PC_END -->','<!-- PC_START -->'),input.replace('  adult_mode: false','  adult_mode: true'),input+'\nschemaVersion: ttrpg-campaign/v99\n',prefix+input+'\nschema: ttrpg-campaign/v1\n',input.replace('<!-- PC_START -->','<!-- PC_START -->\n<!--'),input.replaceAll('\n','\r\n')];
 for(let i=0;i<invalid.length;i++){const name=version+'-bad-'+i;await fixture(saves+'/'+name+'.md',invalid[i]);for(const args of [['read',name],['read',name,'--gm'],['upgrade',name],['update',name,req]]){const r=await run(...args);assert.equal(r.exit_code,1,JSON.stringify({version,i,args,r}));assert.equal(r.stdout,'');assert(!r.stderr.includes('secret-'));await exact(name,invalid[i]);}}
 checks.push(version+': create/read/default/GM/upgrade, exact authorized hooks/adult/location/safety updates, stale/unsafe/unknown/mixed/malformed and visible section rejection preserve bytes');
}
assert.equal((await command(['mise','exec','--','bun','--install=fallback',owner+'/package.ts','package',owner,root])).exit_code,0);
assert.equal((await command(['tar','-xzf',root+'/ttrpg-gm.skill','-C',root])).exit_code,0);cli=root+'/ttrpg-gm/scripts/campaign.ts';
for(const version of ['v1','v2']){assert.equal((await run('create','packed-'+version,root+'/'+version+'-draft.md')).exit_code,0);const before=await readFile(saves+'/packed-'+version+'.md','utf8');assert.equal((await run('read','packed-'+version,'--gm')).stdout,before);const req=await request('Location','[Current place]','Installed gate');assert.equal((await run('update','packed-'+version,req)).exit_code,0);const after=before.replace('**Location:** [Current place]','**Location:** Installed gate');await exact('packed-'+version,after);assert.equal((await run('upgrade','packed-'+version)).exit_code,0);assert(!(await run('read','packed-'+version)).stdout.includes('secret-'));for(const runtime of ['', 'relative',root+'/absent']){const r=await command(['mise','exec','--','bun','--install=fallback',cli,'update','packed-'+version,req],{TTRPG_CAMPAIGNS:saves,SKILL_CONTRACTS_ROOT:runtime});assert.equal(r.exit_code,1);assert.equal(r.stdout,'');assert(r.stderr.includes('Shared skill-contracts runtime unavailable'));await exact('packed-'+version,after);}const env={...process.env,TTRPG_CAMPAIGNS:saves};delete env.SKILL_CONTRACTS_ROOT;const p=Bun.spawn(['mise','exec','--','bun','--install=fallback',cli,'upgrade','packed-'+version],{cwd:root,env,stdout:'pipe',stderr:'pipe'});const r={argv:['mise','exec','--','bun','--install=fallback',cli,'upgrade','packed-'+version],cwd:root,exit_code:await p.exited,stdout:await new Response(p.stdout).text(),stderr:await new Response(p.stderr).text()};logs.push(r);assert.equal(r.exit_code,1);await exact('packed-'+version,after);}
checks.push('Real package.ts archive extraction and installed shared-runtime create/read/update/upgrade pass; absent/invalid runtime rejects without changes');
checks.push('Corruption recovery walkthrough: rejected reads print no state; retain private draft and offer public recap only. Guidance has no full-state chat fallback. No live GM claimed.');
console.log(JSON.stringify({status:'passed',checks,logs},null,2));
} catch(e){console.log(JSON.stringify({status:'failed',error:String(e),checks,logs},null,2));process.exitCode=1;} finally {await rm(root,{recursive:true,force:true});}
```

### Independent smoke logs

```json
{
  "status": "passed",
  "checks": [
    "v1: resume walkthrough uses only default projection; not live GM execution",
    "v1: create/read/default/GM/upgrade, exact authorized hooks/adult/location/safety updates, stale/unsafe/unknown/mixed/malformed and visible section rejection preserve bytes",
    "v2: resume walkthrough uses only default projection; not live GM execution",
    "v2: create/read/default/GM/upgrade, exact authorized hooks/adult/location/safety updates, stale/unsafe/unknown/mixed/malformed and visible section rejection preserve bytes",
    "Real package.ts archive extraction and installed shared-runtime create/read/update/upgrade pass; absent/invalid runtime rejects without changes",
    "Corruption recovery walkthrough: rejected reads print no state; retain private draft and offer public recap only. Guidance has no full-state chat fallback. No live GM claimed."
  ],
  "logs": [
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v1",
        "/tmp/campaign-review4-wxK4q6/v1-draft.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v1",
        "/tmp/campaign-review4-wxK4q6/v1-draft.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "# secret-title\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\nNOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: secret-agenda\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n\n- Old hook\n<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->\n\n## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# secret-title\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\nNOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: secret-agenda\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n\n- New hook\n<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->\n\n## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "upgrade-v1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-0"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-0",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-0"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-0",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-3"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-3",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-3"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-3",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-4"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-4",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-4"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-4",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-5"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-5",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-5"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-5",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-6"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-6",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-6"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-6",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-7"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-7",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-7"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-7",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-8"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-8",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-8"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-8",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-9"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-bad-9",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-bad-9"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-bad-9",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v2",
        "/tmp/campaign-review4-wxK4q6/v2-draft.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v2",
        "/tmp/campaign-review4-wxK4q6/v2-draft.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# secret-title\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\nNOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: secret-agenda\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n\n- Old hook\n<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->\n\n## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# secret-title\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\nNOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: secret-agenda\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n\n- New hook\n<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->\n\n## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "upgrade-v2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-0"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-0",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-0"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-0",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-3"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-3",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-3"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-3",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-4"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-4",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-4"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-4",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-5"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-5",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-5"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-5",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-6"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-6",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-6"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-6",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-7"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-7",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-7"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-7",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-8"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-8",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-8"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-8",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-9"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-bad-9",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-bad-9"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-bad-9",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts",
        "package",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm",
        "/tmp/campaign-review4-wxK4q6"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Packaging ttrpg-gm...\n\n✅ Created: /tmp/campaign-review4-wxK4q6/ttrpg-gm.skill\n   Size: 42983 bytes\n",
      "stderr": ""
    },
    {
      "argv": [
        "tar",
        "-xzf",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm.skill",
        "-C",
        "/tmp/campaign-review4-wxK4q6"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "create",
        "packed-v1",
        "/tmp/campaign-review4-wxK4q6/v1-draft.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "read",
        "packed-v1",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# secret-title\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\nNOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: secret-agenda\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n\n- Old hook\n<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->\n\n## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "packed-v1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "read",
        "packed-v1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** Installed gate\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v1",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "packed-v1"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "create",
        "packed-v2",
        "/tmp/campaign-review4-wxK4q6/v2-draft.md"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign created.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "read",
        "packed-v2",
        "--gm"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# secret-title\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- Opaque\n## Player Character\nsecret-comment\n-->\n<!-- INTERNAL_STATE\n## Current Situation\nsecret-heading\nNOTES:\n  adult_mode: true\nGAUGES:\n  private: secret-gauge\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: secret-agenda\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n\n- Old hook\n<!-- Opaque hooks\n## Unknown private heading\nsecret-hook\n-->\n\n## Unknown Lore\nsecret-lore\n**Adult Mode:** enabled\nThe temple schema: seven doors.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign saved.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "packed-v2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "Campaign unchanged.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "read",
        "packed-v2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** Installed gate\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "update",
        "packed-v2",
        "/tmp/campaign-review4-wxK4q6/request.json"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/tmp/campaign-review4-wxK4q6/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "packed-v2"
      ],
      "cwd": "/tmp/campaign-review4-wxK4q6",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Shared skill-contracts runtime unavailable. Set SKILL_CONTRACTS_ROOT to its absolute installed directory. No campaign was changed.\nCampaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    }
  ]
}
```

### P-008 reproduction script

```typescript
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=process.argv[2], owner=source+'/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm';
const root=await mkdtemp('/tmp/campaign-p008-'), saves=root+'/saves';await mkdir(saves);
const logs:any[]=[];
async function command(argv:string[]){const p=Bun.spawn(argv,{cwd:root,env:{...process.env,TTRPG_CAMPAIGNS:saves},stdout:'pipe',stderr:'pipe'});const [stdout,stderr,exit_code]=await Promise.all([new Response(p.stdout).text(),new Response(p.stderr).text(),p.exited]);const r={argv,cwd:root,exit_code,stdout,stderr};logs.push(r);return r;}
async function fixture(path:string,text:string){const p=Bun.spawn(['mise','exec','--','mq','--allow-http-import','-I','raw','-F','raw','--no-clobber','-o',path,'import "github.com/harehare/okf.mq" | .'],{cwd:root,stdin:'pipe',stdout:'pipe',stderr:'pipe'});p.stdin.write(text);p.stdin.end();assert.equal(await p.exited,0);}
async function run(...args:string[]){return command(['mise','exec','--','bun','--install=fallback',owner+'/scripts/campaign.ts',...args]);}
try{for(const version of ['v1','v2']){const seed=await command(['mise','exec','--','mq','--allow-http-import','-I','raw','-F','raw','import "github.com/harehare/okf.mq" | .',owner+'/examples/campaign-'+version+'.md']);assert.equal(seed.exit_code,0);await fixture(saves+'/baseline-'+version+'.md',seed.stdout);assert.equal((await run('read','baseline-'+version)).exit_code,0);for(const [kind,extra] of [['deeper','\n## GM Notes\n### Current Situation\nPrivate note\n'],['inline','\n## GM Notes\nSee ## Current Situation\nPrivate note\n']]){const text=seed.stdout+extra,name=version+'-'+kind;await fixture(saves+'/'+name+'.md',text);const req=root+'/request.json';await writeFile(req,JSON.stringify({section:'Location',expected:'[Current place]',text:'North gate'}));for(const args of [['read',name],['read',name,'--gm'],['update',name,req],['upgrade',name],['create','new-'+name,saves+'/'+name+'.md']]){const r=await run(...args);assert.equal(r.exit_code,1);assert.equal(r.stdout,'');assert.equal(await readFile(saves+'/'+name+'.md','utf8'),text);}}}console.log(JSON.stringify({status:'reproduced',finding:'P-008',expected:'All complete supported saves with unknown GM Notes and deeper/inline heading prose should reload and accept authorized mutations.',observed:'Baseline succeeds. All deeper and inline cases reject read, GM read, update, upgrade and create for both v1 and v2. Existing bytes preserved. No runtime privacy disclosure.',logs},null,2));}finally{await rm(root,{recursive:true,force:true});}
```

### P-008 actual logs

```json
{
  "status": "reproduced",
  "finding": "P-008",
  "expected": "All complete supported saves with unknown GM Notes and deeper/inline heading prose should reload and accept authorized mutations.",
  "observed": "Baseline succeeds. All deeper and inline cases reject read, GM read, update, upgrade and create for both v1 and v2. Existing bytes preserved. No runtime privacy disclosure.",
  "logs": [
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "baseline-v1"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-deeper"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-deeper",
        "--gm"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-deeper",
        "/tmp/campaign-p008-1hsON8/request.json"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-deeper"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v1-deeper",
        "/tmp/campaign-p008-1hsON8/saves/v1-deeper.md"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-inline"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v1-inline",
        "--gm"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v1-inline",
        "/tmp/campaign-p008-1hsON8/request.json"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v1-inline"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v1-inline",
        "/tmp/campaign-p008-1hsON8/saves/v1-inline.md"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "mq",
        "--allow-http-import",
        "-I",
        "raw",
        "-F",
        "raw",
        "import \"github.com/harehare/okf.mq\" | .",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 0,
      "stdout": "<!-- schemaVersion: ttrpg-campaign/v2 -->\n# Ash Harbour - Session Summary\n\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n\n<!-- INTERNAL_STATE\nGAUGES:\n  stress: [0-100]\n  fragmentation: [0-100]\n  morality: [-100 to +100]\n  desire: [0-100 or N/A]\n\nSETTINGS:\n  adult_mode: false\n  last_saved: [ISO timestamp]\n-->\n\n## Player Character\n<!-- PC_START -->\n**Name:** [Name]\n**Origin:** [Background]\n**Appearance:** [Visual identity]\n**Motivation:** [Drive]\n**Moral Line:** [Won't cross]\n**Hidden Weakness:** [Vulnerability]\n<!-- PC_END -->\n\n## World State\n<!-- FACTION_START -->\n- **[Faction]** | Power: [X]/10 | Attitude: [Hostile/Neutral/Friendly] | Territory: [Area]\n<!-- FACTION_END -->\n\n## Companions\n<!-- COMPANION_START -->\n- **[Name]** | Trust: [X]/10 | Status: [Alive/Injured/Missing] | Location: [With player/Elsewhere]\n  - Last interaction: [Note]\n  - Hidden agenda: [What player doesn't know]\n<!-- COMPANION_END -->\n\n## NPC-NPC Relationships\n<!-- NPC_NPC_START -->\n- **[NPC A]** ↔ **[NPC B]**: [Type] - [Note]\n<!-- NPC_NPC_END -->\n\n## Locations Discovered\n<!-- LOCATION_START -->\n- **[Location]** | Status: [Safe/Dangerous/Unknown] | Owner: [Faction/NPC]\n  - NPCs present: [Who]\n  - Secrets: [Undiscovered]\n<!-- LOCATION_END -->\n\n## Active Objectives\n<!-- QUEST_START -->\n- **[Objective]** | Type: [Main/Side/Personal] | Status: [Active/Complete/Failed]\n  - Goal: [What]\n  - Stakes: [What's at risk]\n  - Progress: [Current state]\n<!-- QUEST_END -->\n\n## Inventory & Resources\n<!-- INVENTORY_START -->\n**Currency:** [Amount]\n**Key Items:** [List with significance]\n**Weapons/Gear:** [Equipment and condition]\n<!-- INVENTORY_END -->\n\n## Key Decisions & Consequences\n<!-- CONSEQUENCE_START -->\n1. **[Decision]**\n   - World: [Effect]\n   - Relationships: [Effect]\n   - Delayed: [What comes next]\n<!-- CONSEQUENCE_END -->\n\n## Pending Consequences\n<!-- DELAYED_START -->\n- **Session [X]:** [Trigger] → [Effect]\n<!-- DELAYED_END -->\n\n## Safety Settings\n**Lines:** [Topics never included]\n**Veils:** [Topics off-screen only]\n\n## Next Session Hooks\n- [Unresolved threat]\n- [Opportunity]\n- [Character thread]\n- [Approaching consequence]\n\n## GM Notes\nThe temple schema: seven doors surround a pit.\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "baseline-v2"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 0,
      "stdout": "# Ash Harbour - Session Summary\n**Character:** [Name]\n**Location:** [Current place]\n**Session:** [X]\n**Universe:** [Name or \"Custom\"]\n**Adult Mode:** disabled\n\n## Current Situation\n[Brief recap of what just happened]\n",
      "stderr": ""
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-deeper"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-deeper",
        "--gm"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-deeper",
        "/tmp/campaign-p008-1hsON8/request.json"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-deeper"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v2-deeper",
        "/tmp/campaign-p008-1hsON8/saves/v2-deeper.md"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-inline"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "read",
        "v2-inline",
        "--gm"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "update",
        "v2-inline",
        "/tmp/campaign-p008-1hsON8/request.json"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "upgrade",
        "v2-inline"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    },
    {
      "argv": [
        "mise",
        "exec",
        "--",
        "bun",
        "--install=fallback",
        "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts",
        "create",
        "new-v2-inline",
        "/tmp/campaign-p008-1hsON8/saves/v2-inline.md"
      ],
      "cwd": "/tmp/campaign-p008-1hsON8",
      "exit_code": 1,
      "stdout": "",
      "stderr": "Campaign operation rejected. Check the contract, delimiters, request and file permissions. Original content is not printed.\n"
    }
  ]
}
```

### Auxiliary identities and shutdown

```json
{
  "axes": [
    {
      "axis": "Standards",
      "runId": "e997509a-5298-47d0-8496-1f2ac3f65466",
      "operationId": "e997509a-5298-47d0-8496-1f2ac3f65466",
      "parentRunId": "52b0f649-a3a6-40bb-bb7a-06f888646ae7",
      "terminal": "t2zg",
      "context": "/var/home/zenobius/.local/state/result-delivery/runs/e997509a-5298-47d0-8496-1f2ac3f65466/context.json",
      "sha256": "e4621db9b5b379574586c5160c31df9affac04847bf23fafe9d7ba242907d6cf",
      "acknowledged": true,
      "terminalRemoved": true,
      "shutdown": "confirmed",
      "processes": [
        {
          "pid": 629072,
          "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
          "startTicks": "19234017",
          "command": "omp",
          "parentPid": 628459,
          "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
          "state": "stopped"
        },
        {
          "pid": 635053,
          "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
          "startTicks": "19242961",
          "command": "python",
          "parentPid": 629072,
          "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
          "state": "stopped"
        }
      ]
    },
    {
      "axis": "Spec",
      "runId": "31628ee6-b94a-4755-9e2b-9db7a9973891",
      "operationId": "31628ee6-b94a-4755-9e2b-9db7a9973891",
      "parentRunId": "52b0f649-a3a6-40bb-bb7a-06f888646ae7",
      "terminal": "t2zf",
      "context": "/var/home/zenobius/.local/state/result-delivery/runs/31628ee6-b94a-4755-9e2b-9db7a9973891/context.json",
      "sha256": "bd0984731a5e57482c4a5435be7bd0d8d599a4941c2ee831b67b811653817a85",
      "acknowledged": true,
      "terminalRemoved": true,
      "shutdown": "confirmed",
      "processes": [
        {
          "pid": 629030,
          "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
          "startTicks": "19234015",
          "command": "omp",
          "parentPid": 628442,
          "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
          "state": "stopped"
        },
        {
          "pid": 646781,
          "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
          "startTicks": "19250452",
          "command": "omp",
          "parentPid": 629030,
          "cwd": "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence",
          "state": "stopped"
        }
      ]
    }
  ],
  "approvedOrphanAction": [
    {
      "pid": 629072,
      "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
      "startTicks": "19234017",
      "signals": [
        "SIGTERM",
        "SIGCONT"
      ],
      "approval": "Parent t2wd explicit scoped approval"
    },
    {
      "pid": 635053,
      "bootId": "5991de78-8389-4819-a4c0-3afc5e717e55",
      "startTicks": "19242961",
      "signals": [
        "SIGTERM",
        "SIGCONT"
      ],
      "approval": "Parent t2wd explicit scoped approval"
    }
  ]
}
```

### Consumed artifact metadata

```json
[
  {
    "kind": "artifact",
    "ref": "artifacts/snapshots/pr-draft-fix-0020.md",
    "sha256": "458aea190c43133651c356cafe922071e58d72d45ecf66d9545a5a6b60d6474a",
    "bytes": 4382,
    "media_type": "text/markdown"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/fix-0020/final-source-validation.json",
    "sha256": "c1519adaae3833f2335d282ea1004b49a9860b4305c34ec5974504645000bae0",
    "bytes": 26369,
    "media_type": "application/json"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/fix-0020/final-source-command-smoke.json",
    "sha256": "f6191f4915d85cb965feb9368b31865ae3f0875f5f39c84fce42aeb6fb126037",
    "bytes": 76174,
    "media_type": "application/json"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/fix-0020/final-auxiliary.json",
    "sha256": "3cc414e6acf167fb7563f45ab5239f6c8b7e779a24809034fd79978f550c8552",
    "bytes": 13083,
    "media_type": "application/json"
  },
  {
    "kind": "artifact",
    "ref": "artifacts/evidence/parent-fix-smoke-0021.json",
    "sha256": "0ba5db8437c072ebc93038f70da1a537f8d62adf561b34c4af71a6ae425b4b24",
    "bytes": 73305,
    "media_type": "application/json"
  }
]
```

### Frozen source verification

```text
$ git status --porcelain=v1
$ git rev-parse HEAD HEAD^{tree}
a8c8b7e38483706ed8cc92a875f87a090cf512c0
a0de2f71dd385d52c070387f2c98066865aaa4c0
```

Standards: 0 blocking findings. Spec: 1 blocking finding, P-008 (medium). Verdict: FAILURE.
