# Campaign persistence formal review — attempt 8

Review the complete frozen campaign-persistence feature for the workflow owner and fixer.
Date: 2026-12-01T23:00:12.964Z. This is an independent review, not implementation or integration approval.

## Overview

Verdict: FAILURE. P-011 is one demonstrated P2 reader defect. Both independent axes report it separately below. The default player reader drops visible metadata after multiline opaque comments. Saved private bytes remain intact. No private-state disclosure occurred in these synthetic command checks.

The owner must correct P-011 before a new formal review. This review makes no ticket-completion, integration, push or cleanup claim.

Contents: [Scope](#scope), [Contracts](#contracts), [Standards](#standards), [Spec](#spec), [Confirmed finding](#confirmed-finding), [Validation](#validation), [Coordination and limits](#coordination-and-limits), [Verdict](#verdict), [Next step](#next-step).

## Scope

Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md. Backend: local-markdown. Canonical ticket and initiative were read from /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Initiative: tracker/initiatives/skill-contract-manifests/index.md.

Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence.
Source branch: feature/skill-contract-manifests-21-campaign-persistence. Base branch: master.
Frozen source commit: e0e53b94782c13505889f30af46f271d3ed6801a.
Frozen source tree: 0a638770dab85df50121f5389f7efedb02cedefb.
review_base_commit: b1e1bf286e716e32e50ad018975c791ee11acde8.
changed_scope: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm].

Both exact-base direct and three-dot diffs cover all 13 feature files. They contain identical feature changes. Full diffs and source/common-directory observations are in ../evidence/review-0047/source-evidence.json. No source, tests, configuration, generated files, old events, ticket or projections changed during review. Source remained clean at the frozen commit and tree after command verification.

Consumed phase inputs: events/review-start-0046.yaml, events/fix-complete-0045.yaml, events/fix-0044.yaml, artifacts/snapshots/pr-draft-fix-0044.md and artifacts/evidence/review-0047/coordination.json. Seven earlier FAILURE histories remain unchanged. P-010's previously reported failing-before checks were not repeated on old source. The new source's supported multiline update path passed the existing suite and preserving-update smoke checks. This full review independently confirms the previously unconfirmed player projection concern as P-011.

## Contracts

The campaign owner produces ttrpg-campaign/v2 and independently accepts complete unversioned ttrpg-campaign/v1 and v2. Explicit v1 labels are not accepted. The only declared conversion prepends the v2 identity and preserves original bytes. Public reads do not convert records. Authorized updates and explicit upgrade use the authoritative shared safeUpgrade operation.

Affected contracts are retained exactly:

- **Campaign input:** ttrpg-campaign/v1.
- **Campaign output:** ttrpg-campaign/v2.
- **Manifest:** skill-contract-manifest/v1.
- **Upgrade API:** shared skill-contracts UpgradeOwner safeUpgrade API.
- **Privacy:** campaign HTML comment and START/END delimiter privacy boundary.
- **Runtime lookup:** SKILL_CONTRACTS_ROOT installed shared-runtime lookup.
- **Archive consumer:** ttrpg-gm .skill archive create/read/update commands.

The producer is campaign.ts create/update/upgrade. Consumers are exact private GM reloads and the default player projection. Owner definitions are contracts/campaign-v1.json and campaign-v2.json. The public shared manifest validator and both explicit public definition resolvers passed. The archive uses the installed shared runtime, not a competing implementation. Ordinary prose and archive bytes have no campaign identity.

## Standards

Reviewed commit: e0e53b94782c13505889f30af46f271d3ed6801a. Scope: all 13 ttrpg-gm feature files. Source-only review; no runtime checks ran.

### P2 — Preserve visible scalar text after multiline comments

File: `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts`, lines 24–26.

Hard contract violation: `contracts/campaign-v1.json:9` and `contracts/campaign-v2.json:9` require comments to be removed before player projection. `publicHeader()` instead preserves comment-internal newlines. The metadata regex then stops at the first newline. A supported Location value such as `North <!-- private\nnote --> gate` therefore prints only `North` and padding. It drops the visible `gate`. With the comment first, the reader can omit the entire visible value. The scalar validator and update selector explicitly support these multiline comments.

