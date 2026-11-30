# Independent formal review — attempt 5

Verdict: **SUCCESS**. Standards: no findings. Spec: no findings.

## Review identity

| Field | Value |
| --- | --- |
| Ticket | tracker/tickets/skill-contract-manifests-17-report-generation.md |
| Initiative | tracker/initiatives/skill-contract-manifests/index.md |
| Source branch | resolve/skill-contract-manifests-17-report-generation-finish |
| Base branch | master |
| Frozen source commit | f121d2374083f0ed151c336196e68510962fcc5d |
| Frozen source tree | 1da8e5968953c6e773b1bff602b4297975cbf17c |
| Review base commit | 75815dbce71a511c874d9f8bd735dd7c20a714bc |
| Timestamp | 2026-11-30T08:57:39.914386Z |
| Source checkout | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/resolve-skill-contract-manifests-17-report-generation-finish |
| Publication checkout | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles |
| Reviewer session | herdr-app:t2x5 |
| Reviewer run and operation | 7cc7ef8b-6ef8-4528-a993-50e93482d8f4 |
| Parent receipt | review-start-0028 |

Full diff: `git diff 75815dbce71a511c874d9f8bd735dd7c20a714bc...f121d2374083f0ed151c336196e68510962fcc5d`.
Latest correction diff: `git diff d56840e47ce9aa93d40558777fcd1b639745f22b..f121d2374083f0ed151c336196e68510962fcc5d`.
Reviewed all originating implementation and corrections: f1ad37f1, 2d72b100, d56840e4, 0571e7c4 and merge f121d237. No earlier agent session was resumed or reused.

## Scope and integration candidate

