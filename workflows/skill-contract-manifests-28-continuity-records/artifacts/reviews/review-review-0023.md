# Independent full source review

## Verdict

FAILURE

## Frozen scope

Ticket: tracker/tickets/skill-contract-manifests-28-continuity-records.md (local-markdown).
Source branch: resolution/skill-contract-manifests-28-continuity-records-final-launch. Base branch: master.
Commit: 8d35c7bf11693d09f5063089bae01ac58a3b3cd6. Tree: 6596bb06ae6fcf9ff8e6788768c49bed26214978.
review_base_commit: b53515fd32ab0fab48594a9cb820e66ca21624a0.
Timestamp: 2026-12-04T15:26:39.654Z.

The three-dot diff is empty. This review covers the full original owner implementation and all fixes, not only the empty diff. The reviewed owner includes scripts/router.ts, scripts/records.test.ts, contracts.json, all three JSON schemas, SKILL.md, both guidance references, and all five examples. Metadata review covers marketplace.json and writing/.claude-plugin/plugin.json; both preserve writing 0.1.15.

Affected contracts: continuity-review/v1, promise-reveal-record/v1, continuity-approved-change/v1, skill-contract-manifest/v1. The owner defines only its three continuity records. Story, character and workspace owners retain their formats and source writes.

## Provenance and original coverage

Read the canonical ticket, initiative, context map, engineering context, domain configuration and ADR index. No relevant continuity ADR is listed; the Pi Ink ADR is unrelated. Verified owner-request-11 and original request index 24 against SHA-256 0e884e1462725776b786c6e486de0bc0d949bab2e49e3e3618ca7be5a57869ae. Read the original owner guidance at source-bound commit 32f03b1de98d9a5de018ab21106e22fbc6395c65. Severity, evidence, decision owner, approval routing and promise knowledge are actual pre-existing consumers, not invented shared formats.

All six criteria were checked. Review/promise/approval structures, independent produced/accepted declarations, public definition resolution, chronology/evidence/raw-byte preservation and owner authority boundaries are present. No historical structured input or conversion is declared. Ordinary Markdown and opaque assets remain exempt. Guidance and regression launches remain incomplete because they omit the dependency mode required by the router.

## Standards

One documented-guidance violation remains. references/records.md tells consumers to bypass the installed executable's dependency policy with bare Bun. The router shebang explicitly selects --install=fallback, while its imports use version-qualified package names. Bun's default dependency resolution in the supplied existing dependency tree cannot resolve ajv@8.17.1. This failure is the supplied user observation; I did not rerun it. The documented route therefore contradicts the working installed entrypoint. I independently ran the fallback reader successfully from /tmp and resolved all three manifest definitions through the public validator. The subprocess launchers in records.test.ts also discard the entrypoint's fallback policy. Update the guidance and test child launches together. No additional actionable baseline smell found. Ownership, explicit identity rejection, evidence-family selection, exclusive creation, approval attestation, raw-byte preservation, examples, and all three schemas received source review. Both writing release metadata entries remain 0.1.15.

## Spec

The original acceptance remains incomplete because the documented owner commands bypass the dependency-resolution mode in the executable entrypoint. The supplied user observation establishes that the documented read fails with the existing dependency tree. Source inspection identifies the cause without repeating that failure. The other owner boundaries match the requested scope: separate produced and accepted declarations, owner-local schemas, immutable byte-preserving output, checksum evidence, explicit caller approval attestation, retained verdicts, and prose exemptions. No historical structured input or upgrade is declared. Independent inspection found no additional substantiated Spec defect.

## Full findings

### Standards-1 — medium

NO ADR: No applicable ADR. Standards: writing-for-agents, Pruning (environment-derived documentation must not become a stale cache); initiative skill-contract-manifests, Authoring guidance and adoption and Testing Decisions (owning guidance and actual command integration).

File: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper/references/records.md:11.

The documented bare-Bun commands bypass router.ts:1, which selects --install=fallback for the version-qualified imports at lines 3-4. The supplied existing-dependency-tree observation establishes that the documented read fails before validation. records.test.ts:13,44,62 likewise invoke process.execPath without the entrypoint's fallback flag. This is a guidance/executable consistency defect, not an enforced formatting issue.

Required change: Document the absolute installed executable with its shebang, or explicitly include --install=fallback in the supported Bun invocation. Preserve the same dependency-resolution policy in test subprocesses. Keep source dependency directories unchanged.

