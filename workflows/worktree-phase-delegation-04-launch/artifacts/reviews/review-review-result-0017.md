---
description: Frozen-source Standards and Spec review
title: Independent verified worker launch review
type: Report
---

# Independent review: worktree-phase-delegation-04-launch

## Verdict

SUCCESS. Standards: no blocking findings. Spec: no blocking findings. No new optional finding. The prior duplication smell remains optional and out of scope. This verdict applies only to the frozen source below.

## Frozen source and scope

Timestamp: 2026-12-14T03:42:38.286Z
Ticket: tracker/tickets/worktree-phase-delegation-04-launch.md
Initiative: tracker/initiatives/worktree-phase-delegation/index.md
Source: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch
Branch: feature/worktree-phase-delegation-04-launch
Base branch: master
Frozen source commit: cd35b2553c03355dd82887264d9d081e6a1f1ec9
Frozen source tree: 7754568f71cce8381d4472f9970edaa39299a01b
Review base commit: e0f24c97b35951e7b180705893a526d762773d88
Full diff: git diff e0f24c97b35951e7b180705893a526d762773d88...cd35b2553c03355dd82887264d9d081e6a1f1ec9
Latest fix delta: git diff 6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507..cd35b2553c03355dd82887264d9d081e6a1f1ec9

Scope includes muxer-subagents, the bundle-owned schema-validator.ts, skill-contracts/scripts/contracts.ts, extensions/model-runtime/omp.ts, and both plugin version manifests. Reviewed the canonical ticket and initiative, context map, context glossary, domain guidance, ADR index, affected skill contracts and runtime references. The only indexed ADR concerns Pi Ink cleanup and does not apply.

## Standards

Standards: PASS. No blocking documented-standard breaches found.

Reviewed the full e0f24c97...cd35b255 change, including the latest loader and atomic-publication fixes. Read CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, and the ADR index. No listed ADR applies to this implementation.

Hard findings: none.

The implementation follows muxer-subagents/SKILL.md ownership rules: agent modules own native arguments; spawn owns allocation and delivery; compatibility and model preflight precede resource allocation. The shared Ajv entry uses the bundle's declared dependency. Both muxer records and skill-contracts use that entry. No manual alias or resolver bypass appears in the retained native proof.

The selection writer publishes complete temporary bytes through an exclusive hard link. Existing final records cannot be replaced. Readers propagate malformed records and filesystem failures instead of treating them as missing. Prompt cleanup retains selection and check records. The manifest declares both new record families and retains historical readers, consistent with skill-contracts' immutable-history rules.

Reviewed OMP journal replay and Pi model_select consumers. The retained native OMP proof uses the supported raw extension loader and records revision 1-to-3 after A-to-B-to-A, sticky rejection, and an unchanged prior effect.

Optional smells: none newly raised; the previously identified duplication remains outside this review's blocking scope.

Validation: static review and inspection of retained fix-result-0014 source, resolver output, validation manifest, and native result. I did not rerun tests or execute a repro. Parent-owned focused checks remain separate. Pi's retained launch tests use a native-API fixture, not a real Pi loader proof.

## Spec

Spec verdict: PASS. No blocking findings.

Scope: worktree-phase-delegation-04-launch; reviewed e0f24c97...cd35b2553c03355dd82887264d9d081e6a1f1ec9 against the canonical publication-checkout ticket and initiative. Phase dispatch remains a later-ticket non-goal. No applicable ADR.

Hard findings: None. Preflight runs before run/pane allocation. It checks live caller evidence, exact identities, capability versions, native resolution, and cross-agent inheritance. OMP and Pi receive native arguments and explicit worker extensions. Unsupported guarded hosts fail explicitly. Herdr preserves separate outer and agent delimiters. Existing placement, focus, quoting, and completion routes remain intact.

The startup gate withholds the phase handoff until fresh worker verification and parent release. Later boundaries reject changed revisions and preserve earlier effects. Selection and check evidence survive prompt cleanup. Historical readers preserve prior bytes.

Prior SPEC-01 is closed: records.ts and its skill-contracts dependency now share schema-validator.ts, which loads the declared bundle-local CommonJS Ajv entry. Pi reaches the same validator through its worker gate. The retained native OMP proof loads the exact raw worker extension without resolver aliases.

Prior SPEC-02 is closed: publishFile writes complete temporary bytes, then links them exclusively into the final name. The publication tests exercise paused writes, concurrent producers, interruption, corrupt retained records, and both handshake stages.

The OMP journal guard remains intact. ompContext consumes explicit model_change entries; LiveRuntime replays each observation before reading the current model. The native proof records A-to-B-to-A revision 1-to-3, sticky rejection, and exactly one preserved effect.

Validation: independent source and consumer inspection; examined fix-result-0014 native harness/results and validation.json. Those retained results report 193 passing focused tests, zero failures, native OMP success, and contract validation/resolution success. I did not rerun tests or the parent-owned native harness. Pi evidence is fixture-based, not a native-host proof.

