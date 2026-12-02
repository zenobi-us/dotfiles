# Campaign persistence review — attempt 9

Verdict: FAILURE. Spec reports one P2 defect, confirmed by real owning commands as P-012. Standards reports no findings. These axes remain separate.

Timestamp: 2026-12-02T00:22:28.039147+00:00.

## Scope and authority

Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md. Initiative: tracker/initiatives/skill-contract-manifests/index.md. Backend: local-markdown.
Source branch: feature/skill-contract-manifests-21-campaign-persistence. Base branch: master.
Reviewed commit: 349089c7727fadb01a23a5e5497a74f311981a2c.
Reviewed tree: 5adcfd03631757b61b37dcf9861b578477f2ae13.
review_base_commit: 01f0d60a65a7931985244dde94ef14c614fa781d.
Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence.
Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
changed_scope: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm].

Both exact-base direct and three-dot comparisons contain identical changes across all 13 feature files. The diff is 99,966 UTF-8 bytes. This is a complete feature review, not a review of the last fix only. Source remained clean at the exact frozen commit and tree. Both checkouts share the same real Git common directory. No integration compatibility with a later base is claimed.

Consumed the complete canonical ticket and initiative, fix-0051, fix-complete-0052, review-start-0053, pr-draft-fix-0051.md and prior review-review-0047.md. Original owner-request-4 names campaign persistence, hidden-state delimiters and reader compatibility. Its pinned historical template confirms these producer and consumer boundaries. No campaign ADR applies. The supplied ADR inventory contains only an unrelated Pi Ink cleanup decision.

## Contracts and consumers

Affected contracts:
- **Historical campaign:** ttrpg-campaign/v1.
- **Current campaign:** ttrpg-campaign/v2.
- **Manifest:** skill-contract-manifest/v1.
- **Shared upgrade:** shared skill-contracts UpgradeOwner safeUpgrade API.
- **Privacy:** campaign HTML comment and START/END delimiter privacy boundary.
- **Installed runtime:** SKILL_CONTRACTS_ROOT installed shared-runtime lookup.
- **Archive consumer:** ttrpg-gm .skill archive create/read/update commands.

The manifest produces v2 and independently accepts complete unversioned v1 and current v2. Explicit v1 declarations are unsupported. The local owner definitions govern both campaign formats. The sole declared conversion prepends the exact v2 identity without changing original bytes. Reads do not upgrade. Authorized updates and explicit upgrade call the shared safeUpgrade persistence boundary. Ordinary prose and archive assets remain unversioned.

Default reads expose only validated title, allowed public metadata and uncommented Current Situation. GM reads return exact private saved bytes. Updates select exact expected ranges, preserve unselected content and validate destination content. The defect below is a mismatch between destination validation and public-reader validation.

## Standards

Standards: PASS. No actionable findings.

Reviewed all 13 feature files for commit 349089c7727fadb01a23a5e5497a74f311981a2c, tree 5adcfd03631757b61b37dcf9861b578477f2ae13, against base 01f0d60a65a7931985244dde94ef14c614fa781d. Scope included the full owner, CLI, regression source, package changes, manifest, both campaign definitions, upgrade definition, both examples, SKILL.md, session-management.md and changelog. Both requested diff comparisons were inspected.

Applied AGENTS.md, CONTEXT-MAP.md, CONTEXT.md, writing-skills contract-authoring and installed-path rules, skill-contracts manifest and upgrade rules, code-comments guidance, and the supplied smell baseline. The owner uses the shared manifest resolver and persistence layer rather than a second implementation. Input and output support remain separate. Definitions document legacy detection, conversion authority, private output and byte-preserving updates. Installed-runtime instructions explain absolute paths and dependency selection.

No documented-standard breach or sufficiently justified smell requires a change. Repeated regression setup keeps scenarios isolated; separate v1/v2 definitions retain their version-specific identity rules.

Validation was source-only, as requested. No tests, builds, lint checks or formatters ran. Runtime correctness and unavailable TypeScript/LSP checks are not claimed. No source, tracker or workflow records changed.

## Spec

FAILURE — one P2 finding. Reviewed all 13 feature files at commit 349089c7727fadb01a23a5e5497a74f311981a2c against base 01f0d60a65a7931985244dde94ef14c614fa781d. Read the complete canonical ticket and initiative, original campaign template, owner-request-4 evidence, both owner definitions, and the shared upgrade consumer. Scope includes every supported update target, comment and heading privacy, historical identity, rejected inputs, and installed-runtime lookup.

