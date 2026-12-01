# Godot preference contract review — attempt 3

## Verdict

SUCCESS. No blocking findings. Standards: one non-blocking P3 judgment. Spec: zero findings. This verdict covers frozen source only, not merge-candidate acceptance. No source changes were made.

## Frozen scope

- **Ticket:** tracker/tickets/skill-contract-manifests-19-godot-preferences.md
- **Initiative:** tracker/initiatives/skill-contract-manifests/index.md
- **Source commit:** 662d61fec22157eb87a76fc8474291799872a69d
- **Source tree:** 7b8c08a168d9cf2d6063522019a698b0590acbf0
- **review_base_commit:** abfde79f94df05e518876a67aa350a84d0a5c91d
- **Source branch:** feature/skill-contract-manifests-19-godot-preferences
- **Base branch:** master
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles
- **Timestamp:** 2026-12-01T02:51:18.200Z

Diff command: `git diff abfde79f94df05e518876a67aa350a84d0a5c91d...662d61fec22157eb87a76fc8474291799872a69d`.

Complete source commits: e286b535992582b448654b4c5975f6660f81f463 implementation; 36ff88f60b83ac32a0255a494abbead76e38cded SPEC-1; 718bd1df693d564556b37c13cbb68b8bcf439a44 SPEC-2; 662d61fec22157eb87a76fc8474291799872a69d SPEC-3.

### changed_scope

- **Path:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor
- **Path:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-brainstorming
- **Path:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project
- **Path:** mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- **Path:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

### affected_contracts

- **Contract:** godot-project-preferences/v1
- **Contract:** godot-project-preferences-legacy/v1
- **Contract:** skill-contract-manifest/v1
- **Contract:** personal preference path normalization and hash collision identity
- **Contract:** mentor/brainstorming preference writes and shell project reads
- **Contract:** developer plugin generated version metadata

The complete diff changes 16 files. Developer plugin and marketplace metadata both advance from 0.2.86 to 0.2.90.

## Standards

Reviewed the complete 16-file diff from abfde79f94df05e518876a67aa350a84d0a5c91d, including all four commits. No hard documented-standard violation found. One non-blocking baseline judgment follows. NO ADR: the ADR index contains only the unrelated Pi Ink cleanup decision. Applied AGENTS.md, CONTEXT-MAP.md, CONTEXT.md, domain guidance, owner preference guidance, and initiative contract decisions. Builds, lint, tests, and formatters were not run, as instructed. This is a source review, not runtime proof.

### STANDARDS-1 — P3 — Non-blocking possible Duplicated Code

**NO ADR:** No Godot ADR exists. This is a baseline smell judgment, not a documented-standard breach.

**Standard:** Code-review smell baseline: ‘Duplicated Code — the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.’

**Location:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts:47; related location: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/state.ts:7-12,66-70.

**Hunk:** `else if (argument && !["mode", "level", "language", "section_offer"].includes(argument))`.

**Defect:** Possible Duplicated Code: field-read validation repeats the preference field registry already owned by state.ts. A future field addition can pass record and patch validation but fail field reads if this second list is missed. This is a maintainability judgment, not a current contract failure.

**Required change for this recommendation:** Import the existing fields registry and use Object.hasOwn(fields, argument) for field-read validation. Keep the current error message. Add parameterized field-read coverage for the supported fields.

**Exact validation command:** Run from /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-19-godot-preferences:

~~~sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.test.ts
~~~

## Spec

Spec verdict: PASS. No actionable specification findings.

Reviewed the complete abfde79f94df05e518876a67aa350a84d0a5c91d...662d61fec22157eb87a76fc8474291799872a69d change, including all four commits, against the canonical ticket /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/tracker/tickets/skill-contract-manifests-19-godot-preferences.md, its initiative, approved Godot owner assessment, and owning guidance.

Static inspection covers lexical canonical identity and storage keys; collision rejection; personal-storage containment for owner-command writes; preservation of unrelated metadata; declared legacy conversion before authorized mutation; explicit legacy-tag and unknown-identity rejection; independent production/acceptance declarations; shared owner references; and shell integration. The TypeScript hook remains unchanged, as required by the restoration scope boundary.

NO ADR: the ADR index contains no Godot decision. The ticket, initiative decisions, and owner contract supply the applicable requirements.

Validation: read-only source, diff, manifest, guidance, and fixture inspection only. No build, lint, test, formatter, or runtime scenario was executed, as requested. Runtime acceptance and public manifest-validator execution remain with the parent. No source or workflow records were changed.

## Prior finding resolution

| Finding | Current independent execution | Assessment |
| --- | --- | --- |
| SPEC-1: unstable normalization and unreadable persistence | Owner merge and read succeed for /tmp/../c/game, C:/game, and c:\game\; stored project is C:/game | Resolved. Current creation validates before opening the destination. |
| SPEC-2: explicit legacy identifier accepted | Tagged legacy reads and merges both exit 1; exact source bytes remain unchanged | Resolved. Both supported untagged historical shapes still read and merge. |
| SPEC-3: repository containment | Unchanged review-0011/spec3-probe.ts exits 0; direct repository HOME and symlinked-state merges reject and create no preference file | Resolved. The suite also verifies external HOME success and unrelated metadata preservation. |