Required change: select the validated scalar range from the original header, then remove complete comments from that range for player output. Keep structural discovery comment-aware, and preserve private file bytes.

Validation scenario: For both v1 and v2, place a multiline opaque comment before and inside a Location value. Read through `campaign.ts read`. Assert the complete visible Location, absence of private comment text, and unchanged saved bytes. Repeat after an authorized Location update. Existing multiline-scalar tests compare two already-truncated projections and do not assert the complete visible value.

No additional evidence-backed smell findings.

## Spec

Reviewed commit: e0e53b94782c13505889f30af46f271d3ed6801a. Scope: all 13 campaign-persistence files.

Candidate finding — P2: Public metadata loses visible text after multiline comments.
File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:24–26.

Requirement: “Update actual campaign creation, reading, and authorised update operations with compatible declarations and historical readers.” The owner contracts also require that “comments are removed before player projection.”

`publicHeader()` masks comments but retains their internal newlines. `playerView()` then selects each metadata field only through its first newline. A supported value such as `**Location:** <!-- private
memory -->North gate` therefore produces a blank Location value. `Old <!-- private
memory -->harbour` produces only `Old`, without `harbour`. Validation and updates explicitly accept these multiline-comment scalars. The player reload silently drops established public state. The multiline-scalar tests compare output against the same truncated baseline and do not catch this loss.

Required change: Select each complete validated scalar range, remove its comments, and print all remaining visible value text. Keep unknown header content private.

Validation scenario: Through the owning CLI, create and reload v1/v2 fixtures with a multiline comment before and inside Location. Assert the complete visible value, no private comment text, and unchanged stored bytes. Repeat after an authorized Location update.

Source-only review. No builds, tests, or runtime verification ran. Main reviewer must validate this candidate. No additional evidence-backed spec findings.

Each axis reports one P2 finding. Their reports remain separate and retain their original findings. Both describe the same confirmed defect, indexed as P-011 below. No ranking between axes is applied.

## Confirmed finding

### P-011 — P2 — Public metadata truncates supported multiline-comment values

NO ADR: No campaign architecture decision applies. docs/adr/index.md lists only an unrelated Pi Ink cleanup decision.

