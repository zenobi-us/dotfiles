# Worktree phase delegation documentation review

**Verdict: FAILURE.** Tern rollback does not restore all affected links. The explorer documentation omits a reviewer selection limit.

Reviewed at 2026-12-17T23:37:45.753Z. Attempt 3.

## Scope

- Ticket: [Document and verify phase delegation configuration](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md). Backend: Local Markdown.
- Source branch: `worktree-phase-delegation-08-documentation`. Commit: `2843723f71d0eb39b4b24c164e2e385c92717e4d`. Tree: `07c732d67a59678f07a9b88af66baaa6ec6a85a8`.
- Base branch: `master`. Review base: `e22a628eb4ad015e24f729446337f2ff14e7e50b`.
- Diff: `git diff e22a628eb4ad015e24f729446337f2ff14e7e50b...2843723f71d0eb39b4b24c164e2e385c92717e4d`.
- Affected contracts: Five-phase worktree policy and verified reviewer selection; Shared-context policy location and storage migration; Documentation source ownership and website navigation; Tern plugin replacement and rollback; Claude plugin manifest versions.
- Review axes: Standards and Spec used separate verified OMP 19.7.0 activations and typed results. Both owned reviewer panes stopped. [Axis verification](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/axis-verification.json) records both releases and shutdowns.
- Consumed history: [implementation](../../events/start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e.yaml), [unaccepted fix](../../events/fix-result-6253247a-1400-4edf-a5b0-6d4c869cb781.yaml), [recovery parent](../../events/fix-blocked-0020.yaml), [previous review](review-review-result-54fbb41c-afa8-492d-ba53-d7513aee06ee.md), and [fix draft](../snapshots/pr-draft-fix-result-6253247a-1400-4edf-a5b0-6d4c869cb781.md).

### Changed paths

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

### Documented standards

- **STD-001 — Blocking: unsafe rollback.** `mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md:11–34` does not meet `website-documentation/references/content-model.md:41` (safe recovery and observable verification). `mise/conf.d/shells-tern/unix-setup.sh:18–33` changes links sequentially. One saved target does not cover partial updates, and checking plugin IDs does not prove restoration. Record each ID and prior target or absence. Restore changed entries and compare their `.path` files with those records before checking Tern load status.
- **STD-002 — Non-blocking: explanation heading order.** `docs/website/content/bundles/developer/04-worktree-workflow.md:9,18,27` puts H2 headings beneath the H3 article title (`docs/website/src/components/DocSection/DocSection.tsx:53–56`). Use H4 or remove the subheadings to meet `UI_FOUNDATION.md:55`.
- **STD-003 — Non-blocking: duplicate guide title.** Frontmatter at `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md:2` now publishes the guide. Its body H1 at line 5 repeats the route title (`docs/website/src/routes/bundles/$bundle/skill/$skill/how-to.tsx:34–36,64`). Remove the body H1 and keep the required frontmatter title (`UI_FOUNDATION.md:55`, `docs/website/AGENTS.md:26`).
- **STD-004 — Non-blocking: parallel recovery guidance.** `docs/website/content/bundles/developer/04-worktree-workflow.md:33–35` restates operational rules from the skill's `references/dispatch.md:8,57,70` and `references/receipts.md:592`. Keep the explanation and link to the owners for recovery rules (`website-documentation/references/content-model.md:10,31`, `docs/website/AGENTS.md:24–25`).
- **STD-005 — Non-blocking: duplicate compatibility rules.** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md:155–164` repeats the exact OMP versions and adapter enforcement rules from the declared owner, `muxer-subagents/references/model-runtime.md:95–101`. Keep policy-specific opt-ins here and link the owner for runtime limits (`configuration.md:5`).
- **STD-006 — Non-blocking: wrong agent can be inspected.** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md:12,33–39` asks readers to select an agent but inspects only `omp`. Label OMP as the example and tell readers to pass the selected agent (`website-documentation/references/content-model.md:41`).

### Heuristics and evidence

