# Review: Research ideas and attach concept evidence

## Verdict

SUCCESS. No blocking findings remain. Standards has one low, nonblocking smell. Spec has no findings.

## Frozen source and canonical requirements

- **Timestamp:** 2026-12-27T22:12:37Z.
- **Ticket:** `tracker/tickets/idea-capture-and-conversion-03-research.md`, backend `local-markdown`.
- **Specification:** `tracker/initiatives/idea-capture-and-conversion/index.md`.
- **Publication checkout:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`.
- **Source checkout:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-03-research`.
- **Source branch:** `feature/idea-capture-and-conversion-03-research`; base branch `master`.
- **Reviewed commit:** `604ace9f9b8d9ad4e75def16b69d6842a723dd2f`.
- **Reviewed tree:** `80b92a51192bec5bcca499208a2a89d818de2cd6`.
- **Review base commit:** `44d7570097b1104656d9f31b930f3513bcb35aa6`.
- **Implementation base:** `2e0e13952d1fe53a65c775fc64e4d36bad78866f`.
- **Commits reviewed:** `b093bb3e` adds the exploration API; `604ace9f` adds the research playbook.

Canonical requirements came from the publication checkout, not the source branch's tracker copies. Ticket 02 is deleted. Ticket 03 needs no application shell, graphical interface, screenshot, or multiplexer. Grilling, conversion, and corrections remain later work.

The fixed diff command was:

```sh
git diff 44d7570097b1104656d9f31b930f3513bcb35aa6...604ace9f9b8d9ad4e75def16b69d6842a723dd2f
```

The direct review-base-to-source difference was also inspected. It includes independently advancing tracker and workflow metadata absent from the older source. These are base-only changes, not ticket-introduced deletions. No reconciliation or conflict resolution occurred.

## Changed paths

The frozen handoff lists 18 product paths. The complete committed delta also contains three bundle-version metadata paths. All 21 paths were reviewed:

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/layout.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/exploration-selection-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/exploration-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/explorations.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/how-to-research-ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/research/references/idea-research.md`

## Contracts and integration compatibility

The change affects `shared-context-resolution/v1`, `tracker-idea/v1`, `tracker-exploration-selection/v1`, and `tracker-exploration/v1`. It adds public tracker prepare, persist, read, and attach operations. It changes the research skill's explicit idea entry while preserving standalone research.

The resolver uses the idea's initiative route, custom tracker layout, canonical references, and publication rules. The tracker owns current-content and repository checks. Records remain separate, immutable, and idea-owned. Attachment adds relevant CITATION and NEEDS CLARIFICATION links only. It preserves scope, checked state, coverage, existing clarification, status, authored comments, and unrelated fields.

The selected and whole-idea cases pass through the public interface. Completed records account for each selected concept. Stale, invalid, foreign, missing, unsafe, failed, and out-of-scope input cannot acquire success links. Saved records remain readable after later idea changes or removal. Lock and freshness failures report persisted research without claiming attachment.

The recorded coordination snapshot reports overlap risks with `skill-contract-manifests-18-manifest-coverage` and `worktree-receipt-recovery-05-worktree`. The first overlaps contract manifests, including research. The second overlaps shared-context routing and tracker interfaces. Unknown scopes, linked-checkout differences, and unrelated historical workflow diagnostics remain visible. The snapshot records no hard blocker for this frozen read-only review. It does not establish future integration compatibility.

Changes from the implementation base to the review base are ticket/workflow metadata only. Further observed base changes add review-launch metadata only. They do not change the reviewed product contracts. Integration must preserve append-only events and authored evidence. Recheck current base contracts and run the scoped checks on the combined candidate. Do not silently resolve product conflicts under this source verdict.

## Independent review sessions

Both axes used fresh verified OMP 19.7.0 sessions at depth 2. `prepare-review.ts` selected the released review model: `openai-codex/gpt-6.1-sol`. Both launches received the same explicit selection file. Startup and released checks identify distinct worker activations. Both typed reports passed transport and tracker-result validation. Both reports were acknowledged. Their owned panes closed, and both resource reports confirm shutdown. No phase worker was dispatched.

- **Standards run:** `3a9b7c3a-39ee-40f9-a435-d2e89cf0ad4b`.
- **Spec run:** `f62f08c4-fc0f-4b05-863f-2524f6c04ebb`.
- **Axis evidence:** `artifacts/evidence/ab755759-6402-4de7-b826-da8ebda8db37/` contains the actual reports, runtime checks, completion records, acknowledgements, and before/after resource observations.

## Standards

Reviewed 44d7570097b1104656d9f31b930f3513bcb35aa6...604ace9f9b8d9ad4e75def16b69d6842a723dd2f against AGENTS.md, canonical domain/tracker guidance, and relevant skill-authoring contracts. No documented-standard violations found. No relevant ADR applies.

### Baseline smell

**ST-1 — Low; nonblocking; Duplicated Code.** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.ts:181-185` repeats `ideas.ts:229-233`: `spawnSync("mq", ["--allow-http-import", "--lockfile", lockfile, ...args]` and the same error handling and buffer limit. Changes to Markdown execution policy now require edits in both modules. This is a baseline judgment, not a documented-standard violation.

Required change: extract the shared mq execution helper and retain domain validation in each module. Validation command: `mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.test.ts`. ADR: **NO ADR**.

Review used source and public contract inspection. No product tests ran; no source files changed.