Prior failures remain established history. This attempt proves current behavior and does not rewrite prior artifacts. Read implementation-0002, start-complete-0003, review-0005, review-complete-0006, fix-0008, fix-complete-0009, review-0011, review-complete-0012, fix-0014, fix-complete-0015, and the latest fix snapshot. Verified checksum bindings for their retained outputs; results reside in retained-provenance.json.

## Actual validation

| Check | Observed result |
| --- | --- |
| Required mise exec -- bun test preferences.test.ts | 10 pass, zero fail, 85 assertions; final run after both axis reports |
| Required bash -n session_start.sh | Exit 0; final run after both axis reports |
| Required unchanged SPEC-3 probe | Exit 0; both forbidden writes reject without creating state |
| Public manifest validate | Mentor, brainstorming, and project all exit 0 |
| Public manifest resolve | Current and historical contracts for all three skills exit 0; all reference mentor definitions |
| Current owner read and authorized merge | Read preserves exact bytes; merge preserves complete unrelated nested metadata and preferences |
| Both supported historical shapes | Mentor and refusal reads preserve exact bytes; authorized merges produce current identity and retain metadata |
| Unsupported states | Unknown v99, null identity, schema-field identity, explicit legacy tag, invalid field, projectless refusal, and collision reject read and merge; bytes remain identical |
| Immutable current state | Read succeeds; merge rejects and preserves bytes |
| Fresh refusal then activation | Owner creates personal state and preserves refusal while adding selected teaching preferences |
| Actual shell consumer | Current and historical mentor states emit mentor card; declined states suppress the offer; refusal-only historical state emits no mentor card; all preserve bytes |
| Legitimate external HOME / non-Git project | Actual current and historical owner reads and merges succeed in isolated sibling HOME outside the non-Git project |
| Physical containment | Direct repository HOME, symlinked state, and selected-project storage reject; external HOME works in the owner regression suite |

commands.json retains 48 complete command records with argv, absolute cwd, exit code, source commit/tree, stdout, stderr, and fake-HOME environment where used. The receipt retains individual validation rows, not aggregate-only outcomes. persisted-content.json records original and persisted fixtures. Required three integration commands ran again after both reports. Expected rejection exit 1 is a passing rejection scenario, not an integration failure.

## Validation limits

No native Windows execution was available. Drive and Git Bash spellings were exercised on Linux only. Owner fake-HOME commands use installed Bun directly from /tmp. Shell smoke uses MISE_BUN_VERSION=1.4.4 and the installed MISE_DATA_DIR. No build, lint, formatter, native Windows, or integration-candidate acceptance is claimed. Mentor restoration changes remain outside this ticket.

## Provenance and concurrency

Source and publication share the physical Git common directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. Source observations confirm the frozen commit/tree and clean source. Base movement does not change this verdict. The supplied dispatch observation records same-parent ownership, prior fixer shutdown, no overlapping source edit, and no hard review blocker. Generic inspector ownership warnings do not supersede that explicit handoff.

Standards run 8fef8b11-d1bb-498e-a176-22b47273fc0e and Spec run e7d5d1bc-f0f3-49f5-8cae-5a147a600af2 were fresh, concurrent, and read-only. Both typed deliveries were verified and acknowledged. Their local code-review-axis/v1 handoff carries prose only; it is not a new persistent code-review contract. Both terminals were stopped and removed through normal hc closure. Both resource observers report shutdown confirmed. Desktop inventory confirms both terminals are absent. No services were started. Temporary fixtures were removed. This review terminal remains open for parent validation and closure.

Ticket 18 overlaps mentor and brainstorming manifests. Generated plugin metadata is shared. The parent must recheck contract and generated-metadata compatibility against the moving integration base. This read-only source review authorizes no merge, source fix, tracker update, projection change, commit, or push.

## Evidence

Evidence was independently resolved to repository storage at workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/review-0017.

- **commands.json:** Complete source-bound command logs.
- **persisted-content.json:** Original and persisted preference fixtures and shell output.
- **source-identities.json:** Checkout, common-directory, commit, tree, clean-source, and full commit-list observations.
- **source.diff:** Complete frozen three-dot diff.
- **retained-provenance.json:** Prior receipt identities and immutable output checksum checks.
- **axis-launches.json:** Fresh run identities and assigned delivery contexts.
- **axis-reports.json:** Separate bounded axis reports and finding metadata.
- **resources.json:** Acknowledgements, normal terminal closure, confirmed shutdown, and desktop observation.
- **dispatch-observation.json:** Parent authorization, ownership, and coordination assessment.

Standards: one non-blocking P3 judgment; no hard violation. Spec: zero findings. Verdict: SUCCESS.