File and line: [campaign-owner.ts:24–27](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts#L24-L27). Primary line: 26. Supporting selector: [campaign-owner.ts:181–189](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts#L181-L189). Affected regression expectation: [campaign.test.ts:533–543](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts#L533-L543).

Requirement: The ticket requires compatible current and historical readers. Both owner definitions require comments to be removed before player projection. The documented default reader supplies visible metadata for player resumes.

Description: publicHeader masks comments with spaces while retaining their internal line feeds. playerView then reads each metadata line only through its first line feed. Accepted Character, Location, Session and Universe values can contain complete multiline opaque comments. Visible text after those comments is silently omitted. A comment before the value produces blank metadata. The default projection is the prescribed player-resume source, so this loses established public state for the player.

Demonstration: Actual create and read commands accepted both v1 and v2 drafts with multiline comments at the start, middle and end of Location. Start and middle cases omitted visible text in four of six cases. End-position controls retained the visible value. Exact GM reads and saved bytes were unchanged; comment text stayed private. The wider command smoke demonstrated the same omission before and after successful preserving updates across all four public scalar fields and both versions. Its 16 failed assertions all concern this defect. The 132 other assertions passed.

Required change: Project each complete validated scalar range from the original header after removing complete comments. Preserve the comment-aware structural boundary and the strict public-field allowlist. Keep hidden and unknown header content private. Do not reject already-supported scalar inputs to hide this reader defect. Replace the truncated-baseline test expectation with explicit complete public values. Preserve exact saved bytes and private reloads.

Validation command: Recreate the retained standalone harness in artifacts/evidence/review-0047/command-smoke.json and run     mise exec -- bun /tmp/review-0047-smoke.ts

It invokes the real campaign.ts commands and exits 1 for the 16 projection assertions on the reviewed source. The retained focused harness in projection-proof.json invokes actual create/read commands for start, middle and end cases. Require complete public values for both versions, no private text, exact private reloads, and unchanged read-only bytes. Repeat after an authorized update. Then run the unchanged full command suite command below. No permanent test or source file was modified by this reviewer.

## Validation

Main verification ran only after both substantive source-only axis reports completed. Full argv, working directories, stdout/stderr and persisted-content assertions are retained in opaque JSON evidence, not in receipts.

- **Owner suite:** mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts. Exit 0. Fourteen tests passed; 4,556 assertions. Evidence: ../evidence/review-0047/validation.json.
- **Public validator:** mise exec -- bun --install=fallback mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm. Exit 0. Evidence: ../evidence/review-0047/validation.json.
- **Public resolution:** The same router resolve command with --contract ttrpg-campaign/v1 and --contract ttrpg-campaign/v2 passed. Evidence: ../evidence/review-0047/contract-resolution.json.
- **Owning-command smoke:** mise exec -- bun /tmp/review-0047-smoke.ts. Exit 1. It ran 101 commands and 148 assertions: 132 passed; 16 demonstrated P-011. All other checks passed. Evidence: ../evidence/review-0047/command-smoke.json.
- **Focused create/reload:** mise exec -- bun /tmp/review-0047-projection.ts. Harness exit 0 records observations, not acceptance. Eighteen commands accepted six synthetic create/reload cases. Four start/middle cases omitted visible text; two end-position controls retained it. Evidence: ../evidence/review-0047/projection-proof.json.

The wider smoke exercised exclusive creation and private permissions, v1 and v2 reads, non-writing historical reads, exact authorized updates, all nine marked body targets, paired adult setting updates, stale request rejection, unsupported identity and unsafe delimiter rejection, explicit prefix-only upgrades, archive packaging/extraction and standalone runtime lookup. It compared exact persisted content and private reloads. Rejected operations preserved bytes. The missing-runtime archive control stopped without changing content. The command suite additionally exercises multiline comments, safety fields, hooks and heading retention.

## Coordination and limits

Publication root and workflow were independently resolved from /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles: repository mode, workflow ref workflows/skill-contract-manifests-21-campaign-persistence. Both checkouts resolve to the same real Git common directory. All authored review/evidence writes use that publication checkout, outside the frozen source.

The supplied coordination inventory has no hard blockers, competing ticket reservations or observed scope overlap. It remains incomplete because unrelated roots, unknown scopes and stale linked tracker copies are unavailable. This is not proof of integration compatibility. Base-only movement does not change this review; any source change requires a new review. No new reservation or takeover occurred.

The current pre-result inspector observes the existing review-start-0046 without a result and proposes interrupted-review recovery. This child is the authorized assigned attempt for that start. The inspection is not used to launch another reviewer or alter ownership.

Both axis sessions were fresh depth-two sessions in the existing source workspace. Full prompts, reports, assigned handoffs, completion signals, acknowledgements, resource observations and closure results are in axis-prompts.json, standards-report.json, spec-report.json and axis-lifecycle.json under ../evidence/review-0047/. Both owned process registries report shutdown confirmed after normal closure. Unrelated processes and tabs were not closed. The main reviewer stays live for the parent's closure.

Known TypeScript/LSP prerequisites were not retried. No static typecheck, live personal campaign, external service, game-master conversation or visual proof is claimed. Fixtures were synthetic and removed. Temporary harness source is retained only inside JSON evidence. Historical events and artifacts were not rewritten. The parent owns tracker publication, independent smoke, completion, commits and cleanup.

## Verdict

FAILURE

Standards: one P2 finding. Spec: one P2 finding. P-011 remains blocking because the supported public reader does not return complete established metadata.

## Next step

The parent must verify and acknowledge review-0047 and this checksum-bound artifact, then close this main reviewer. Record the source-bound FAILURE through the ticket workflow. Address P-011 through an authorized fix and request a fresh review of the new clean source. Do not finish or integrate this source from these results.

