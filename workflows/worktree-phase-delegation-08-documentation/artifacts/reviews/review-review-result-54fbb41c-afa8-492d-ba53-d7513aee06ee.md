# Worktree phase delegation: source review

Purpose: Review the frozen documentation against the canonical ticket and website standards.

Reader: The worktree dispatcher and the next authorized worker.

Reviewed at: 2026-12-17T22:29:04Z.

## Overview

**Verdict: FAILURE.** The EOF whitespace fix resolves prior finding F-1. Two independent blocking findings remain. Document safe Tern link recovery and the Claude Code limitation on independent review before integration.

**Standards:** Five findings. The blocking finding is missing Tern plugin-link recovery.

**Spec:** Two findings. The blocking finding is the undocumented Claude Code review limit.

## Contents

- [Overview](#overview)
- [Scope](#scope)
- [Standards](#standards)
- [Spec](#spec)
- [Validation](#validation)
- [Base compatibility](#base-compatibility)

## Scope

- **Canonical ticket:** [Document and verify phase delegation configuration](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md), Local Markdown. The direct prerequisite `worktree-phase-delegation-07-entrypoints` is complete. The source checkout's tracker copy is not authoritative.
- **Source:** Branch `worktree-phase-delegation-08-documentation`, commit `435407540699cf8f9b3d924793c875b4e3733244`, tree `dcbdbc496b678443c7308171e06047513d088384`. Source and designated publication checkouts share the same Git common directory.
- **Base:** `master` at `5f5d5e29f92275961766e3eba225982175b34be1`. Merge base: `779bf041c8f5196fa9f7e1191274d09a7a5466d1`.
- **Contracts:** Worktree policy and verified phase delegation. Shared-context worktree-config routing. Documentation source ownership and website navigation. No architecture decision record (ADR) applies.
- **Reviewers:** Both independent axes inherited the released OMP 19.7.0 review model. Each used a separate activation and returned an authenticated report. Both reviewers stopped after their reports were accepted. See [axis verification](../evidence/54fbb41c-afa8-492d-ba53-d7513aee06ee/axis-verification.json).

Changed scope, from the frozen merge-base diff:

- `README.md`
- `docs/website/content/bundles/developer/04-worktree-workflow.md`
- `docs/website/content/bundles/developer/skills/worktree/source-note.md`
- `docs/website/src/lib/module-collections.ts`
- `mise/conf.d/devtools-agent/README.md`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/storage.md`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md`
- `mise/conf.d/devtools-agent/docs.json`
- `mise/conf.d/shells-tern/README.md`
- `mise/conf.d/shells-tern/docs.json`
- `mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md`
- `mise/conf.d/shells-tern/docs/tern-setup/README.md`

## Standards

### STD-1: Document Tern plugin-link recovery

**Severity:** Blocking. **ADR:** NO ADR. **Location:** `mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md:11`.

The website content model requires warnings and safe recovery in a how-to. This procedure omits the existing-link replacement case. `mise/conf.d/shells-tern/unix-setup.sh:22–32` removes the prior link before it tries to link the new plugin. A failed replacement leaves the prior plugin unlinked. An isolated test reproduced this state using an existing valid link and a malformed replacement manifest. It restored the prior plugin with `tern plugin link <previous-target>`.

**Required change:** Warn readers to retain the previous target before replacement. If replacement fails, explain how to restore that target.

**Validation command:** In a disposable Tern configuration, reproduce the failed replacement and follow the recovery. Run `TERN_CONFIG_DIR="$tern_root/config" tern plugin list` and check that it lists the restored plugin. See the [replacement test log](../evidence/54fbb41c-afa8-492d-ba53-d7513aee06ee/tern-replacement.log).

### STD-2: Nest explanation headings

**Severity:** Non-blocking. **ADR:** NO ADR. **Location:** `docs/website/content/bundles/developer/04-worktree-workflow.md:9`.

Level-two headings follow the article's level-three title from `docs/website/src/components/DocSection/DocSection.tsx:46–59`. This breaks the ordered outline in `UI_FOUNDATION.md:55`. Use level-four headings. Run `mise run website:dev` and inspect the heading outline on `/dotfiles/bundles/developer/`.

### STD-3: Remove the repeated guide title

**Severity:** Non-blocking. **ADR:** NO ADR. **Location:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md:5`.

The route uses the frontmatter title as its H1. The guide body displays it again. Keep the frontmatter title and remove the redundant body H1, in line with `UI_FOUNDATION.md:55`. Run `mise run website:dev` and check for one H1 on `/dotfiles/bundles/matt-pocock/skill/capturing-ideas/how-to/`.

### STD-4: Link to the named capability

**Severity:** Non-blocking. **ADR:** NO ADR. **Location:** `mise/conf.d/devtools-agent/docs.json:58`.

Worktree phase delegation links to the same bundle landing page as Developer bundle. This weakens task-focused navigation (`DESIGN.md:77`) and descriptive links (`UI_FOUNDATION.md:55`). Link the canonical worktree skill route. Run `mise run website:dev` and activate that row on `/dotfiles/modules/devtools-agent/`.

### STD-5: Keep adapter versions in one place

**Severity:** Non-blocking. **ADR:** NO ADR. **Location:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md:152`.

The policy reference repeats the exact OMP version allowlist from the runtime capability table. The website documentation skill assigns one canonical source to each fact. Keep the table link and remove the copied limits. Run `mise run website:dev` and check that the capability link opens the runtime table.

## Spec

### SPEC-1: Document the Claude Code review limit

**Severity:** Blocking. **ADR:** NO ADR. **Location:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md:134`.

The ticket says, “Report remaining unsupported cases explicitly.” The policy reference presents nested review and Claude lifecycle opt-in without naming their incompatibility. `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review/scripts/prepare-review.ts:25–39` requires a live probe without the lifecycle opt-in. A Claude review worker can pass phase launch, then fail before it starts the required reviewers.

**Required change:** State that nested and standalone code review require OMP or Pi. For a Claude dispatcher, document explicit OMP or Pi review selection with exact provider and model IDs instead of `inherit`.

**Validation command:** From a top-level shell, run `"$CODE_REVIEW_SKILL_ROOT/scripts/prepare-review.ts" --repository "$PWD" --runtime '{"agent":"claude","version":"2.1.294","session":"docs-check","instance":"docs-check"}' --output /tmp/unused-review-selection.json`. Expect `Live refresh is unsupported for claude` and no output file. The [guard log](../evidence/54fbb41c-afa8-492d-ba53-d7513aee06ee/claude-review-guard.log) records this result. This checks the guard, not a live Claude session.

### SPEC-2: Name the explorer command

**Severity:** Non-blocking. **ADR:** NO ADR. **Location:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md:42`.

The ticket says, “Explain fresh sessions, dispatcher/worker roles, explorer and goal entrypoints, nested reviewers, approval gates, and direct finish without mandatory submit.” The guide assumes the reader knows how to open the explorer. Name `/shared-context` and state that it requires the extension. In OMP or Pi with the extension loaded, run `/shared-context` and check that an eligible ticket reaches policy confirmation without starting a worker.

## Validation

- **Diff check:** `git diff --check 5f5d5e29f92275961766e3eba225982175b34be1...435407540699cf8f9b3d924793c875b4e3733244` passed. The fix resolves F-1 from [the first review](review-review-result-1393cdb4-6af3-409b-a6ac-fd88df892dbb.md).
- **Policy tests:** `mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts` passed 38 tests.
- **Website tests:** `mise exec -- bun test docs/website/src/lib/documentation.test.ts` passed six tests.
- **Evidence eligibility:** [The implementation receipt](../../events/start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e.yaml) binds the earlier checks to `1cfa1a9af621b3fb9958afddb0e7f5c43f9c9859`. All 18 output checksums and byte counts matched. The only successor change removes terminal blank lines from ten Markdown files. Frontmatter and production Markdown compiler output match for all ten files. The fix changes no runtime inputs, commands, example contents, navigation targets, or file modes. See [compiler comparison](../evidence/54fbb41c-afa8-492d-ba53-d7513aee06ee/compiler-equivalence.log).
- **Retained website evidence:** [Build and guide export](../evidence/phase-start-0011/website-build.log) passed on the earlier tree. [Browser checks](../evidence/phase-start-0011/browser-checks.json) covered Tern overview and guide navigation in both directions. The phase, Tern, and idea guides fit at 1280 and 390 CSS pixels. This review did not rebuild the site or repeat browser checks.
- **Retained runtime evidence:** [Examples and local links](../evidence/phase-start-0011/examples-and-links.log), [policy command parity](../evidence/phase-start-0011/documented-commands.log), and [isolated Linux Tern setup](../evidence/phase-start-0011/tern-commands.log) cover the unchanged inputs. The Tern setup log covers repeat setup, not failed replacement. This review tested failed replacement separately. It did not check macOS, Windows, hosted Pages, live Claude or Pi sessions, or provider-internal routing.

## Base compatibility

The recorded base differs from the merge base in 112 paths, all in tracker or workflow history. None overlap the 21 source paths. Base-only history does not change the source verdict.

The dispatcher's coordination assessment lists no hard prerequisite or reservation blocker. The inventory reports one documentation-directory overlap with `worktree-receipt-recovery-05-worktree`, eleven unknown scopes, an unavailable unrelated checkout, and unrelated noncanonical goal events. It cannot identify an older parent pane. A fresh inventory attempt timed out. This review used no shared runtime or integration resource. Recheck coordination on the actual integration candidate and repeat the three source checks there after a current successful review. This review validates no integration candidate.

