---
source_commit: 9f11deb4b567b585429f563dec037cd1c34dce16
title: Independent launch review
type: Report
---

# Independent launch review

## Verdict

FAILURE. The review completed. Two blocking findings remain: SPEC-1 and INTEGRATION-1.

## Source and scope

Ticket: tracker/tickets/worktree-phase-delegation-04-launch.md. Initiative: tracker/initiatives/worktree-phase-delegation/index.md.

Source branch: feature/worktree-phase-delegation-04-launch. Base branch: master.

Frozen source commit: 9f11deb4b567b585429f563dec037cd1c34dce16.
Frozen source tree: ac1c048f27f0efab033008cfa1981c166d1241b5.
Review base commit: 011c1cdcb60eac9b2afec095aae17a1727b21c91.
Timestamp: 2026-12-13T22:55:25.079Z.

Comparison: git diff 011c1cdcb60eac9b2afec095aae17a1727b21c91...9f11deb4b567b585429f563dec037cd1c34dce16.

Scope: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents; mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json; mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json.

Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. The source checkout remained frozen. Review publication uses the designated repository workflow store.

## Standards

PASS — No concrete documented-standard violations or actionable baseline design smells found in 011c1cdcb60eac9b2afec095aae17a1727b21c91...9f11deb4b567b585429f563dec037cd1c34dce16.

Read the supplied AGENTS.md, CONTEXT-MAP.md, CONTEXT.md, docs/adr/index.md, the complete published launch ticket and initiative, changed launch/runtime code, usage instructions, persistent definitions, and plugin/marketplace changes. Markdown inspection used mq with the required okf.mq import.

Applicable ADR: NO ADR. The indexed Pi Ink trust-boundary ADR does not govern these changes.

Documented standards: model policy remains outside muxer-subagents; delivery remains owned by result-delivery; run allocation stays in spawn.ts; completion cleanup stays in wait.ts/signals.ts; native and observed identities remain separate; new retained records are declared with exclusive writes and absent-record readers. Plugin and marketplace versions both advance to 0.1.59. No source, tracker, workflow, or parent-context edits made.

Heuristic smells: none warranted a finding. Shared WorkerGate keeps handshake and sticky rejection logic out of host adapters. Small host-specific callback differences do not justify an additional abstraction.

Verification: static inspection only; no tests run. Parent owns focused integration checks. LSP reference lookup for WorkerGate.guard timed out after 10 seconds; no reference-completeness claim. Fixture coverage does not establish real provider-session behavior or backend routing. This Standards verdict does not certify Spec acceptance or runtime correctness.

## Spec

Finding ID: SPEC-1. Severity: P1. Blocking. NO ADR.

FAILURE — one concrete gap.

P1 — OMP model roundtrips bypass recovery. Files: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts:9-22 and runtime/selection.ts:181-182. NO ADR. Exact ticket requirement: ‘If the selected session model changes during work, prevent further phase work, preserve actual effects, and return an explicit recovery outcome.’ OMP registers no selection-change capture: its runtime samples ctx.models.current() only when probed. If the session switches A→B→A between guarded boundaries, ModelSession never observes B, its revision remains unchanged, and guard() authorizes subsequent phase mutations. The Pi path captures model_select, but the only sticky-change launch test uses Pi (selection-launch.test.ts:106-117), so it does not cover the enabled OMP capability. Consumer impact: an OMP worker continues authorized work after a session-selection change without producing the required recovery evidence. Required change: obtain an authoritative OMP selection-change/revision signal and make recovery sticky from that signal; if this installed host cannot expose one, reject guarded OMP requests instead of claiming this guarantee. Add an A→B→A boundary case for every enabled worker host.

Actual focused repro: `bun /tmp/launch-spec-roundtrip-repro.ts` printed `OMP a→b→a allowed; baseline revision=1, current=1`. This is a synthetic LiveRuntime/WorkerGate boundary reproduction with an injected baseline, not a real provider session. No source changes, full suite, or provider-backed tests were run. Parent owns focused integration checks.

Reviewed typed preflight, native arguments/delimiters, handshake/release order, provider identity versus backend routing, preserved evidence, and fixture scope; no further confirmed findings in this axis.