No independent Fowler finding. No applicable ADR. Browser evidence for the published navigation and runtime evidence for Tern rollback were not supplied to this read-only axis.

## Spec

- **SPEC-01 (blocking): Document the explorer limit.** Ticket line 22: “Explain fresh sessions, dispatcher/worker roles, explorer and goal entrypoints, nested reviewers, approval gates, and direct finish without mandatory submit.” `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md:125` omits a launch restriction. `entrypoint-policy.ts:49–61` requires a live probe and confirms policy for the caller's agent. Dispatch compares that row with the selected worker's row, so a cross-agent worker fails explorer confirmation. The documented Claude nested-review limit is correct. Tell Claude dispatchers to use the non-explorer review playbook and select a supported OMP or Pi worker through `dispatch.ts launch --agent` and `--worker-version`. Standalone and implementation-local review still require a live OMP or Pi caller.
- **SPEC-02 (non-blocking): Verify the rollback target.** Ticket line 26: “Verify every documented command and configuration example against the delivered implementation. Verify internal links and reachable navigation.” `mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md:27` gives a valid way to relink one prior target. But `unix-setup.sh:18–33` processes multiple links and stops at the first failure. An earlier replacement can remain in place. Tell readers to record each prior target, distinguish single-link recovery from full rollback, and compare each restored `.path` file with its saved target. A plugin ID alone does not prove restoration.
- **SPEC-03 (non-blocking): Qualify rejection evidence.** Ticket line 24: “Explain immutable launch evidence, requested versus observed model, interrupted submit/finish recovery, removed-source delivery, and cleanup-pending outcomes.” `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md:171` implies that all model records survive any rejected launch. `phase-dispatch.ts:192–199` can reject preflight before writing the launch snapshot or spawning. State that only records already written survive, and that preflight rejection can leave no worker records.

**Evidence not observed by this axis.** Ticket lines 26–27 and 41 require fresh owner-command and example checks, local links, and rendered navigation at normal and narrow widths. The parent owns those checks. This static review does not establish that they passed.

## Assessment of blocking findings

No ADR applies to either finding.

- **STD-001 — NO ADR.** The single-link recovery works on Linux. A second test started with both links, replaced the context explorer first, and rejected a malformed sidebar replacement. After the documented relink, both plugins showed `ready`. The explorer still pointed to the replacement. Record every target or absence before setup. Explain the difference between single-link recovery and full rollback. Compare the restored `.path` files with the saved targets. Repeat the two-replacement check in [the partial rollback log](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/tern-partial.log).
- **SPEC-01 — NO ADR.** The Claude nested-review restriction is now documented, but the guide does not name the explorer's same-agent limit. The explorer prepares confirmation with the caller's agent and a live probe. Dispatch validates that confirmation against the selected worker's policy row. `entrypoint-policy.ts:25–31,49–62` includes the selected agent in that row. The owner validator accepted an OMP row and rejected a Pi row under the same OMP confirmation. Document the supported explorer path and distinguish it from explicit cross-agent dispatch. Repeat [the owner validator check](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/explorer-confirmation.log).

The Spec axis also records the Tern limitation as non-blocking against the ticket. The Standards axis rates it blocking against the safe-recovery rule. These are separate assessments.

### Finding checks

All non-blocking findings also have no applicable ADR.

- **STD-002 and STD-003:** Build with `mise run website:build`. Inspect the bundle explanation outline and count H1 headings on the idea guide. The [browser assertions](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/browser-assertions.json) retain both outlines.
- **STD-004 through STD-006:** Compare the explanations with the linked recovery and model references. Run `scripts/inspect-policy.ts` from the installed worktree skill with `--repository <context> --agent <selected-agent>`. Check the linked rule, selected agent, and five rows. The OMP example is exercised in [runtime checks](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/runtime-checks.log).
- **SPEC-02:** Repeat the two-replacement test. Compare both `.path` values with the saved targets, not just the plugin listing.
- **SPEC-03:** In the phase-dispatch owner fixture, reject policy preflight before publication. Make sure the guide does not promise an artifact where launch never reached artifact creation.

