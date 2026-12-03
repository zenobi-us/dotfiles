# Narrative workspace review

Review the frozen owner change against the original ticket and repository rules.

Reader: workflow coordinator and fixer. Date: 2026-12-03T10:55:11.067Z.

## Overview

Verdict: FAILURE. Standards has one blocking finding. Spec has two blocking findings. Both axes remain separate. Actual commands confirm destination-plan conflicts and ordinary-prose refusal. Fix these findings before a fresh review.

Navigation: [Scope](#scope), [Original coverage](#original-coverage), [Standards](#standards), [Spec](#spec), [Validation](#validation), [Process ownership and limits](#process-ownership-and-limits).

## Scope

Ticket: tracker/tickets/skill-contract-manifests-30-narrative-workspace.md. Local Markdown is authoritative.

Source branch: feature/skill-contract-manifests-30-narrative-workspace. Base branch: master.

Frozen source commit: 37f3d4cfa9967ac4dc144579e7a6379d59256abc.

Frozen source tree: 4844d77cd0b3c48ed91786e199b4520bcbd63495.

Review base commit: a32f2119f5c96abc8d73424fc9825aa8262e0b84.

Reviewed the complete original owner diff with git diff a32f2119f5c96abc8d73424fc9825aa8262e0b84...37f3d4cfa9967ac4dc144579e7a6379d59256abc. Its sole source commit is 37f3d4cf, feat: skill-contract-manifests-30-narrative-workspace.

All 11 product files were covered:

- **Changed file:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/SKILL.md
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/contracts.json
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/examples/layout.json
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/references/narrative-facet-v1.schema.json
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/CONTEXT.md
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/narrative-domain.md
- **Changed file:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/narrative-workflow.md

Affected contracts: narrative-facet/v1, character-record/v1, character-record/v2, faction-record/v1, faction-record/v2, skill-contract-manifest/v1.

## Original coverage

The qualified owner-request-13 references original request index 26. Its evidence names the original facet model and missing-only domain/workflow creation boundaries. The cited source is 32f03b1de98d9a5de018ab21106e22fbc6395c65. Original owner guidance and actual character-designer, faction-designer, and continuity-keeper consumers were inspected. Consumers use domain/workflow guidance. Common facets use type; specialists own kind-based records. This supports separate definitions, not copied specialist ownership.

The domain context and ADR index were read. The only indexed ADR covers Pi Ink cleanup, outside this change. No relevant architecture decision record (ADR) applies to these findings.

- **Criterion 1:** Common metadata and authored anchors are separated. Known type, ID, status, canon, and era fields match original owner evidence.
- **Criterion 2:** Common owner schema exists. Specialist definitions resolve to their owning skills. Runtime enforces type/ID consistency.
- **Criterion 3:** Normal missing-only setup and read-only reopen preserve authored bytes. Conflicting destination plans violate preflight guarantees; STD-01 and SPEC-1 block completion.
- **Criterion 4:** Current common, unversioned common, historical/current specialist inputs, and unsupported identities were exercised. Refusal preserves bytes for metadata errors, but unsafe destination conflicts can partially apply setup.
- **Criterion 5:** Produces is independently empty. Accepts declares five consumed contracts. Public manifest validation resolves every declaration. No upgrades or competing external definitions were added.
- **Criterion 6:** Guidance, layout example, and all three templates describe the delivered boundaries. Ordinary prose with empty YAML frontmatter is not exempt; SPEC-2 blocks completion. Opaque binary assets and ordinary prose without facet metadata otherwise remain inert.

The review also consumed implementation-0002, start-complete-0003, review-start-0004, the source-bound checks.json, the draft snapshot, and parent smoke/coordination evidence. Prior summaries did not replace independent command checks. Cyberpunk/Cyberwise remain retired.

## Standards

One blocking documented-behavior breach: STD-01 (P2), router.ts:32–44 and 86–90. The preflight validates existing destinations but does not validate conflicts among planned destinations. Actual setup with {"characters":"CONTEXT.md/nested"} exits 0 and creates CONTEXT.md as a directory. The context template is then silently skipped. Source rule: narrative-repo-setup/SKILL.md, Owning commands and Default workspace, requires validation before anchor creation and identifies CONTEXT.md as a document. Validate the complete destination plan before mutation. Reject conflicting file/directory destinations and incompatible anchor aliases. Keep supported directory overlap explicit. NO ADR applies.

All 11 changed product files were reviewed. The manifest uses the shared loader, declares inputs and outputs independently, and delegates specialist definitions. Guidance distinguishes structural metadata from authored prose. Both plugin versions agree. No additional hard standard breach or actionable baseline smell was found.

Review target: 37f3d4cfa9967ac4dc144579e7a6379d59256abc, tree 4844d77cd0b3c48ed91786e199b4520bcbd63495; base a32f2119f5c96abc8d73424fc9825aa8262e0b84. The source remained read-only. The isolated runtime fixture was removed. No LSP service was started.

### STD-01 — P2 — NO ADR

NO ADR: destination preflight does not validate the complete plan.

Location: [router.ts:32–44](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-30-narrative-workspace/mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts#L32-L44), writes at [router.ts:86–90](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-30-narrative-workspace/mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts#L86-L90).

Planned destinations are checked only against existing disk state, not against each other. With a shared repository/alignment root and layout {"characters":"CONTEXT.md/nested"}, actual setup exits 0 after creating CONTEXT.md as a directory. It skips the context template because info(file.path) now succeeds. The command writes an invalid workspace rather than refusing the conflicting plan before mutation. This breaches the owner guidance that setup validates before creating anchors and the documented CONTEXT.md file boundary.

Required change: Validate the complete normalized destination plan before any writes. Reject file/directory conflicts, file ancestor conflicts, and incompatible anchor aliases. Keep supported directory sharing explicit rather than rejecting all overlaps.

Validation: Actual isolated setup command reproduced exit 0 and contextIsDirectory:true. Add refused setup/reopen fixtures for conflicting planned destinations and compare complete workspace bytes before/after. Verify normal custom layouts still succeed.

The lead independently confirmed directory/anchor conflicts. Mapping characters to docs/agents/narrative-domain.md/characters makes setup exit 0 with the domain document as a directory. A file-ancestor layout also exits 1 after creating directories and an anchor. Full paths, output, and before/after hashes are in independent-scenarios.json.

## Spec

Two blocking findings. SPEC-1: layout preflight does not compare planned destinations. A supported layout can make one missing anchor the parent of another. Setup then writes directories and the first anchor before failing. Criterion 3 requires setup without changing unrelated content; the review brief also requires complete-workspace refusal before unsafe writes. Reject these collisions before mutation. SPEC-2: the facet reader applies mapping validation before identifying a facet. Empty YAML frontmatter in ordinary story notes therefore blocks both operations. This contradicts criterion 6: "Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure."

All six criteria were assessed. The owner-request-13 recovery group and its original owner evidence were read. Historical setup, character fallback metadata, current specialist definitions, and continuity/world-builder anchor consumers support the chosen ownership split. Common type-based metadata remains separate from specialist kind-based records. Produces and accepts are independently declared; specialist definitions reference their existing owners. No conversion path is invented. Templates preserve the prose boundary. Runtime resolution and actual owning-command proof remain with the lead, as assigned.

### SPEC-1 — high — NO ADR

NO ADR: an unsafe planned layout can mutate the workspace before refusal.

Location: [router.ts:35–44](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-30-narrative-workspace/mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts#L35-L44), writes at [router.ts:86–90](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-30-narrative-workspace/mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts#L86-L90).

Original requirement: “Exercise new and supported existing fixture workspaces. Confirm unknown versions and unsafe conversions leave the workspace unchanged.” The review handoff also requires complete-workspace refusal before unsafe writes.

[INFERENCE from control flow] Planned destinations are checked only against existing filesystem state, not against each other. A layout mapping CONTEXT.md to notes and docs/agents/narrative-domain.md to notes/domain.md passes preflight on an empty workspace. Setup creates directories and writes notes, then fails when notes must also be a directory. This violates the requested complete-workspace refusal before unsafe writes and leaves a refused setup partially applied.

Lead runtime confirmation removes the static uncertainty: mapping CONTEXT.md to new/anchor and the domain anchor to new/anchor/domain.md exits 1 with ENOTDIR. The complete path/hash snapshot changes. The default directories and first anchor already exist after refusal.

Required change: Validate planned file/directory equality and ancestor collisions, including pointer paths, before any mkdir or write. Reject conflicting layouts without changing either root.

Validation command: mise exec -- bun mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts setup ROOT ROOT LAYOUT.json. Create an empty isolated ROOT and the two-key layout above. Require refusal and identical recursive path/byte snapshots. Also test file/directory equality and ordinary supported custom paths.

### SPEC-2 — medium — NO ADR

NO ADR: facet-only mapping checks reject ordinary prose.

Location: [router.ts:48–64](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-30-narrative-workspace/mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts#L48-L64).

Criterion 6 says: "Keep ordinary prose and opaque assets exempt unless actual consumers rely on their structure." The reader rejects empty or non-mapping YAML before determining whether a document contains facet metadata. An ordinary story note containing an empty YAML header (---, blank line, ---, then prose) has no id/type/kind or contract identity, yet blocks setup and reopen.

Required change: Classify non-facet prose before applying facet-only structural requirements. Preserve strict refusal for documents that claim facet metadata or explicit contract identities.

Validation command: mise exec -- bun mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts reopen ROOT ROOT, then setup ROOT ROOT. Use stories/notes.md containing an empty YAML header followed by # Notes. Both actual commands exit 1 with “Facet frontmatter must be a mapping.” Both preserve existing bytes but wrongly block a supported ordinary-prose workspace. Keep strict refusal for claimed facet metadata. Full command output and exact hashes are in ordinary-prose-scenario.json.

## Validation

All three exact supplied integration commands passed on frozen source. Full argv, exit codes, stdout, and stderr are in integration-checks.json.

- **Owner regressions:** 4 tests passed; 37 assertions. No tests were changed.
- **Actual separate-root setup:** The supplied Bun scenario created the missing domain anchor and preserved authored context/domain bytes through setup and reopen.
- **Public contract validation:** All five accepted declarations resolved to authoritative owner files; produces and upgrades are empty.
- **Independent fixtures:** Actual setup accepted current/unversioned common facets and historical/current character/faction records together. It preserved every pre-existing file hash, including handwritten anchors and opaque binary bytes.
- **Independent reopen:** Complete path/hash snapshots remained identical.
- **Metadata refusal:** Unknown explicit identity, reserved identity field, and inconsistent type/ID all exited 1 without changing either workspace root.
- **Collision scenarios:** File-ancestor collision partially applied setup before ENOTDIR. Directory/anchor collision exited 0 with a missing document replaced by a directory.
- **Prose scenario:** Empty YAML frontmatter rejected both setup and reopen.

All isolated fixtures were removed. No personal data or production service was used. No formatter, build, tsc, or LSP check was run; no success is claimed for them.

## Process ownership and limits

Standards used fresh run 24358670-7e37-447f-a164-9509cee958c0. Spec used fresh run 379c1efc-b26b-4fb6-914a-08a09235733f. Both launched at depth 2 in separate non-focusing tabs in the existing feature workspace. No launches failed. Native event waits reported completed. Assigned result contexts verified schema, run, operation, hash, and full 11-file coverage before acknowledgement.

Both owned axis tabs were normally closed and removed. Identity-bound resource reports after closure confirm all their recorded processes stopped. Full PID, boot ID, start ticks, commands, acknowledgements, and closure outputs are retained in axes-lifecycle.json and launches.json. No raw process signal was issued.

The lead remains live for parent handoff in run c2d1807f-e743-4372-ba42-26d9a948fe0f, native session 01a23b85-3344-72a6-ab00-b314f5616a9e. Its live resources are recorded separately in lead-resources-live.json; parent owns final lead-tab closure. No review-owned LSP service was started. Scoped inventory showed the earlier implementation LSP mux already exited; it was not touched.

The unallocated zsh in terminal t3pg remains untouched. The unrelated user config remains untouched. Source, tracker, tests, generated views, manifests, and configuration were not edited. Workflow evidence stays in the separately resolved repository evidence store rooted at /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Base-only metadata advancement does not change this frozen source review.

Standards: 1 blocking finding, worst P2. Spec: 2 blocking findings, worst high.
