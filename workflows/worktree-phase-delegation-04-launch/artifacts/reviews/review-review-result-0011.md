---
description: Frozen-source Standards and Spec review
title: Independent review of verified worker launch
type: Report
---

# Independent review: worktree-phase-delegation-04-launch

## Verdict

FAILURE. Standards reports two blocking correctness findings and one optional smell. Spec reports two blocking acceptance findings. Each axis independently identifies the same two defects. Findings remain separate by axis.

## Frozen scope

Timestamp: 2026-12-14T01:02:15.372Z
Ticket: tracker/tickets/worktree-phase-delegation-04-launch.md
Initiative: tracker/initiatives/worktree-phase-delegation/index.md
Source: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch
Branch: feature/worktree-phase-delegation-04-launch
Base branch: master
Frozen source commit: 6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507
Frozen source tree: a6cd186c1eb714b40d4cc62e40ee102ca410edd3
Review base commit: ddba63a3c1687882139005e02876191902000651
Diff: git diff ddba63a3c1687882139005e02876191902000651...6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507
Fix delta: git diff 9f11deb4b567b585429f563dec037cd1c34dce16..6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507

- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts
- mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

## Standards

FAILURE: two correctness issues remain; one optional duplication smell. The shipped OMP extension still reaches the dependency that the reported native unbundled loader rejects. Bundled harness success does not validate the launched source artifact. Production startup/release checks also publish their final filenames before asynchronous writes finish, while the waiting peer parses immediately.

The previous OMP A-B-A blocker is addressed in the inspected source: ompContext retains a journal cursor, replays explicit selections before sampling the current model, and ModelSession increments revision for each identity transition. WorkerGate compares the retained baseline revision and keeps rejection sticky. Fallback/prewalk entries are excluded. Atomic fixture publication is also addressed: complete temporary files are renamed into place, including command and mutation outputs. The remaining atomic-publication finding concerns production check files, not those fixtures.

Reviewed the full frozen implementation diff, fix delta, canonical ticket/initiative, repository domain guidance, module skill, native-agent references, runtime reference and persistent-contract changes. No applicable ADR found in the supplied index. No source, tests, configuration, tracker or workflow edits; no commits or phase events.

### STD-01: high

NO ADR. Engineering: Correctness, then maintainability. Delivery: Done = every requested behavior, end to end. Module references/model-runtime.md: verified launches load the owned worker extension.

File: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts:5

The shipped unbundled worker imports WorkerGate from selection.ts, which imports records.ts and signals.ts. records.ts imports Ajv using the Bun-specific package specifier ajv@^8.17.1. The caller reports that the real native unbundled OMP loader fails this import. The successful bundled harness removes this loading boundary and does not establish that the path passed by workerExtension loads.

Impact: The documented OMP verified launch cannot activate its startup gate in the reported native loader. Withheld instructions fail closed, but launches time out instead of executing verified work. This blocks acceptance, not merely provider-backed coverage.

Required change: Make the worker dependency graph load through the supported native extension loader, or publish and launch an owned compatible bundle. Verify the actual artifact path passed by workerExtension, without relying on the alternate bundled harness.

Validation: Static chain: worker-omp.ts:5 -> selection.ts:4-5 -> records.ts:2. Native import failure and bundled success are caller-supplied facts; not rerun by this read-only review. Require native unbundled startup, observed worker identity, release and tool guard proof after the fix.

### STD-02: medium

NO ADR. Engineering: Correctness, then maintainability. Before Editing: Reuse existing patterns; NEVER add a second convention. Existing atomic publication: signals.ts:113-115,156-158; new fixture-output.ts:6-8.

File: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts:81

saveCheck writes directly to the final model-<stage>.json name with asynchronous writeFile. Concurrent waitCheck watches that directory and immediately JSON-parses that final file. File creation is visible before the asynchronous content write completes; readCheck catches only ENOENT, not an incomplete JSON document. The fixture publication fix does not fix this production handshake publication path.

Impact: A valid startup or release can fail nondeterministically with a JSON parse error and require recovery even though its producer later finishes writing valid evidence.