The parent independently ran the same reproduction and observed the same output. The documented OMP boundary limitation does not meet the ticket's unconditional selection-change recovery requirement. Capability rejection for Claude, Codex and Zot is otherwise explicit, before allocation, and consistent with the verified-capability condition. Their generic argument forwarding does not establish guarded-worker support.

## Integration findings

### INTEGRATION-1 — P2 — fixture readers observe incomplete files

NO ADR. File: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts:54.

The file() helper treats existence or the first filesystem event as completed output. The fixture uses writeFileSync on the final pathname. File creation can become visible before the body. The focused integration run observed empty handoff files on Pi/Herdr desktop and Pi/Zellij. It also parsed an empty worker.blocked file and raised Unexpected EOF. The result was 140 passed and 3 failed tests, not the recorded clean matrix.

Consumer impact: the canonical acceptance check intermittently fails valid launches and cannot reliably establish the required launch and sticky-recovery behavior. This blocks a green review result.

Required change: publish fixture outputs atomically, or wait for explicit complete-output readiness. Preserve the content assertions. Do not suppress parsing errors or weaken the assertions.

Actual validation command: bun test mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/tern.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/session-context.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/records.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/launch.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/wait.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/omp-completion.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/resources.test.ts.

## Producer and consumer hazards

- **Runtime producer:** OMP current-model sampling cannot preserve an unobserved A→B→A selection history. WorkerGate consumes a revision that does not change in that sequence.
- **Fixture producer:** final-path output writes do not provide a complete-output publication boundary for file() consumers.
- **Persistent evidence:** new selection and model-check records have declared contracts. Historical record tests ran. No historical bytes were rewritten.
- **Muxer consumers:** the subprocess matrix covers OMP/Pi arguments, exact quoted identities, aliases, placement, delimiters and startup observations. It is not a real provider-backed child matrix. Existing scoped callers cover focus, completion and resource behavior.
- **Ownership:** result-delivery remains separate from muxer lifecycle success. Both fresh review children used separate contexts, delivered their own review-axis/v1 results, and were acknowledged and closed. Their resource observations report pending cleanup for tool-owned language servers. Agent and launcher identities are stopped. These servers were not signalled because the tool manages them. No user pane or workspace was closed.
- **Concurrent streams:** the phase-start receipt records incomplete historical inventory and unrelated Pi streams. This review changes no source interface and uses no integration reservation. Plugin and marketplace registration both advance to 0.1.59.

## Validation

- **Focused tests:** initial attempt could not resolve ajv@^8.17.1. Temporary ignored node_modules links used the existing publication checkout dependencies. The next run completed with 140 passed, 3 failed and 567 assertions across 10 files in 37.44 seconds. The links were removed before final source identity verification.
- **Roundtrip reproduction:** bun /tmp/launch-spec-roundtrip-repro.ts printed OMP a→b→a allowed; baseline revision=1, current=1. This is synthetic boundary evidence, not provider-backed evidence. The script and observed output are retained beside this review.
- **Model-check race exploration:** a separate 100-iteration saveCheck/readCheck probe observed zero JSON parse failures. It does not establish a production model-check race; no such blocking claim is made.
- **Contract validation:** the installed skill-contracts router validate --skill <frozen-source>/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents succeeded.
- **LSP:** scoped worker-omp.ts diagnostics reported missing @oh-my-pi/pi-coding-agent declarations and two resulting implicit-any parameters. No clean diagnostics claim. The Standards worker's reference query timed out.
- **Live caller probe:** the review worker's OMP 19.4.9 runtime reported its own session, activation and openai-codex/gpt-6.1-sol selection before nested delegation. This does not validate fixture workers or provider-internal routing.
- **Source:** no tracked source, tests, configuration, tracker or projection changes. The writer independently validates the frozen commit/tree and clean source before publishing the result.

## Evidence

- [Focused test output](../evidence/review-result-0005-tests.log).
- [Initial dependency failure](../evidence/review-result-0005-initial-tests.log).
- [Roundtrip reproduction](../evidence/review-result-0005-roundtrip.ts).
- [Roundtrip output](../evidence/review-result-0005-roundtrip.log).
- [Child shutdown observations](../evidence/review-result-0005-resources.json).

## Axis totals

Standards: 0 findings; no worst issue. Spec: 1 finding; worst P1, SPEC-1. Integration validation: 1 finding, P2, INTEGRATION-1. These axes are not merged or reranked.