P2: Creation and mutation validation accept required public metadata that the default reader rejects. The ticket requires compatible creation and reading operations. Both campaign definitions also state: ‘Hidden-only fields are invalid.’ campaign-owner.ts:52 counts whitespace left by comment masking as a valid value. It does not apply headerFieldRange to Character, Location, Session or Universe during validation. An authorized Location replacement containing one space therefore passes destination validation and persists. A hidden-only comment value also passes creation validation. playerView later calls headerFieldRange, whose fieldRange rejects whitespace-only masked values at line 160. [INFERENCE from source] These successful writes produce saves that cannot generate the required player reload. Validate all four public scalar ranges before accepting or saving a campaign.

The latest multiline-comment projection removes complete comments and retains visible suffixes in source. No additional spec finding was identified. Verification was source-only as requested; no campaign commands, tests, builds, lint, or formatters ran.

The Standards axis has zero findings. The Spec axis has one P2 finding. No findings were merged or ranked across axes. The Spec report retains its source-only inference wording; main command evidence independently confirms that inference below.

## Confirmed finding

### P-012 — P2 — Successful writes can make the default player reload fail

ADR: NO ADR. No campaign ADR applies.
File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:52. Supporting paths: lines 54–56, 26–29 and 157–167.

Requirement: The ticket requires “Update actual campaign creation, reading, and authorised update operations with compatible declarations and historical readers.” Both owner definitions additionally state “Hidden-only fields are invalid.”

Description: owner.validate counts a metadata line with any non-newline characters as valid. Comment masking creates spaces, so whitespace-only and comment-only Character, Location, Session and Universe values pass this check. Validation selects the complete scalar range only for Adult Mode. playerView later selects all public scalar ranges, and fieldRange rejects a range whose masked value is blank. A successful create or authorized update can therefore persist a campaign that immediately fails its default player reload. Private GM reload remains successful. This is not a disclosure or loss of saved private bytes.

Observed evidence: 32 of 32 synthetic cases demonstrate the mismatch through actual campaign.ts commands. Across v1 and v2 and all four public scalars, 24 creations with spaces, inline private-only comments or multiline private-only comments return exit 0. Eight authorized updates to one space also return exit 0. Every following default read returns exit 1 with empty stdout. Every GM read returns exit 0, and read operations preserve the newly saved bytes. The update cases verify that the blank field was actually persisted.

Required change: Validate the complete Character, Location, Session and Universe ranges before accepting source or destination content. Require visible nonblank values after masking whole comments. Use the same scalar boundaries as the public reader. Reject invalid source and destination content before persistence. Preserve support for valid multiline comments and visible text on both sides; do not revert P-011 or reject valid existing values.

Validation command: Recreate the retained harness_source from artifacts/evidence/review-0054/scalar-boundary-proof.json and run `python /tmp/review-0054-boundary.py <source-checkout> /tmp/review-0054-boundary-result.json`. Its current diagnostic exit 0 records 32 failures of the required write/read consistency; it is not an acceptance pass. After correction, require invalid create/update/upgrade sources and invalid update destinations to reject unchanged, then require valid public reloads across both versions and all four fields. Run the owner suite and complete command smoke below. Keep no permanent reviewer scaffold.

## Validation

All main runtime checks ran after both substantive source-only reports were delivered. Full argv, cwd, stdout, stderr, scripts and content assertions are retained in checksum-bound evidence.

| Check | Observed result |
|---|---|
| mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts | Exit 0; 14 pass, 0 fail, 4,628 assertions |
| mise exec -- bun --install=fallback mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm | Exit 0 |
| Public resolve for ttrpg-campaign/v1 and ttrpg-campaign/v2 | Both exit 0 |
| Corrected real-command smoke | Exit 0; 416 commands, 492 checks, zero failures |
| Focused scalar-boundary proof | 98 commands; 32 cases confirm P-012 |

The smoke exercises exclusive creation, private permissions, exact v1/v2 private reload, non-writing historical reads, prefix-only explicit upgrade, all supported update targets, paired adult settings and rejected stale requests. It exercises complete multiline-comment projections at start, middle and end for six header/safety fields. Unknown lore remains private and unchanged. Unsupported versions, explicit v1 identity, duplicate/reversed markers, mismatched safety settings, malformed comments and CRLF reject without changing bytes. Package creation, extraction, installed-runtime create/read/update and missing-runtime rejection run outside the repository with synthetic saves.