## Spec

No findings.

Reviewed `idea-capture-and-conversion-03-research` against its canonical ticket and initiative in the designated `Dotfiles` context. Reviewed frozen commit `604ace9f9b8d9ad4e75def16b69d6842a723dd2f`, tree `80b92a51192bec5bcca499208a2a89d818de2cd6`, and the complete diff from `44d7570097b1104656d9f31b930f3513bcb35aa6`.

The source covers stable selected/whole targeting, current-content and repository checks, separate versioned idea-owned records, relevant supporting links, unchanged scope, and partial attachment outcomes. The playbook requires primary sources and publication reporting. Standalone research remains available. Grilling decisions, clarification resolution, conversion, corrections, and application adapters remain outside this change.

Evidence assessment: the retained smoke log contains real public prepare, persist, read, attach, and idea-reopen operations for selected and whole research. Its read-back assertions preserve scope and leave clarification unresolved. The cited W3C keyboard, no-keyboard-trap, and focus-visible pages support the retained findings; I read all three. The smoke records were removed as requested. Recovery evidence validates retained results; it does not claim a new smoke execution.

The accepted anchor log records 81 passes, zero failures, and 717 assertions across four unfiltered files. Package-wide typing failures are documented outside the changed modules; I found no source evidence of a regression. I did not rerun tests or change product files.

Verdict: PASS for the Spec axis. Zero blocking or nonblocking findings.

## Finding classification

- **Blocking finding IDs:** none.
- **Nonblocking finding IDs:** `ST-1` only.

ST-1 is a maintenance heuristic, not a hard standard violation or a product acceptance failure. Its complete finding, location, required change, validation command, and NO ADR classification appear in the Standards report above. The only indexed repository ADR concerns Pi Ink cleanup and does not govern this change.

## Validation

The review worker ran the following unfiltered behavior command on the frozen source:

```sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/explorations.test.ts mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/test/api.test.ts
```

Result: exit 0; 81 passed, 0 failed, 717 assertions. This includes selected and whole scope in repository/shared stores, invalid and stale selections, relevant-link boundaries, authored-scope preservation, failed records, lock/freshness partial outcomes, unavailable ideas, unsafe paths, and public CLI read-back.

The focused typecheck ran from `mise/conf.d/devtools-agent/bundles/matt-pocock`:

```sh
mise exec -- bun run tsc --noEmit --target ESNext --module Preserve --moduleResolution bundler --allowImportingTsExtensions --resolveJsonModule --skipLibCheck --strict --types bun,node types/versioned-imports.d.ts ../agent-core/types/versioned-imports.d.ts skills/reading-and-writing-tickets/scripts/explorations.ts skills/reading-and-writing-tickets/scripts/explorations.test.ts ../agent-core/skills/shared-context/scripts/shared-context/cli.ts ../agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts
```

Result: exit 0. The first attempt copied the handoff's relative `bun --cwd ... run tsc` form. Bun printed usage and exited 0 without typechecking. That output is retained in `focused-typecheck-review.log` and is not counted as success. The corrected invocation above passed and has its own log. The result supplies the corrected integration command, with the original frozen plan retained in the input snapshot.

The installed skill-contracts validator passed for all three source owners: shared-context, reading-and-writing-tickets, and research. The worktree writer's manifest also passed. Full outputs remain separate immutable evidence files.

LSP reference lookup failed because its server could not locate TypeScript. No source edit or LSP configuration repair occurred. Caller inspection used the actual imports and source. The behavior command covers the public CLI, idea owner, and resolver callers.

Package-wide typechecks remain failed baseline checks. Both bundles retain unrelated `preintegration.ts` errors. Matt-pocock also retains domain-modeling YAML import and callback typing errors. This review does not claim those commands passed or classify them as a ticket-introduced regression. Exact prior commands, exits, and logs remain in `artifacts/evidence/33014624-6421-4ca5-b910-603b6fec2e35/recovery-limitations-01.json`.

## Real playbook evidence

The original `research-playbook-smoke-01.log` contains real selected-concept and whole-idea prepare, persist, read, attach, and idea-reopen operations. It contains persisted findings and primary-source citations, not prompt echoes. Separate public reads verify record identities and unchanged scope. Selected links stay beneath the selected concept. Whole-idea research covers both concepts. Clarification remains unresolved. Publication is reported as required, not completed. Temporary smoke records were removed.

The review independently matched the smoke log's SHA-256: `9c23956342acc392146d83cc4f031517fc4e6c1b613ec9cd83dab2ec75de3d0a`. Its retained recovery verifier validates 11 public results against current owner schemas and records persisted/read-back identity. The Spec reviewer inspected the smoke and reread all three first-party W3C sources. They support the saved findings:

- **Keyboard:** <https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html>.
- **Keyboard trap:** <https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html>.
- **Visible focus:** <https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html>.

This is retained genuine execution for the identical frozen source, not a claim of a new smoke run. The product needs no application shell or multiplexer. Review-session mechanics are not product acceptance proof.

## Publication boundary

This worker changed no product source, tests, dependencies, configuration, source commits, or tracker records. It performed no push, merge, reconciliation, or conflict resolution. It published only this immutable review, checksum-bound review evidence, and its single typed review result. The parent owns source verification, tracker comment, integration decisions, worker closure, and final acknowledgement.

Standards: one finding; worst severity Low, nonblocking. Spec: zero findings; no blocking issue.
