# Review review-0017

## Verdict

FAILURE

## Scope

Timestamp: 2026-12-02T09:22:47.762Z.

Ticket: skill-contract-manifests-24-learning-records. Backend: local-markdown. Canonical ref: tracker/tickets/skill-contract-manifests-24-learning-records.md. Initiative: tracker/initiatives/skill-contract-manifests/index.md. Ticket remains claimed.

Source branch: feature/skill-contract-manifests-24-learning-records. Base branch: master.
Frozen source commit: e589d890c6a108e04a15a6c076a375826bf3afd6.
Frozen source tree: 64dbf00b35d5d93d0a9c8beda561ddf203f8246e.
review_base_commit: f3a98272d1457b8fde22912d2a600693b1b4eb21.

Full review: git diff f3a98272d1457b8fde22912d2a600693b1b4eb21...e589d890c6a108e04a15a6c076a375826bf3afd6. All 15 changed files are reviewed, not only the final fixes. Fix delta: git diff 18abf6d247f6919195120af440d0bc5c8c5a9606..e589d890c6a108e04a15a6c076a375826bf3afd6.

Changed scope:
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records. Both resolve to the same real Git common directory. Source HEAD and tree match the frozen identity; source status is clean. No source, tests, configuration, tracker, projections, commits or integration were changed.

## Standards

Standards: FAILURE — one blocking finding. Reviewed all 15 changed files and the 18abf6d2..e589d890 fix delta. Paths below are relative to mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/.

STD-03 — High — scripts/workspace.ts:103–112. [INFERENCE from static call-path inspection; runtime verification remains with parent.] contained() validates ownership using the lexical selected path, but accepts a resolved parent anywhere inside the workspace. With learning-records -> other-project/learning-records, append or upgrade accepts learning-records/0001-note.md. Shared safeUpgrade then canonicalizes its parent and writes the nested project's record; records.ts:81–83 accepts that absolute suffix. The final file can be regular and singly linked, so shared checks do not stop this. Creation already rejects this directory alias at workspace.ts:53, but mutation and conversion do not.

Standard: WORKSPACE-CONTRACTS.md, Commands: “Persisted records must use root MISSION.md, RESOURCES.md, GLOSSARY.md, or direct learning-records/NNNN-slug.md paths. Reject nested lookalikes before shared mutation or conversion.” Refusal and preservation also says shared persistence “rejects symlinks.” NO ADR: the listed ADR concerns Pi Ink, not workspace ownership.

Required change: reject aliased parent directories at the workspace boundary before shared mutation/conversion. Apply the existing creation restriction consistently. Add a regression for an in-workspace learning-records directory symlink.

Validation: in a temporary workspace, create a valid nested learning record, then run ln -s other-project/learning-records "$W/learning-records"; run "$TEACH_SKILL_ROOT/scripts/workspace.ts" append --workspace "$W" --record learning-records/0001-note.md --request "$REQUEST" and the corresponding selected-record upgrade. Require nonzero exits and exact target-byte preservation; retain successful direct-directory cases. Then run mise exec -- bun test "$TEACH_SKILL_ROOT/scripts/workspace.test.ts". This blocks because authorization for a direct workspace record can modify unrelated nested learning history.

Fix assessment: --no-lockfile is centralized in mq(); direct-child discovery filtering precedes filename validation and numbering. These address the stated caller-lock and nested-discovery concerns by inspection.

Nonblocking smells: none material. No builds, tests, formatters, or owning commands ran, as instructed.

### Parent runtime confirmation of STD-03

The static inference above is confirmed by actual owning commands on the frozen source. An isolated workspace had learning-records -> other-project/learning-records. The final target was a regular historical record at other-project/learning-records/0001-note.md. The selected path was learning-records/0001-note.md. Both upgrade and append exited 0 and reported changed=true. The upgrade inserted the current identity; the append added a supersession note. Both changed the unrelated nested target digest.

Exact argv, cwd, exit_code, source_commit and source_tree are in artifacts/evidence/review-0017/finding-std03-upgrade.log and finding-std03-append.log. Before/after digests are in finding-std03-bytes.json. Required behavior is refusal and byte equality for both commands. The decisive boundary is scripts/workspace.ts:105–110: the resolved parent can differ from the declared direct directory while remaining inside the workspace. This is a blocking High ownership violation, not a smell. No source fix was made.

## Spec

No blocking Spec findings. No nonblocking Spec findings.

Reviewed the full 15-file change against the complete canonical ticket `tracker/tickets/skill-contract-manifests-24-learning-records.md`, its initiative, and approved owner-request-7. Also reviewed the final fix delta from `18abf6d247f6919195120af440d0bc5c8c5a9606`.

The implementation addresses the four owned record boundaries. It declares production and acceptance separately, publishes owner definitions and upgrade procedures, and routes append, revision, and bulk conversion through the shared upgrade engine. The guidance keeps ordinary prose, HTML, and reusable assets outside these record contracts. Learning-record revisions are refused; mission changes require confirmation.

SPEC-02 is resolved in the reviewed source: `scripts/workspace.ts:115–119` filters discovery to direct learning-record children before filename validation and sequence allocation. Its regression covers nested valid, malformed, and high-number lookalikes, plus malformed direct records. The earlier historical-title correction remains present in `scripts/records.ts:110–123`; complete overlapping specialized shapes still produce ambiguous legacy detection.