The first broader smoke trace is retained as command-smoke.json. Its middle-comment replacement searched for contiguous “Old harbour”, which the comment split. That replacement became a no-op; the stale-write and expected-output assertions were therefore invalid. The corrected trace replaces the two visible words separately. All 492 checks then pass. No source guard or product behavior changed. Only this harness reran; the suite and manifest checks ran once.

P-011 is resolved on the current source: complete visible scalar values survive comments before, within and after the value, including after updates. This review does not inherit prior verdicts. P-012 is a separate demonstrated write/read consistency defect.

## Lifecycle and limits

Both axes were fresh, concurrent depth-two sessions in the existing source workspace. Router titles were skill-contract-manifests-21-campaign-persistence · standards and · spec. Each received the complete scope and exact base. Standards received the complete smell baseline. The retained code-review-axis/v1 wrapper is transport only, not a new persistent code-review contract.

Both delivered reports were read and validated through result-delivery, acknowledged by exact hash, and closed through their owning terminals. Both registered process sets report shutdown confirmed. Native completion evidence and closure observations are retained. Two initial Eval allocations lacked inherited HC_TERMINAL_ID and failed before terminal allocation; corrected fresh launches used the observed parent terminal. No source session was reused.

The parent start records no concrete coordination blocker and no competing source agent. Unavailable unrelated historical roots and stale linked tracker copies make inventory incomplete. This is not proof of integration compatibility. Unrelated ticket24 work remains out of scope.

Known TypeScript/LSP prerequisites were not retried. No static typecheck, visual proof, live personal campaign or live GM conversation is claimed. No service was launched. Temporary scripts and fixtures were removed after retaining their source in evidence. The main reviewer remains open for the parent's acknowledgement and closure. No tracker comment, projection, source file, source commit, merge or push changed in this review.

## Evidence inventory

Each file below is immutable and opaque evidence. References are workflow-relative.

| Ref | SHA-256 | Bytes | Media type |
|---|---|---:|---|
| artifacts/evidence/review-0054/axis-lifecycle.json | 49fdd37535d23bc3032c286941df03e775b2c553417f7af8e6797cf522a24fdf | 29550 | application/json |
| artifacts/evidence/review-0054/axis-prompts.json | 3b537062fe49ba997a2838411899f782ef3814b2c4ee51afdbafd777e24929ad | 18126 | application/json |
| artifacts/evidence/review-0054/command-smoke-corrected.json | a12f7b6b1f08f99a9af80d3354148378ecd1694eee10ae68c4748c19719d1f6e | 779037 | application/json |
| artifacts/evidence/review-0054/command-smoke.json | 12abdb09d477eeda1c5e9948d00c556987baf291120dadf3331efacc3b41d1f2 | 781106 | application/json |
| artifacts/evidence/review-0054/launch-observations.json | 265c3c2c76e2687c12ca0ddba13c3a400eb3c23ebebc837685772fa67b72b33d | 4811 | application/json |
| artifacts/evidence/review-0054/scalar-boundary-proof.json | 2030493287fe4d8f3148a3dbd8a6fff84f10a895e2c2fd116ffd6ab18556eb5b | 201789 | application/json |
| artifacts/evidence/review-0054/source-evidence.json | bba92e26b321dc3ab1505eb540bf2508c67eb5599dcc57af7d28ad0fa111f479 | 210366 | application/json |
| artifacts/evidence/review-0054/source-identity.json | df37ca251953b6d90ca6558437aed49dcce2aa7ccc9e855e874e77723eed03aa | 1724 | application/json |
| artifacts/evidence/review-0054/spec-report.json | a6af0d4bc46aa64217088da384e91faa634256f128328050a22c165c3643dc23 | 9061 | application/json |
| artifacts/evidence/review-0054/standards-report.json | 37bd3f432682e9558e20d8610f26861d9a724af208b93372db522288b34c5c39 | 5324 | application/json |
| artifacts/evidence/review-0054/validation.json | b4b75a127adbb5e6619461bae8896b4a390b72afe1de0638af140439e4f86c32 | 23348 | application/json |

## Verdict and next action

FAILURE. Standards: zero findings. Spec: one P2 finding, confirmed as P-012.

The parent must verify this receipt and artifact, acknowledge the assigned result, close the main reviewer and append review-complete-0055. Fix P-012 only through an authorized fix phase, then obtain a fresh review of changed source. Do not integrate this source from the present verdict.