Changed scope:
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`

Affected contracts: html-evidence-report/v1, collect-evidence/v1, collect-evidence/v2, collect-feedback/v1, collect-feedback/v2, portable report v1 assets.

The baseline diff has ten files. Base-only workflow records are excluded. The candidate has parents 0571e7c4 and 492ad060. The report directory equals 0571e7c4 exactly. The four immutable v1 assets have no changes in the originating diff. Both generated developer plugin versions are **0.2.90**. The handoff says 0.2.89; that narrative is inaccurate. The actual paired 0.2.90 values are coherent, and do not change report contract identity. No finding is required for this provenance note.

Read the canonical ticket and complete parent specification, CONTEXT-MAP.md, CONTEXT.md and docs/adr/index.md. No report ADR applies. The only indexed ADR concerns unrelated Pi Ink cleanup. Prior review artifacts and SUCCESS receipt are historical evidence only; neither supplies this verdict. Latest fix-0020, fix-complete-0021 and its immutable draft remain durable correction inputs.

## Standards

No actionable documented-standard violations or baseline code-smell findings. Reviewed the complete baseline-to-frozen-commit implementation, not only the latest fix. The manifest keeps produced and accepted contracts separate, references external owners, and declares no conversions. The generator metadata, owned definition, markup guidance and validator use the same report identity. Static inspection confirms decoded attribute handling, rejection of unsupported resource constructs, and reuse of portability-validated files for image dimensions. Historical validation does not write reports. The diff changes no immutable v1 asset files. Existing evidence consumers continue to delegate to their owners. No relevant ADR applies. Both generated developer plugin versions are 0.2.90; the handoff claim of 0.2.89 is a provenance mismatch, not a source defect. Verification was static only, as requested. No tests, builds, lint, formatting, source edits or tracker writes were performed.

Standards result: **SUCCESS**, zero findings. No hard documented-standard violation or actionable smell was found. Heuristics remain judgement calls; repository rules override them. ADR: **NO ADR**.

## Spec

No blocking spec findings. Reviewed the complete originating change and corrections against ticket skill-contract-manifests-17-report-generation and its parent initiative. The owned HTML identity, template, markup guidance, manifest and validator agree. Evidence and feedback definitions remain externally owned; production and acceptance are separate. The unversioned v1-asset reader remains read-only. Unsupported explicit identities and resource constructs reject. Local URL processing decodes HTML attributes, removes query/fragment, then percent-decodes once; screenshot dimensions use the same portability-validated file. Ordinary prose and opaque images remain exempt. No conversion is declared or required. The diff leaves immutable v1 assets unchanged. Static inspection covered public-command regression cases for current and historical reports, relocation, unchanged package bytes and rejection paths. No tests, builds, lint, formatting or runtime scenarios were run, as instructed; this verdict does not certify execution. No relevant ADR applies. Provenance note: both generated developer plugin versions are 0.2.90, not the handoff's 0.2.89; the paired version change is not a blocker.

Spec result: **SUCCESS**, zero findings. No additional migration API is required. No conversion path is declared. Historical acceptance does not imply production or conversion support. ADR: **NO ADR**.

## Prior finding dispositions

| Prior IDs | Current disposition | Independent current evidence |
| --- | --- | --- |
| ST1 / SP1 | Resolved | Unsupported alternate browser resource constructs reject at validate-report.ts:68-75,98. The final scoped suite covers remote, missing and escaping resources. A new local srcset command case rejects without writes. External citations still pass. |
| ST2 / SP2 | Resolved | Attribute decoding occurs before metadata, root identity, refresh and resource policy at lines 30-39,55-88. The final suite covers encoded refresh and explicit metadata variants. A current owning-command case accepts supported encoded identity and an encoded HTTPS citation without writes. |
| ST3 / SP3 | Resolved | Lines 100-116 retain the once-decoded, portability-validated file. Lines 163-180 reuse it for image lookup and dimensions. Current and historical reports accept encoded screenshot paths after relocation; every matching wrong-dimension case rejects with the real 1x1 diagnostic. |

All six prior blockers are resolved on this frozen source. Prior FAILURE and SUCCESS records keep their original source-bound meaning. No historical artifact was rewritten.

## Verification

Both static axes completed before the final checks ran. No tests, source files or generated plugin files were edited.

Required integration command:

```sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test
```

Observed: **65 pass, 0 fail, 289 assertions, two files**.

Public contract operations from `/tmp` passed `validate --skill <source-writing-reports>` and `resolve --skill <source-writing-reports> --contract html-evidence-report/v1` through the installed skill-contracts router. All five authoritative definitions resolve. Produced and accepted sets remain separate; upgrades is empty.

The throwaway driver invoked actual `new-report.ts`, `validate-report.ts` and `report-cli.ts` commands. It generated a template, completed it with real 1x1 fixture PNG files and companion prose, moved the package and deleted its original. Each validation/rejection compared complete sorted file SHA-256 inventories. All inventories were unchanged.

```sh
mise exec -- bun /tmp/attempt5-smoke.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/resolve-skill-contract-manifests-17-report-generation-finish
```

The driver exited 0. It checked 26 post-generation scenarios:

| Scenario | Observed outcome |
| --- | --- |
| Relocated current and unversioned historical reports | Both accepted |
| Encoded filename, leading ./, query, fragment and HTML entities | Both readers accepted |
| Literal percent filenames | One percent decode; accepted |
| Encoded question/hash filename characters | Correct local file accepted |
| Wrong dimensions for each URL form, both readers | All rejected; actual 1x1 size reported |
| Encoded identity and external HTTPS citation | Accepted |
| Local alternate srcset | Rejected as unsupported |
| Encoded traversal | Rejected |
| Internal symlink | Rejected |
| Unknown explicit report identity | Rejected |
| CLI validate --upgrade | Rejected before writes |
| Direct validator | Accepted |
| Generator into existing package | Refused overwrite; package unchanged |

The final suite also covers prior entity-policy and unsafe-path regressions. Known old-source failures were not rerun against old source. These are current-source correction checks, not confirmation probes of old observations. Temporary packages were removed by finally; the driver is removed after evidence capture.

## Interface hazards and limits

- Keep HTML attribute decoding before pathname processing. Strip query/fragment before one percent decode. Reuse the validated file for dimensions.
- Preserve the external evidence/feedback owner boundary. Their exported HTML is not the owned report template format.
- No automatic mutation or conversion is introduced. Ordinary prose and opaque images remain exempt.
- Plugin versions overlap isolated streams. This review covers exact candidate f121d237 only. The parent must recompute integration against current master; it must not substitute a later source commit without review.
- No browser rendering or application acceptance proof is claimed. Fixture pixels exercise file lookup and image dimensions, not application UI.
- The publication checkout's unrelated website/browser-evidence work was not changed. No tracker/projection updates, commits, merge or push occurred.

## Independent axes and resource closure

Standards ran in fresh depth2 run b056f640-d94a-462a-8352-ed533593d279. Spec ran in fresh depth2 run cde647fc-00e2-4fa2-83b9-6a4027a384bb. They received the full baseline, frozen source, specification and safety scope. Standards received the complete smell baseline. Both returned independently typed review-axis/v1 SUCCESS results with empty findings.

Both result-delivery read operations verified schema, run, operation and payload hash before acknowledgement. Standards SHA-256: `9476e86a66f6a65eb710d9c9023855d6907f546c8e688cde0bfbf057f748e692`. Spec SHA-256: `b208e25a6cd3dc940d323c8a0406ab08bbd783065ffae8c902f4a5657ca97c1b`. Normal hc kill/rm closed each owned pane. Desktop inspection confirmed both tabs absent and preserved the source space and reviewer tab.

Resource observations before closure showed live owned processes. After normal closure, Standards process 3033748, boot 5991de78-8389-4819-a4c0-3afc5e717e55, start ticks 11784587 was stopped at 08:55:03.496Z. Spec processes 3033668 (11784584) and 3039759 (11798834), same boot, were stopped at 08:56:29.264Z. Both shutdown states are confirmed. No additional process signal was sent. cleanup_pending: false.

Standards: **0 findings**. Spec: **0 findings**. Verdict: **SUCCESS**.