Validation boundary: source and existing regression review only. I did not run tests, builds, formatters, or owning command scenarios, as instructed. The parent must bind its actual-command and suite evidence to this exact reviewed commit before the final verdict. This report does not assert runtime success.

## Prior finding disposition

STD-01: lexical nested lookalikes are now refused before shared conversion; source and actual nested refusal confirm this specific fix. STD-03 separately exposes an aliased-parent bypass. SPEC-01: historical titles remain accepted; the owning regression exercises historical and current reserved-word titles without rewriting them. STD-02: centralized --no-lockfile fixes caller-state writes and stale-lock interpretation; the six-test suite and actual current resume/creation/refusal checks confirm caller isolation. SPEC-02: direct-child discovery precedes validation and numbering. Actual creation allocated 0002 despite nested 9999 and malformed nested prose; malformed direct Markdown was refused.

Historical FAILURE verdicts were not reused. This FAILURE is bound only to e589d890c6a108e04a15a6c076a375826bf3afd6 and the independently confirmed STD-03 finding.

## Validation

Required checks each ran once on the frozen source after axis collection:

- mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts: exit 0; 6 pass, 0 fail, 62 assertions; 190.05 seconds.
- /home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach: exit 0. All declared definitions resolve.

Actual owning scenarios: creation of all four kinds from supported historical templates; current and historical resume; confirmed historical mission revision; historical learning supersession append; bulk conversion of all four kinds; current no-op conversion; unknown metadata, comments, learner choices and original learning explanation preservation; unchanged historical resume and current no-op bytes. Expected refusals exited 1 for unconfirmed mission mutation, lexical nested conversion, unsupported version conversion and malformed direct filename. Refused conversion/mutation targets retained their bytes. Existing stale caller mq.lock bytes remained unchanged.

The STD-03 probes deliberately succeeded with exit 0; this success demonstrates the authorization defect, not passing acceptance. Tests passing does not clear this finding. Full logs and source-bound argv/cwd/exit_code/commit/tree entries are in artifacts/evidence/review-0017/validation-results.json and individual logs. Temporary fixtures were removed. No unrelated full-repository checks ran.

## Contracts and integration checks

Affected contracts:
- teach-mission/v1
- teach-mission/v2
- teach-resources/v1
- teach-resources/v2
- teach-glossary/v1
- teach-glossary/v2
- teach-learning-record/v1
- teach-learning-record/v2
- skill-contract-manifest/v1
- shared safeUpgrade/bulkUpgrade owner adapter
- matt-pocock plugin/marketplace version coherence

Required later integration argv:
- ["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-24-learning-records/mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach"]
- ["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts"]

Produces and accepts are independent. Only v2 is produced; supported unversioned v1 and explicit current v2 are accepted. Explicit v1 labels are not historical inputs. Teach owns all four definitions and conversion behavior; the shared engine owns safeUpgrade/bulkUpgrade planning and persistence. Ordinary prose, HTML and opaque assets remain exempt.

## Coordination and cross-initiative hazards

Read canonical context map, engineering context, domain guidance, ADR index, full ticket and initiative, implementation-0002, review-0005, fix-0008, review-0011, fix-0014, fix-complete-0015, prior immutable reviews and latest draft. Only the indexed Pi Ink ADR exists and is unrelated to teach ownership. Cyberpunk/Cyberwise stays retired.

Fresh coordination reports no hard blockers. Inventory remains incomplete for stale linked ticket copies and malformed historical Pi goals; they were preserved. The generic inspector classifies the active parent start as retry/unknown ownership. This is the authorized fresh child of review-start-0016, not a new takeover or a duplicate phase. The handoff records verified parent ownership and prior fixer shutdown.

Base advancement includes ticket21 campaign integration and separate tracker/workflow metadata. Do not interpret base-only files as source deletions. Later integration must combine this exact reviewed source with the then-current base and preserve other marketplace entries. Marketplace overlap is with different bundle entries. Shared contract owner changes remain outside this review. Uncommitted tracker squash/direct settings were untouched. No integration lock or reservation was acquired.

## Independent sessions and shutdown

Standards fresh run: 3bf58eee-a738-4e39-82c8-69a9d409ee0c. Spec fresh run: 1de02123-7a5c-4757-8391-7a4ca3cca3e3. Both ran concurrently in the existing source workspace. They reviewed read-only and delivered separate prose reports through assigned transport slots. Neither ran the owning suite or CLI scenarios. Both result envelopes were verified and acknowledged.

Both child terminals were killed and removed. Resource reports confirm all recorded processes stopped, including both Standards processes. No owned service remains. Desktop observations retain the shown Dotfiles space and its selected OMP tab, and the review tab remains selected in the source workspace. Both axis tabs are absent.

## Axis totals

Standards: 1 blocking finding, STD-03 (High). Spec: 0 findings. No merging or reranking across axes.

## Next step

The parent must record review completion and route the current FAILURE to a fresh fixer. Reject aliased learning-record parent directories consistently before mutation and conversion, then request a fresh source-bound review. Do not integrate this source.