Required change: Publish complete check records atomically while preserving exclusive immutable-stage creation. Do not hide malformed retained evidence with blanket parse retries.

Validation: Static producer/consumer ordering: selection.ts:80-81,95-105,107-119. Add a deterministic delayed-publication case proving the consumer sees absent-or-complete evidence, never a partially published final path. No runtime reproduction performed.

### SMELL-01: low

NO ADR. Possible Fowler smell, not a hard standard violation: Duplicated Code. Repo module ownership takes precedence.

File: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-pi.ts:18

The new worker-pi.ts:18-31 and worker-omp.ts:10-26 repeat startup-gate retention, before-agent handoff, tool blocking, and shutdown registration. Host-specific capture and OMP's subagent hook are genuine differences.

Impact: A future gate lifecycle correction must be applied consistently to both adapters.

Required change: Optional: share only the common lifecycle registration shape while keeping native context capture and host-only events in their adapters. No acceptance blocker for this smell.

Validation: Compared the two added worker adapter hunks. No other fixed-baseline Fowler smell has sufficient evidence to report.

## spec

FAILURE. Two acceptance blockers remain. The actual unbundled OMP extension fails dependency loading, so a passing bundled harness does not establish native verified launch. A focused concurrent producer/consumer check also reproduced a partial production handshake record: one Unexpected EOF in 500 normal startup publications. The fix delta preserves the OMP journal cursor across captures, consumes explicit A-B-A selections before current sampling, excludes fallback/prewalk entries, and makes fixture output publication atomic. Those prior fixes do not address native dependency loading or production check publication. Static review otherwise found the typed selection propagation, native argument delimiters, supported capability rejection before allocation, withheld handoff, sticky model-change recovery, retained selection evidence, and unchanged historical-reader paths consistent with ticket scope.

### SPEC-01: P1

NO ADR. Ticket acceptance: "Start a runtime handshake before releasing phase work. Resolve native aliases through the native registry and compare the observed worker identity with the expected identity."

File: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/native-selection.ts:15

Verified launch forwards the raw worker-omp.ts extension. Its selection.ts -> signals.ts/records.ts import chain requires ajv@^8.17.1, which the native OMP loader cannot resolve in the reviewed source checkout. The retained unlinked native RPC log reports Failed to load extension: Cannot find package 'ajv@^8.17.1'. The integration reviewer observed that adding a temporary dependency link removes the error; the link is not part of the delivered implementation. A bundled harness bypasses this shipped loading path.

Impact: The OMP process can remain healthy and answer get_state, but the worker extension never registers its session_start handler or writes startup evidence. Verified launch cannot complete its handshake or release phase work on the documented native route.

Required change: Make the shipped extension dependency graph resolvable by the actual native host, or ship and launch a properly built artifact. Do not rely on manual checkout links. Validate the exact extension path produced by workerExtension without the temporary alias.

Validation: Read retained native-omp-loader-unlinked.log:1 and native-omp-loader.log in publication workflows/worktree-phase-delegation-04-launch/artifacts/evidence/review-result-0011/. Integration reviewer supplied the paired unlinked/linked native OMP RPC commands; no provider request was made. Verify extension registration and startup evidence, not only host exit code or get_state success.

### SPEC-02: P2

NO ADR. Ticket acceptance: "Start a runtime handshake before releasing phase work." Also: "Retain non-secret launch selection evidence through launch failure and prompt cleanup."

File: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts:81

saveCheck opens the final model-<stage>.json path with writeFile before its JSON is complete. waitCheck wakes on directory creation and readCheck immediately parses that visible file. Only ENOENT is retried, so an empty or partial publication aborts a valid handshake. Atomic fixture publication does not fix the production writer.

Impact: Valid startup/release handshakes intermittently fail with JSON Unexpected EOF, yielding false recovery and potentially exposing incomplete retained evidence after interruption.

Required change: Publish complete check records atomically while preserving exclusive immutable stage creation. Apply the same invariant to any concurrently consumed new selection evidence. Add a focused concurrent production writer/reader regression case.

