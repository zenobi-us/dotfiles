# Campaign persistence review — attempt 10

Verdict: SUCCESS. Standards: zero findings. Spec: zero findings. No blocking finding remains in this review.

Timestamp: 2026-12-02T01:23:03.383Z.

## Scope and authority

Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md.
Initiative: tracker/initiatives/skill-contract-manifests/index.md.
Source branch: feature/skill-contract-manifests-21-campaign-persistence. Base branch: master.
Reviewed source commit: 609b04badea598883fa7b5aab6292748c7161517.
Reviewed source tree: 6e70e07e52df1efd65616f7cbcfdc7aa92954260.
review_base_commit: ce27d24c681f9e1fab94409ea30eb0fbaa52de85.
Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence.
Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
changed_scope: [mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm].

Both the three-dot diff and the direct exact-base diff are identical: 13 files, 103,480 UTF-8 bytes. This review covers the complete campaign persistence feature, not only the latest scalar fix. It does not substitute moving master for the frozen base. It makes no integration compatibility claim for a later base.

Read the complete canonical ticket and initiative, fix-0057, fix-complete-0058, pr-draft-fix-0057.md and review-review-0054.md. Read the current source SKILL.md, session-management.md, manifest, both owner definitions, upgrade procedure, examples, changelog, owner, CLI, package command and all regression scenarios. Source guidance takes precedence over the older installed ttrpg-gm copy. No campaign ADR applies; the supplied domain inventory identifies only an unrelated Pi Ink ADR. ADR: NO ADR.

## Contracts and consumers

Affected contracts:
- **Historical campaign:** ttrpg-campaign/v1.
- **Current campaign:** ttrpg-campaign/v2.
- **Manifest:** skill-contract-manifest/v1.
- **Shared writer:** shared skill-contracts UpgradeOwner safeUpgrade API.
- **Privacy:** campaign HTML comment and START/END delimiter privacy boundary.
- **Installed runtime:** SKILL_CONTRACTS_ROOT installed shared-runtime lookup.
- **Archive consumer:** ttrpg-gm .skill archive create/read/update commands.

Production declares only v2. Acceptance separately declares complete unversioned v1 and current v2. Explicit v1 labels remain unsupported. Both definitions and the sole upgrade resolve through the public shared validator. V1 conversion prepends only the exact v2 identity. Read operations preserve original bytes. Authorized updates and explicit upgrade use the shared safeUpgrade persistence boundary. Ordinary prose and archive assets remain exempt.

Default reads select the validated public title, five metadata fields and Current Situation outside comments. Private GM reads return the exact saved bytes. Marked bodies, safety details, unknown lore and internal state stay outside the default projection. Updates compare exact expected ranges, preserve comments and existing headings, and validate destination content before saving. Adult mode changes both real settings together. No competing shared validator or persistence writer was introduced.

## Standards

No findings. Reviewed the 13-file campaign feature at commit 609b04badea598883fa7b5aab6292748c7161517 against base ce27d24c681f9e1fab94409ea30eb0fbaa52de85, including the three-dot and exact-base diffs. No concrete documented-standard breach or actionable baseline smell was found.

The source checks complete visible scalar ranges before persistence and removes complete comments during player projection. The P-011/P-012 correction paths appear consistent with the current source guidance. The owner preserves comments, heading order and unselected bytes. V1 conversion adds only the declared prefix. Packaged commands use the explicit installed shared runtime.

Validation was static source and contract inspection. Tests, builds, lint and formatters were not run, as instructed. Runtime behavior remains unverified.

## Spec

No findings. Reviewed all 13 campaign feature files at commit 609b04badea598883fa7b5aab6292748c7161517 against ce27d24c681f9e1fab94409ea30eb0fbaa52de85, using both merge-base and exact-base comparisons. Reviewed current owner guidance and the historical campaign template. The producer, explicit historical reader, prefix-only upgrade, shared manifest resolution, private/public projections, authorized exact-range updates and packaged-runtime lookup match the supplied requirements. Independently inspected complete multiline scalar selection and blank-visible-value rejection; the source addresses the two claimed fixes without changing bytes outside selected ranges. Existing scenarios cover both accepted versions, private state, unsafe updates, immutable paths and extracted archives. Static review only: tests, builds, lint and formatters were not run, as requested.

