# Worktree phase delegation: source review

Purpose: Review the exact documentation source against the ticket and repository standards.

Reader: The worktree dispatcher and the next authorized worker.

Reviewed at: 2026-12-17T21:45:01Z.

## Overview

**Verdict: FAILURE.** The required diff check reports new blank lines at the end of ten Markdown files. Remove the added blank lines and run the check again on a fresh review target.

- **Standards:** One blocking finding, F-1. The ticket-owned patch fails the declared whitespace check.
- **Spec:** No blocking findings. The source-bound evidence supports the documented policy and navigation within the limits below.
- **Integration:** Not assessed on a candidate. This verdict applies only to the frozen source.

## Contents

- [Overview](#overview)
- [Scope](#scope)
- [Standards](#standards)
- [Spec](#spec)
- [Validation](#validation)
- [Base compatibility](#base-compatibility)

## Scope

- **Ticket:** [Document and verify phase delegation configuration](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md), Local Markdown. The canonical ticket is claimed. Its direct prerequisite, `worktree-phase-delegation-07-entrypoints`, is completed.
- **Source:** Branch `worktree-phase-delegation-08-documentation`, commit `1cfa1a9af621b3fb9958afddb0e7f5c43f9c9859`, tree `31ef5d97f0540d14908df277c41300d5d5833a2a`. The branch, commit, tree, and clean status matched before and after review.
- **Frozen base:** `master` at `abacf9dc7de82e8703912c94bfdca1d0bc2ba556`. Merge base: `779bf041c8f5196fa9f7e1191274d09a7a5466d1`.
- **Changed scope:** All 21 ticket-owned paths match [review-0013](../../events/review-0013.yaml). The review covers the entry links, policy guide and references, bundle metadata, Tern module documentation and navigation, Capture an idea guide metadata, and module link compilation.
- **Affected contracts:** Worktree policy and verified phase delegation. Shared-context worktree-config routing. Website module guide navigation and source link publication. No architecture decision record (ADR) applies.

## Standards

### F-1: The declared whitespace check fails

**Severity:** Blocking. **ADR:** NO ADR. **Primary location:** `README.md:788`.

The patch adds blank lines at the ends of ten Markdown files. The first integration check in `review-0013` reports `new blank line at EOF` and exits 2 on the frozen source. The base adds none of these lines. This failure blocks the required integration check even though the guides render.

| File | First reported line |
| --- | ---: |
| `README.md` | 788 |
| `docs/website/content/bundles/developer/04-worktree-workflow.md` | 36 |
| `docs/website/content/bundles/developer/skills/worktree/source-note.md` | 6 |
| `mise/conf.d/devtools-agent/README.md` | 22 |
| `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md` | 129 |
| `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/SKILL.md` | 175 |
| `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/storage.md` | 119 |
| `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md` | 129 |
| `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md` | 63 |
| `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md` | 190 |

**Required change:** Remove the added blank lines. Keep the newline that terminates the last content line.

**Validation command:** `git diff --check abacf9dc7de82e8703912c94bfdca1d0bc2ba556...HEAD` from the updated source. Require exit 0.

The patch reuses the site's Markdown compiler, module manifests, and `Prose` renderer. `module-collections.ts:32` returns a site-root-relative route. `Prose.tsx:11` adds the configured site base once. The Tern guide retains relative links in repository source. The three bundle version bumps match their marketplace entries and the versioning convention in the root README.

## Spec

- **Policy location and storage:** The reference explains designated checkout authority, repository/shared/mixed routes, absence, invalid input, and initialization and migration. The owner tests cover all four alignment/other-store combinations, byte preservation, and conflicts. The isolated command-line migration check passed in both directions.
- **Selection and examples:** The worktree skill owns the guide and policy example. The parser and fixture evidence cover five phases, precedence, explicit inheritance, portable aliases, native selectors, and additive instructions. The Claude lifecycle block is an addition to the full example, not a standalone policy.
- **Sessions and approvals:** The reference covers fresh phase workers, the dispatcher, explorer confirmation, goal scheduling, and verified nested reviewers. It preserves independent review and identifies direct finish without submit. It does not treat policy as approval for integration, publication, or source removal.
- **Adapter behavior and limits:** The runtime reference separates the active caller from startup defaults and the fresh worker from its caller. It lists supported host versions and channel limits. It distinguishes live guards from Claude lifecycle observations and explains mismatch and selection change behavior. It does not claim provider-internal routing evidence.
- **Evidence and recovery:** The reference separates the immutable launch snapshot, requested selector, and observed model. It describes effect inspection on interrupted submit or finish, removed-source checkpoint evidence, and cleanup pending after accepted integration.
- **Ownership and navigation:** The module uses the existing developer bundle and worktree skill routes. The phase guide lives beside its skill. Shared-context owns storage guidance, and the muxer skill owns runtime evidence. Tern uses the existing module, capability overview, and how-to hierarchy. The patch adds no independent schema or website.
- **Commands and examples:** The implementation evidence covers the read-only policy commands, both policy blocks, local links, and Linux Tern commands. The review also exercised the optional inspector flags and the documented alignment migration commands. A reproduced selector value is not evidence of a working provider account.
- **Rendering and narrow layout:** The source-bound browser evidence covers 1280 and 390 CSS pixels. It follows Tern links in both directions and opens the phase guide through the developer bundle. The retained static output also contains the worktree skill's guide link and the return link. The Capture an idea page has a repeated title in the body and page header. This is a non-blocking readability issue. Keep one displayed title in a later change.
- **Unsupported or untested cases:** The documentation names unsupported Codex and Zot verification and the limits of Claude lifecycle evidence. No new live provider request, hosted deployment check, macOS or Windows setup, or live Tern graphical session forms part of this review. No mutating worktree phase ran as a documentation smoke check.

## Validation

Fresh review checks:

- **Diff check:** `git diff --check abacf9dc7de82e8703912c94bfdca1d0bc2ba556...HEAD` exited 2. The ticket-owned merge-base comparison and the direct frozen-base comparison restricted to product paths report the same whitespace defects.
- **Policy tests:** `mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts` passed 38 tests with zero failures.
- **Inspector options:** The source inspector accepted `--caller-model documentation-review-model --caller-provider documentation-review-provider` against the designated checkout. It returned the supplied selection in all five absent-policy rows. Those inputs were synthetic.
- **Migration commands:** A disposable Git repository and isolated home ran `init --store repository`, `migrate alignment --to shared`, `migrate alignment --to repository`, and `resolve worktree-config --json`. The store switched as documented, and policy bytes matched before and after.
- **Static links:** Inspection of retained production HTML found six expected navigation links and all six target pages. The site base appeared once in each route. This was not a hosted deployment check.

Retained implementation checks, not rerun:

- **Source binding:** The [implementation receipt](../../events/start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e.yaml) names the frozen commit and tree. All 18 checksum-bound outputs matched their recorded SHA-256 and byte count. The [draft](../snapshots/pr-draft-start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e.md) records the original validation limits.
- **Website build:** `mise run website:build` passed, including typecheck, prerender, and guide export. See the [build log](../evidence/phase-start-0011/website-build.log).
- **Browser and images:** The [browser assertions](../evidence/phase-start-0011/browser-checks.json) and [assertion source](../evidence/phase-start-0011/browser.js) support the route and narrow-layout checks. The review examined the [phase guide](../evidence/phase-start-0011/phase-guide-390.png) and [Tern guide](../evidence/phase-start-0011/tern-guide-390.png) images at 390 pixels.
- **Commands and owners:** The [evidence for examples and links](../evidence/phase-start-0011/examples-and-links.log) covers both policy blocks and 35 repository links. The [command log](../evidence/phase-start-0011/documented-commands.log) records direct and router inspector parity. The [owner tests](../evidence/phase-start-0011/policy-and-storage-tests.log) record 15 focused storage tests. The [Markdown tests](../evidence/phase-start-0011/markdown-tests.log) record six passes. The [Tern command log](../evidence/phase-start-0011/tern-commands.log) records both plugin links and a repeat run without a daemon.

## Base compatibility

The direct frozen-base comparison shows 117 changed paths. The merge-base split attributes 21 to the source patch and 96 to base-only tracker and workflow movement. The changed path sets do not overlap. The apparent tracker reversion and workflow evidence deletions in the direct diff are not source changes.

There is no candidate or behavioral compatibility verdict. The coordination inventory lists 11 streams with unknown scope and one overlap at the worktree skill directory. An integration owner must recheck those risks and run the declared checks on the actual integration candidate. The present source has a failed check that must be corrected before integration.