Optional smell: None raised on the Spec axis.

## Independent integration validation

The assigned reviewer ran fresh checks against the frozen source without source, dependency, test, configuration or tracker changes. The two axis workers performed separate source reviews. Their retained-proof limits above describe their own checks. The additional native Pi loader check below closes that loader coverage gap.

- Required selection checks: 26 tests passed, 281 assertions.
- Direct consumers: 200 tests passed, 693 assertions across spawn, Tern, session context, records, runtime, launch, wait, OMP completion, resources, contract readers and contract upgrades.
- Additional production-writer checks: 2 tests passed, 28 assertions. Both changed and failed stages preserve the winner's exact bytes under competing first publications. Duplicate writes return EEXIST. Injected link EIO and partial write ENOSPC leave no final file or temporary file. Corrupt retained JSON still throws SyntaxError and cannot be replaced.
- Total: 228 tests passed; 0 failed; 1,002 assertions across 14 focused files. No whole repository suite or build ran.
- Fresh native OMP 19.4.9 proof passed. The actual loader loaded the exact raw path returned by workerExtension. Standard initializeExtensions ran session_start. The worker published a distinct session and activation. releaseWorker live-probed that activation before publishing release. The registered before-agent hook returned the withheld handoff once and removed phase.txt. The registered tool hook allowed one file effect, then blocked twice after real session.setModel calls changed A-to-B-to-A. Revision advanced 1-to-3; the file retained bytes "1". The observed provider request count was zero.
- Fresh native Pi 0.83.0 loader proof passed through its installed loadExtensions implementation. The exact raw worker-pi.ts graph loaded and registered session_start, model_select, before_agent_start, tool_call and session_shutdown. This check establishes loader compatibility and registration, not a provider-backed Pi session. Focused fixtures exercise the Pi callbacks and handshake.
- The muxer manifest and all declared definitions validated. Historical readers and shared contract-reader tests passed without changing retained bytes.

See [validation commands](../evidence/review-result-0017/validation.json), [selection log](../evidence/review-result-0017/selection-tests.log), [consumer log](../evidence/review-result-0017/consumer-tests.log), [extra publication log](../evidence/review-result-0017/publication-extra.log), [native OMP result](../evidence/review-result-0017/native-result-2.json) and [native Pi result](../evidence/review-result-0017/pi-loader.json).

The first combined check tool deadline expired after both test groups had printed passing results. It did not establish a native result. The separate native command above exited zero and produced the checked passing result. LSP references failed initialization because the server could not find a valid TypeScript installation. No clean diagnostics or typecheck claim is made.

## Prior blockers and producer/consumer hazards

STD-01 and SPEC-01 are closed for this source. schema-validator.ts resolves the bundle's declared CommonJS Ajv entry. records.ts and the imported skill-contracts reader share that module. The native OMP loader proof uses no bundle, manual alias, global dependency link or custom resolver. Dependencies were already installed by the documented frozen-lockfile setup. The fresh Pi loader also reaches the same entry successfully. A missing normal dependency installation is a setup prerequisite, not an unsupported module-specifier defect.

STD-02 and SPEC-02 are closed for this source. publishFile finishes and closes same-directory temporary bytes before link publishes the final name. link excludes competing destinations. Successful and rejected writes remove their temporary files. The production readers remain strict. The required tests execute delayed partial writes for startup, release and selection, concurrent first publication, duplicate preservation, interruption and retained corruption. The extra checks execute changed/failed stage and filesystem-error paths. No blanket parse retry was added.

Prior SPEC-1 remains fixed: the OMP journal cursor replays explicit selections before current-model sampling. The fresh native proof observes A-to-B-to-A. Prior INTEGRATION-1 remains fixed: fixture output and commands publish complete temporary files before rename. Passing fixtures cover empty content and duplicate fixture publication.

Typed preflight rejects invalid input before allocation. OMP/Pi fixtures exercise all five muxer routes, native aliases, provider and model quotes, separate Herdr delimiters, placement, bootstrap withholding, mismatch, changed-model recovery and retained selection evidence. Generic Claude/Codex/Zot argument translation remains separate from unsupported guarded-launch capabilities. Cross-agent inheritance is rejected explicitly. Phase dispatch wiring remains the later ticket's non-goal.

Hard-link publication requires a filesystem that supports same-directory hard links. Filesystem errors propagate rather than authorizing work. An abrupt process death can leave an unlinked private temporary file; the final path remains absent or complete. The checks inject write/link failures, not a power loss. No claim covers invisible provider-internal routing or a model transition that the host never exposes.

## Resources and publication boundary

Both fresh nested reviewer results passed result-delivery identity/hash validation and received acknowledgements. Their owned panes closed normally. Resource observations confirm shutdown for both runs. Native proof commands exited; no long-lived service was started. Parent owns this review worker's pane closure, tracker comment, projections and review completion. No source, tracker or projection edits; no merge or push.

Standards: 0 blocking findings; no worst issue. Spec: 0 blocking findings; no worst issue.