The Standards axis has zero findings. The Spec axis has zero findings. Neither report was merged or ranked against the other.

## Observed validation

Both fresh source-only axes delivered before the main runtime checks began. The scoped suite and public manifest commands ran once.

| Check | Observed result |
|---|---|
| mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts | Exit 0; 15 pass, 0 fail, 5,276 assertions |
| mise exec -- bun --install=fallback mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm | Exit 0 |
| Public resolve for ttrpg-campaign/v1 and ttrpg-campaign/v2 | Both exit 0 |
| Bounded real-command smoke | 173 commands; 207 valid assertions pass; eight hooks assertions used an incorrect harness range |
| Corrected hooks-only command smoke | Exit 0; eight commands, eight checks, zero failures |

The bounded smoke exercises both versions, non-writing player and exact GM reload, prefix-only explicit upgrade, exclusive creation, private file permissions, every supported update target, exact selected-range preservation, paired adult settings and stale-request rejection. Unsupported identity, duplicate markers, mismatched settings, CRLF and malformed comments reject with private errors and unchanged saved bytes. Real package creation, extraction and installed create/read/update work outside the source checkout. Missing shared runtime rejects without changing bytes.

The initial hooks harness selected through the existing GM Notes section to an appended Unknown Lore section. The owner correctly rejected that overbroad expected range. This was a reviewer harness error, not a product defect. The corrected harness stops at the next actual visible level-two heading and verifies exact preservation of GM Notes. Only those hooks scenarios reran. Both traces and their source remain immutable evidence.

The 5,276-assertion suite independently exercises all four public fields in v1 and v2. Blank, whitespace-only and inline or multiline comment-only sources and destinations reject before create/update/upgrade persistence. Valid multiline comments retain complete public suffixes and private bytes. These observations support resolution of P-011 and P-012; this review does not inherit earlier verdicts. The older diagnostic defect proof was not rerun as acceptance. Parent-owned independent scalar smoke remains outside this child result.

## Lifecycle and limits

Standards and Spec ran concurrently in two fresh depth-two sessions in the source workspace. Titles were skill-contract-manifests-21-campaign-persistence · standards and · spec. Standards received the complete smell baseline. Spec received the complete canonical requirements. The code-review-axis/v1 wrapper is transport only, not a new code-review production declaration.

Both result transports passed schema, identity and hash validation. Both were acknowledged by their exact hashes. Their owned terminals were closed, the desktop listing was observed, and both registered process sets report shutdown confirmed. Main session run and operation: f4f55594-2320-4ea8-a5d9-459c4ab481e0. Main terminal identity was observed through hc get. The main reviewer remains open for parent acknowledgement and closure.

The read-only inspector recognizes review-start-0059 and the exact frozen source. Its generic unknown-ownership gate requires external liveness/approval evidence. The supplied authorized handoff and parent start retain that evidence; this child does not claim a new ownership transition or integration authorization. Unrelated missing historical roots and stale linked copies leave inventory incomplete. They do not establish integration compatibility. Preserve unrelated ticket24 and configuration work.

Known TypeScript/LSP prerequisites were not retried. Two installed worktree contract JSON paths advertised by its prose are absent; the installed receipt generator and writer remain authoritative and validate publication. This tooling documentation limitation does not change the campaign review scope. No static typecheck, live personal campaign, live GM conversation or visual proof is claimed. No service was launched. Temporary runnable harnesses, prompts and synthetic fixtures were removed after source and logs were retained. No source, tracker, projection, snapshot, merge or push was changed by this review.

## Evidence and verdict

Checksum-bound evidence is under artifacts/evidence/review-0060: source-evidence.json, axis-evidence.json, validation.json, command-smoke.json and hooks-smoke-corrected.json. Exact argv, cwd, exit status, stdout, stderr, harness source, source identities and shutdown observations are retained there. The receipt binds each file by SHA-256, byte count and media type. No helper-only acceptance is claimed.

SUCCESS for source 609b04badea598883fa7b5aab6292748c7161517, tree 6e70e07e52df1efd65616f7cbcfdc7aa92954260, against ce27d24c681f9e1fab94409ea30eb0fbaa52de85. Standards: zero findings. Spec: zero findings. Parent owns independent acceptance, acknowledgement, main closure, tracker metadata and review-complete-0061. No integration is authorized by this child result.