Validation: From the existing checkout dependency state, run the corrected documented read and owning record commands. Run the owner regression tests with corrected child launches. Verify successful reads and exact preserved bytes without installing dependencies into the source tree. The lead owns these full acceptance scenarios.

### SPEC-1 — high

NO ADR: No relevant ADR applies.

File: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper/references/records.md:11.

The ticket requires: 'Update the owning guidance and examples with the delivered behaviour' and 'Use actual owning commands, not helper tests alone.' Guidance uses `mise exec -- bun scripts/router.ts`, which bypasses the `--install=fallback` shebang. The router imports `ajv@8.17.1` and `yaml@2.8.1`. The supplied user observation confirms the documented read cannot resolve Ajv with the existing dependency tree, while fallback succeeds. Thus the documented current-record workflow does not run in the stated environment.

Required change: Document the executable entrypoint or include `--install=fallback` consistently in owner command examples. Preserve the existing dependency tree and writing release version 0.1.15.

Validation: From an unrelated fixture workspace with the existing dependency tree, execute each corrected documented command. Verify exact read bytes, evidence-checked record creation, approval refusal and successful approved-change recording. Do not remove node_modules to make the check pass.


The axes retain separate findings for the same launch defect. Standards: one medium finding. Spec: one high finding. Neither prior SUCCESS nor successful fallback diagnostics clear this failure.

## Actual verification

| Check | Result |
|---|---|
| Exact supplied bun test records.test.ts | Exit 1; 0 pass / 3 fail |
| Exact supplied bare-Bun read review.json | Exit 1; cannot resolve ajv@8.17.1 |
| Exact supplied bare-Bun read promise.json | Exit 1; cannot resolve ajv@8.17.1 |
| Exact supplied bare-Bun read approved-change.json | Exit 1; cannot resolve ajv@8.17.1 |
| Public manifest validate and resolve all three families | Exit 0 for all four operations |
| Explicit-fallback current reads | Exit 0; exact original bytes |
| Explicit-fallback review and promise recording | Exit 0; suggestions preserve story bytes |
| Explicit-fallback authorised change | Exit 0; source-owner correction recorded; old FAIL verdict and bytes unchanged |
| Missing/future identity, alias, false PASS, stale and foreign-family evidence | Exit 1; no output and draft bytes unchanged |
| Conversion, upgrade and existing-output overwrite | Exit 1; prior record bytes unchanged |
| Missing and mismatched caller authority | Exit 1 |

All exact required checks ran before fallback diagnostics. The ignored empty node_modules directory remained present and empty. No dependency directory was installed into, renamed or removed. Explicit fallback is diagnostic evidence only, not a substitute for the failing documented launch. Direct file execution also returned EACCES because router.ts has mode 0644; therefore a fix should use an explicit supported Bun command unless executable installation is addressed.

The semantic fixture review identified Ava's death on 2040-01-01 and unexplained speech on 2040-01-02 as a critical chronology conflict. The approved correction identifies the appearance as a recording without changing dates or unrelated prose. The source owner updated the isolated fixture before record-change. The post-change semantic review passes. Reader knowledge and character knowledge remain separate; the visitor must act without Ava. No real story or personal data changed.

Full argv, exit, stdout/stderr, fixture snapshots and semantic decisions are in checksum-bound evidence files under artifacts/evidence/review-0023. Temporary fixtures were removed.

## Independence and cleanup

Standards run: e26592fd-8e29-404c-9819-9148ae560886. Spec run: 7f57b517-0c91-4f2d-aecf-f8f29c28484d. Both are fresh depth-2 sessions launched in parallel with non-focusing tabs in the existing source workspace. There were no failed launches. Native completion arrived for both. Their assigned transport schema, run/operation binding, payload hash, axis and frozen source identities were verified before acknowledgement. Both owned axis tabs were closed with scoped hc kill and hc rm. Shutdown observations are retained separately.

Source was clean and exact at entry and exit. Both checkouts resolve to the same real Git common directory. No source, tests, configuration, tracker, projection or generated output changed. The parent's base configuration edit remains outside this review.

## Limits and next action

No build, typecheck or LSP check was run; this review does not claim them. The runtime tests failed at consumer launch. No supported historical structured input exists to exercise. The review inspector reported completed-ticket finish reconciliation and unknown parent ownership; this child did not take over or run finish. The explicit assigned review-start-0022 and parent handoff authorize this result only. Parent owns recovery, source fixes, new frozen review, phase completion, publication and tracker updates.

Correct the documented and regression subprocess dependency mode. Preserve node_modules and writing 0.1.15. Obtain a new independent review of the corrected exact source.
