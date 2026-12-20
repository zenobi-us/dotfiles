# Worktree phase delegation documentation review

## Verdict

**SUCCESS.** No blocking finding remains for the frozen source. Four non-blocking findings remain across the two axes. The Tern rollback now preserves the recorded link IDs and bytes, including stale-target cases.

This review serves the dispatcher and maintainer. It does not authorize integration, publication, ticket completion, or source removal.

## Scope and authority

- **Ticket:** [Document and verify phase delegation configuration](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md). Backend: Local Markdown. The designated publication checkout owns the canonical ticket.
- **Publication checkout:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`. The source ticket is stale and did not supply review authority.
- **Source checkout:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-08-documentation`.
- **Branches:** Source `worktree-phase-delegation-08-documentation`; base `master`.
- **Frozen source commit:** `8aa6f8784e53ab236a156c10e02a7c0420556a70`.
- **Frozen source tree:** `2fe7aa43f8278c7b0d2f9665d5f978d2cf529fca`.
- **Review base commit:** `449addc3f5c779825787e78d89d8f3e62fce77c9`. Merge base: `779bf041c8f5196fa9f7e1191274d09a7a5466d1`.
- **Timestamp:** 2026-12-20T05:15:17.568Z. Phase start: `review-0031`. Attempt: 5.
- **Diff:** `git diff 449addc3f5c779825787e78d89d8f3e62fce77c9...8aa6f8784e53ab236a156c10e02a7c0420556a70`. The receipt retains the exact assigned 22-path scope. The committed three-dot diff contains 21 paths. The additional prototype CSS path belongs only to the base.
- **Contracts:** `worktree-config/v1`, verified phase delegation, website documentation ownership, and Tern plugin link rollback.
- **Consumed work:** [Latest fix result](../../events/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480.yaml), [accepted fix](../../events/fix-complete-0028.yaml), [draft snapshot](../snapshots/pr-draft-fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480.md), and [prior review](review-review-result-656e7afc-5bdd-4f46-9c57-6e3bcc56bd98.md).

The installed dispatch worker command accepted this released activation before phase work. Shared-context resolved workflow and evidence separately in repository mode. Both checkouts share the same physical Git common directory. No applicable delegation ADR exists in the canonical ADR index.

## Independent reviewer evidence

Standards and Spec ran concurrently in separate fresh Tern panes at depth 2. Both inherited the accepted review worker model through the verified selection path. Each released OMP 19.7.0 activation reported `openai-codex/gpt-6.1-sol`. Their sessions and activations differ from each other and from the phase worker.

The owning delivery reader accepted each axis schema, operation, and hash. The phase worker acknowledged both results, observed their resources, closed only their recorded panes, and obtained confirmed shutdown. [Axis identity evidence](../evidence/824afd80-8c14-4ccf-8016-fdd52ad54391/axis-verification.json) retains the model releases and result hashes. The reports below preserve each axis independently.

## Standards

### Independent axis report

Documented-standard violations: none found in the frozen three-dot diff from 449addc3f5c779825787e78d89d8f3e62fce77c9 to 8aa6f8784e53ab236a156c10e02a7c0420556a70.

The documentation keeps canonical skill guides beside their sources and links them from module and bundle pages. This follows docs/website/AGENTS.md, ‘Agent bundle pages’, and website-documentation/references/content-model.md, ‘Canonical content’. The new Tern overview and task guide follow the module → capability → how-to hierarchy. The guide includes verification, rollback, and a return link.

The module-collections.ts hunk retains the shared compiler and existing ingestion boundaries. No changed code introduces a documented architectural or comment-standard breach. Existing unchanged structure was not treated as a new violation.

Baseline smells: none found. No heuristic judgement calls warrant a finding.

Generated version movement and base-only prototype CSS were excluded. This was a read-only standards review; no source edits, builds, tests, or browser checks were performed.

### Parent rendered observations

The independent axis did not run a browser. The phase worker found these two non-blocking standards defects in the actual rendered pages. These observations supplement the axis report; they do not change its wording.