## Validation

- **Frozen scope:** `git diff --check e22a628eb4ad015e24f729446337f2ff14e7e50b...2843723f71d0eb39b4b24c164e2e385c92717e4d` passed. The source branch, commit, tree and clean status remained unchanged.
- **Scoped consumer tests:** `mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts docs/website/src/lib/documentation.test.ts` passed 44 tests. See [test log](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/consumer.log).
- **Policy and documented commands:** The policy route resolved. The direct and router inspectors produced identical output across five phase rows. Fifteen selected policy-storage tests passed. The source owner parsed the complete TOML example and its Claude opt-in. The wrapper checked the expected Claude live-probe rejection and absence of a selection file before returning zero. See [runtime checks](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/runtime-checks.log) and [examples and manifests](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/examples-manifests-final.log).
- **Source ownership and links:** 55 introduced link, manifest source and build-route targets passed. The source contains the policy reference fragment. The version increments match across all three Claude plugin manifests and the marketplace. See [link log](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/links.log).
- **Tern:** The documented Unix setup linked both plugins, and repeat setup kept the same listing. A single-replacement fixture restored the same target after rejection. The multi-replacement fixture reproduced the partial change and proved that listing both IDs does not detect it. Both wrappers returned zero after their assertions. No Tern daemon ran. See [runtime checks](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/runtime-checks.log) and [partial rollback](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/tern-partial.log).
- **Build and browser:** `mise run website:build` passed typecheck, prerender and guide export. An owned local preview and managed Chromium verified navigation at 1280 and 390 CSS pixels. It followed the Tern module, capability, and guide links. Enter followed the narrow back link. It followed the worktree capability through the bundle to the guide. It checked the exact rendered canonical policy href and opened the idea guide. Screens showed the rollback and reference without page overflow. No local HTTP errors, page exceptions, or broken images were reported. The preview stopped and the owned browser tab closed. See [build log](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/website-build.log), [assertions](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/browser-assertions.json), [narrow Tern capture](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/tern-rollback-390.png), and [desktop policy capture](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/worktree-policy-link-1280.png).
- **Historical evidence:** The implementation artifact hashes and sizes matched. The unaccepted fix has a nonzero validation entry and a zero-byte browser assertion file. Neither that file nor the earlier verdict proves anything about this attempt. See [historical evidence check](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/consumed-evidence.log).

### Coverage limits

The browser tests use owned local resources. They do not follow links to GitHub or hosted Pages. They are not a full accessibility or visual regression audit. Local route and source-path checks do not prove remote publication. The first managed-browser attempt reached both widths, but its diagnostics collector failed. Only the separate completed retry counts. The Playwright CLI had no installed Chrome or Chromium channel. No browser was installed or borrowed. One fixture initially assumed every manifest advanced by exactly one patch. The final check verifies that each version advances and both manifests agree.

Tern checks cover Linux 0.9.60 without a daemon. They do not cover macOS, Windows, or desktop login. Model checks cover verified OMP launches and a synthetic Claude rejection. The explorer check uses a policy-row fixture, not the interactive explorer. No live Claude or Pi, hosted merge, provider routing, or source-removal operation ran. Storage mutation ran only within owner test fixtures. No test changed workflow, tracker, or source records in either checkout.

## Base compatibility

The review base differs from the merge base in 146 paths, all tracker or workflow records. None overlap this review's product paths. The dispatcher's inventory is incomplete. The receipt-recovery work overlaps the worktree skill, but this review used no shared integration resource. Recheck the actual integration candidate against the affected contracts and repeat the declared consumer check if a later review passes. This review does not validate an integration candidate. See [base comparison](../evidence/review-result-16233e2e-500a-43eb-86b3-c172822237c5/base-compatibility.log).

## Summary

Standards: six findings. The blocking finding is incomplete Tern rollback. Spec: three findings. The blocking finding is the missing explorer compatibility limit. Verdict: **FAILURE**.