Validation: Ran publication artifacts/evidence/review-result-0011/check-publication-repro.ts against the unmodified saveCheck and readCheck functions. A normal accepted startup record failed at attempt 421 of 500 with SyntaxError: JSON Parse error: Unexpected EOF; see check-publication-repro.log. The driver follows waitCheck's read/watch/read ordering. Bundling only resolves the installed Ajv dependency; no source changes, delayed-write injection, or provider calls.

## Integration validation

The required selection check and nine consumer files passed with a temporary ignored Ajv alias. The alias was removed after checks. No tracked dependency changed.

- Raw selection check: exit 1 before tests; missing ajv@^8.17.1.
- Linked selection check: exit 0; 19 tests and 200 assertions passed.
- Linked consumer checks: exit 0; 128 tests and 402 assertions passed across spawn, tern, session-context, records, runtime/runtime, launch, wait, omp-completion and resources.
- Total passing focused checks: 147 tests, 602 assertions.
- Actual native OMP raw worker extension, without alias: host exit 0, extension load failure. The host answered get_state but did not load the gate.
- Same native invocation with alias: no extension-load error. This isolates dependency availability; it does not prove a complete delegated handshake.
- Spec production publication reproduction: 500 trials; one Unexpected EOF at attempt 421. The driver intentionally exits 0 and logs failures.

Native argv:

```sh
omp --cwd /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch --mode rpc --no-ui --no-extensions --no-skills --no-rules --no-context-files --no-lsp --no-title --no-session --no-prewalk --model openai/gpt-4.1 --extension /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts
```

The reviewer piped one get_state RPC command to stdin under an eight-second timeout. Both hosts exited normally before that deadline. No provider request ran.

Publication reproduction argv:

```sh
mise exec -- bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-04-launch/artifacts/evidence/review-result-0011/check-publication-repro.ts
```

## Prior findings and acceptance coverage

Prior SPEC-1 is addressed for observed A→B→A transitions. The fix retains a journal cursor per caller session and replays explicit selections before current sampling. Historical activation entries form the baseline. Session identity mismatch fails the worker guard. Same-identity observations do not invent changes. Fallback/prewalk markers are excluded. The retained actual-host roundtrip validates supported journal APIs; this review does not claim a new real-host roundtrip.

Prior INTEGRATION-1 is addressed in fixtures. Same-directory temporary files and rename publish complete outputs and commands. Passing tests cover empty output, duplicate publication, blocked JSON, handoff content, sticky later guards and retained prior effects. SPEC-02 concerns the separate production check writer.

Fixtures cover OMP/Pi on Herdr TUI, Herdr desktop, Tern, tmux and Zellij. Preflight precedes resource allocation. Tests preserve aliases, quoted provider/model values, distinct delimiters, placement and evidence. Unsupported Claude/Codex/Zot capabilities and cross-agent inheritance fail explicitly. Generic no-selection sessions do not implement phase-policy wiring.

## Producer and consumer hazards

The native-selection producer passes a raw extension to a loader that cannot resolve its dependency chain. A healthy host does not prove gate activation. The check producer exposes an incomplete final path to its watched JSON consumer. Both defects block reliable verified launch. Atomic publication must preserve exclusive immutable stage creation; overwriting rename alone would weaken retained evidence.

No applicable ADR exists in the supplied index. Its only listed ADR concerns Pi Ink cleanup. Plugin versions agree at 0.1.60. Historical readers preserve prior bytes; consumer tests passed. Base-only advancement does not change this frozen-source verdict.

## Limits and resources

Both axes ran in fresh Tern/OMP sessions with separate review-axis/v1 contexts. Both results passed transport verification. Owned child blocks closed normally; post-close observations confirmed shutdown. Parent owns this reviewer pane.

No source, tests, configuration, tracker, projection or historical artifact changed. No full suite or provider request ran. No clean LSP/typecheck claim is made. The previous bundled harness does not excuse actual native loader failure.

## Evidence

Evidence is under artifacts/evidence/review-result-0011/. The phase result binds logs and support scripts by checksum. No separate evidence run is invented. Full findings remain in this immutable review artifact.