- **STD-002 — Non-blocking. NO ADR: heading order rises above its containing explanation.** `docs/website/content/bundles/developer/04-worktree-workflow.md:9,18,27` uses H2 headings. The bundle renders its explanation title as H3, then these H2 headings. `UI_FOUNDATION.md`, “Document structure”, requires ordered heading levels. This disrupts the article outline but does not prevent navigation or task completion. Required change: use headings below the rendered H3, such as H4. Validation command: `bash worktree-browser.sh` after `mise run website:build`; inspect the bundle heading records at both widths.
- **STD-003 — Non-blocking. NO ADR: the published idea guide repeats its H1 title.** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md:5` retains a body H1 after the new frontmatter title. The browser reports two “Capture an idea” H1 elements. `UI_FOUNDATION.md`, “Document structure”, requires a page title and ordered headings. The duplicate weakens the outline but does not block the guide. Required change: keep the route title and remove the repeated body H1. Validation command: `bash worktree-browser.sh` after `mise run website:build`; inspect `idea-headings.json`.

The earlier STD-001 rollback blocker is resolved by the current source and six executed rollback cases. STD-004 and STD-005 remain historical duplication judgments, not current blocking defects. The summaries link the canonical rule owners and do not copy a schema. STD-006 remains an optional wording improvement: the procedure uses OMP explicitly, while the reference labels the complete OMP example. No axis report identifies a hard defect from that example.

## Spec

### Independent axis report

Spec: two non-blocking findings remain. Reviewed frozen source 8aa6f8784e53ab236a156c10e02a7c0420556a70 against the canonical ticket at /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/tracker/tickets/worktree-phase-delegation-08-documentation.md.

(a) Missing or partial requirements

SPEC-05 — Non-blocking. Ticket: ‘Explain fresh sessions, dispatcher/worker roles, explorer and goal entrypoints, nested reviewers, approval gates, and direct finish without mandatory submit.’ mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md:42–46 names an explorer action but gives no invocation. Its linked sessions reference also omits the explorer command. The delivered registration at mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts:715–786 opens it through /shared-context. Readers cannot identify the supported entrypoint or distinguish it from the Tern prototype. Name the Pi/OMP command and distinguish those surfaces.

(b) Scope creep

None identified. Tern module documentation and navigation support the existing module/capability/guide hierarchy.

(c) Requirements present but incorrect

SPEC-03 — Non-blocking. Ticket: ‘Explain immutable launch evidence, requested versus observed model’. mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md:175 says selection and model-stage records remain available after a rejected launch without qualifying their creation. The delivered mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts:186–199 can reject policy, confirmation, caller verification, or preflight before retaining launch policy or spawning. Such rejection has no worker-stage records. Operators could search for nonexistent evidence or misdiagnose its absence. State that already-written records survive, and stage records exist only when those stages occur.

Directly observed fixes

SPEC-04 is fixed in source: mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md:49–75 restores saved files by fixed ID with cp/cmp, records prior absence, and separates link restoration from package availability. It no longer relinks stale targets. SPEC-01 remains fixed: configuration.md:125–141 states the explorer’s same-agent limit and gives the separate cross-agent review route.

Validation: read-only comparison of documentation, policy parser, dispatch ordering, explorer registration/confirmation, setup script, and retained rollback fixture. No stateful commands, builds, browser checks, or tests ran in this axis; the parent owns those checks.

### Finding validation and ADR status

- **SPEC-05 — Non-blocking. NO ADR.** Required change: name the Pi/OMP `/shared-context` explorer command and distinguish the Tern prototype. Validation command: `mise exec -- mq --allow-http-import -I raw -F raw 'import "github.com/harehare/okf.mq" | .' mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md`. Compare its entrypoint with the delivered explorer command registration. The guide remains reachable through the existing skill and website navigation, so this omission does not block integration.
- **SPEC-03 — Non-blocking. NO ADR.** Required change: qualify evidence retention as records already written at stages that occurred. Validation command: `mise exec -- bun /tmp/documentation-review-0031/explorer-confirmation.ts <source-checkout> <publication-checkout>`, plus inspection of the preflight ordering in `phase-dispatch.ts:186–199`. The fixture checks confirmation rejection, not worker-stage creation. The canonical runtime reference already qualifies stage records with “when those stages occur”. The policy wording is broader than that owner statement, but it does not change the delivered gate.

SPEC-04 and STD-001 concern the same former rollback fault. Current rollback restores the fixed IDs directly and does not derive a new ID from a changed package. A missing package remains unavailable after link restoration, as the guide now states.

Standards: two non-blocking findings, with heading order the main defect in that axis. Spec: two non-blocking findings, with the unnamed explorer command the main omission in that axis. Neither axis has a blocking finding.

## Validation

All checks below ran during this review unless explicitly identified as retained input. Full logs and captures reside in the separately resolved [evidence run](../evidence/824afd80-8c14-4ccf-8016-fdd52ad54391/).

- **Policy and website consumers:** `mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts docs/website/src/lib/documentation.test.ts`: 44 passed, zero failed.
- **Policy storage cases:** `mise exec -- bun test mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts --test-name-pattern policy`: 15 passed, zero failed, 23 filtered out.
- **Policy commands:** The documented `resolve worktree-config --json` command selected repository alignment. Direct and router `inspect-policy --repository <publication-checkout> --agent omp` output matched exactly. No command initialized storage or launched a phase.
- **Examples and explorer:** The frozen TOML values extracted through mq matched the checksum-bound fixture values. The delivered owner parsed both examples, resolved the explicit Pi provider/model row, accepted same-agent confirmation, and rejected a different agent and changed revision. This fixture uses synthetic identities and launches no worker.
- **Tern rollback:** `bash <retained-tern-rollback.sh> 8aa6f8784e53ab236a156c10e02a7c0420556a70` passed success, existing-entry partial failure, prior absence, missing target, changed ID, and occupied changed-ID cases. The fixture extracts all five current guide blocks through mq and compares them with the bound command values. Byte comparisons preserve unrelated links and trailing newlines. Each case uses a disposable configuration and no Tern daemon. Plugin listing can still report unavailable or duplicate packages after link restoration; the guide separates these outcomes.
- **Retained inputs:** All 33 checksum and byte-count bindings in the latest fix inputs and outputs matched. That fix names the exact current commit and tree. Its rollback fixture ran again here; no retained success log substitutes for this run. Older policy fixture inputs matched the current extracted TOML values before use.
- **Local links and ownership:** The source-bound mq link check accepted 56 new link, manifest source, and built-route targets. It found no missing target. The hosted Pages link remains an external URL and was not fetched. No second website or policy schema appears.
- **Build:** `mise run website:build` passed once in an isolated ovnfs checkout at the exact frozen commit. This check included typecheck, static prerender, and guide export. The source checkout received no build output.
- **Actual website:** Chromium rendered Tern and Worktree guides at 1280 and 390 CSS pixels. Tern module → capability → how-to → capability navigation passed at both widths. The narrow return link also passed through Enter with a visible focus outline. Shared agent tooling → Developer bundle → Worktree how-to → skill → bundle navigation passed at both widths. Both guides fit the viewport without broken images. Screenshots show the actual local preview, not simulated markup.
- **Browser harness limits:** The first retained browser harness expected trailing slashes, but the live router normalized paths without them. Its wait timed out after successful navigation. The corrected path assertion passed. A separate initial harness used an incorrect return-link name; the rendered “← Read the skill” link and breadcrumb passed. Initial mq extraction returned null entries; the corrected code-language selector and string filter produced the exact fixture values. These harness failures remain in evidence and are not product failures.
- **Frozen source:** The three-dot `git diff --check` passed. Final Git observations showed a clean source, unchanged branch, exact commit, exact tree, and matching physical Git common directories.

## Integration hazards and coordination

The assigned review base contains one non-metadata change since the merge base: `mise/conf.d/shells-tern/prototypes/context-explorer/prototype.css`. Commit `449addc3` changes the context drawer overlay and header dragging. This path is base-only and is not a source edit from this ticket. The remaining base differences are tracker and workflow metadata. Their movement does not invalidate frozen source review.

The static website does not execute the Tern prototype UI. This review therefore does not establish compatibility of the base CSS with a live Tern window. The integration owner must preserve the base CSS and run the exact assigned integration check on the combined candidate. No integration candidate or merge ran here.

The handoff records no proposed goal reservation or hard coordination blocker. Recovery-05 overlaps worktree recovery documentation read-only. The unavailable roguelite checkout and malformed historical Pi UX journals concern unrelated streams. They supply no authority to alter this source or its receipt chain. Unknown ownership and new incompatible changes still require a fresh integration assessment.

Required integration check, retained unchanged in the receipt:

`mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts docs/website/src/lib/documentation.test.ts`

## Resource shutdown and publication limits

Both owned axis reviewers have confirmed process shutdown. The owned static preview and Chromium session stopped. The disposable ovnfs checkout was removed, and the daemon started by this review stopped. The final resource observation retains the phase worker and temporary observation processes; the dispatcher owns this worker's later shutdown and acknowledgement.

This review changed no source, test, configuration, generated source file, tracker, projection, branch, remote, or user browser session. Publication consists only of immutable review evidence, this artifact, and the single typed review result in the designated publication checkout. No commit ran.

No live Claude Code, Pi, Zot, or Codex phase ran. The owner fixtures do not prove account access, hosted provider routing, invisible model changes, or provider-internal fallback. The current review and its two axis workers supply live OMP evidence only. Tern checks cover Linux link records without daemon or window activation. No macOS, Windows, hosted Pages, hosted PR, push, merge, ticket completion, or source removal ran. This was not a full accessibility audit.
