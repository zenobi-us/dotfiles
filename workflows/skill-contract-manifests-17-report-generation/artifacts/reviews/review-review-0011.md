# Formal worktree review — attempt 2

Verdict: **FAILURE**. Standards: one P2 blocker. Spec: one P2 blocker.

## Review identity

| Field | Value |
| --- | --- |
| Ticket | tracker/tickets/skill-contract-manifests-17-report-generation.md |
| Initiative | tracker/initiatives/skill-contract-manifests/index.md |
| Source branch | feature/skill-contract-manifests-17-report-generation |
| Base branch | master |
| Source commit | 2d72b100cfc241914253d93eb5c275c7cc21e8f5 |
| Source tree | eaa29312183904b1d7a433aa07c0ddba7d5e8f76 |
| Review base commit | d46288f222c4e85b64a147b6883a4134bc6dcadf |
| Timestamp | 2026-11-30T02:15:00.303Z |
| Source worktree | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-17-report-generation |
| Publication checkout | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles |
| Reviewer session | herdr-app:t2vt |
| Reviewer run and operation | 5bde96db-75e3-4df8-9c6e-050af54015f3 |
| Parent receipt | review-start-0010 |

Full diff: `git diff d46288f222c4e85b64a147b6883a4134bc6dcadf...2d72b100cfc241914253d93eb5c275c7cc21e8f5`.
Fix diff: `git diff f1ad37f1215e34f54ca0e41781888ade81da0d5b..2d72b100cfc241914253d93eb5c275c7cc21e8f5`.
Both were inspected. Source commits: f1ad37f1 (report contracts) and 2d72b100 (portability fix).

## Scope and contracts

Changed scope:

- **Report owner:** mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports.
- **Marketplace metadata:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json.
- **Developer metadata:** mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json.

The ten-file originating diff and seven-file fix include no changes to the four immutable v1 assets. Plugin versions advance together from 0.2.85 to 0.2.87. Base-only workflow records are not implementation changes. Unrelated dirty website and browser-evidence work in the publication checkout were not changed.

Affected contracts: html-evidence-report/v1; collect-evidence/v1; collect-evidence/v2; collect-feedback/v1; collect-feedback/v2; portable report v1 assets.

Read the ticket, complete initiative, CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md and docs/adr/index.md. No relevant report ADR exists. The index contains only the unrelated Pi Ink cleanup decision. Prior implementation/fix events and both immutable draft snapshots were inspected through their workflow provenance. The inspector reported valid history and exact clean frozen source. Its generic unknown-ownership warning is covered by the explicit live-parent authorization in review-start-0010 and this assigned fresh review session.

## Standards

The fresh Standards static axis returned no findings. The reviewer then found this blocker through actual owning-command and browser checks.

### ST2 — Decode HTML attribute values before resource-policy decisions

Severity: **P2, blocking**. ADR: **NO ADR**.

Location: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts:64-65.

Rule: references/html-evidence-report-v1.md:45-51 and references/markup.md:9-16 reject meta refresh and unsupported browser resource constructs. The report contract excludes remote resources and requires a portable package.

The new refresh guard compares HTMLRewriter.getAttribute("http-equiv") directly with "refresh". This API leaves character references encoded. Add this element to the head of a completed valid report:

~~~html
<meta http-equiv="refr&#x65;sh" content="0;url=https://example.org/">
~~~

The actual validate-report.ts command returned exit 0 and "report validation: ok". A sorted SHA-256 inventory showed no package changes. Chromium DOMParser read the same attribute as "refresh". A separate live Chromium document with the same encoded attribute navigated to about:blank#encoded-refresh. No remote request was needed for that browser proof.

Required change: Decode HTML character references before semantic attribute-value decisions, or reject unsupported encoded constructs conservatively. Apply the same policy to the related metadata and URL interpretation. Keep external HTTP(S) anchor citations supported. Add public-command regression coverage for encoded refresh without writes.

Validation command: invoke the absolute source scripts/validate-report.ts on a completed report containing the element above. Expect nonzero exit and unchanged package hashes. Then run the scoped integration suite below.

Blocking reason: The validator accepts a browser-active navigation construct that the newly documented supported vocabulary rejects. The report can leave its packaged evidence automatically. This is a concrete bypass in the portability fix, not a request to add more browser features.

No other maintainability heuristic warrants a finding. Repo standards override the smell baseline.

## Spec

The fresh Spec static axis returned no findings. The reviewer then found this blocker through an actual owning command and browser interpretation.

### SP2 — Do not treat encoded explicit metadata as historical input

Severity: **P2, blocking**. ADR: **NO ADR**.

Location: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts:49-55,81-83.

Requirement: The initiative says, "An unknown explicit identifier is not a legacy candidate." It also requires unknown explicit identifiers to reject interpretation-dependent operations. The owned report definition says, "It never falls back to historical detection after an explicit identifier."

Replace the generated metadata with:

~~~html
<meta name="schemaVers&#x69;on" content="html-evidence-report/v99">
~~~

The owning validate-report.ts command returned exit 0 and "report validation: ok". Package hashes stayed unchanged. Chromium DOMParser returned name "schemaVersion" and content "html-evidence-report/v99" for these exact bytes. The validator compares the encoded name literally, collects no explicit version, and accepts the report through its unversioned reader.

Required change: Recognize metadata by its decoded HTML attribute value before version selection. Unknown, duplicate, misplaced or incomplete explicit metadata must reject rather than become historical input. Add public-command coverage for encoded names and versions. Keep the historical reader read-only.

Validation command: invoke the absolute source scripts/validate-report.ts on a completed report containing the metadata above. Expect nonzero exit for the unsupported version and unchanged package hashes. Then run the scoped integration suite below.

Blocking reason: A browser-visible explicit future identifier bypasses the contract compatibility gate. Correct metadata selection is part of the requested report contract, not optional syntax expansion.

The remaining contract separation is coherent. The manifest references evidence/feedback owners, declares production independently from acceptance, and declares no conversions. No new migration API is required. Ordinary prose and opaque images stay exempt.

## Prior finding disposition

ST1 and SP1 against f1ad37f1 are **resolved for their reported cases**. The current source rejects remote image srcset, missing source srcset, escaping video poster, local object data and historical local srcset. External HTTP(S) citations still validate. The prior FAILURE remains historical and is not inherited. ST2 identifies a different encoded refresh bypass in the same resource boundary; SP2 identifies an independent explicit-version bypass.

## Verification

Required integration check:

~~~sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test
~~~

Observed against the frozen source: **43 passed, 0 failed, 174 assertions**, two files. Both static axes completed before this suite or runtime probes ran. No source, tests, config or generated files were edited.

The installed skill-contracts router passed validate --skill <absolute-source-writing-reports> and resolve --skill <absolute-source-writing-reports> --contract html-evidence-report/v1, both from /tmp. All five definition references resolved; upgrades is empty.

Actual owning-command smoke used new-report.ts, validate-report.ts and report-cli.ts. Generation created a current template in /tmp. The reviewer completed it with authored companion prose and real 1x1 PNGs, relocated the package and removed the original. Read-only validation preserved the sorted SHA-256 inventory of every file.

| Scenario | Exit | Observation |
| --- | --- | --- |
| Generate current template | 0 | Current HTML metadata present |
| Relocated current, report-cli.ts validate | 0 | Package bytes unchanged |
| Unversioned historical, direct validator | 0 | Package bytes unchanged |
| External HTTPS citation | 0 | Package bytes unchanged |
| Remote image srcset | 1 | Unsupported resource; bytes unchanged |
| Missing source srcset | 1 | Unsupported resource; bytes unchanged |
| Escaping video poster | 1 | Unsupported resource; bytes unchanged |
| Local object data | 1 | Unsupported resource; bytes unchanged |
| Historical local srcset | 1 | Unsupported resource; bytes unchanged |
| Plain unknown explicit version | 1 | Unsupported metadata; bytes unchanged |
| Direct --upgrade | 2 | Usage rejection; bytes unchanged |
| Generation into existing package | 1 | Refuses overwrite; bytes unchanged |
| Hex-encoded unknown metadata name | 0 | Incorrect acceptance; SP2 |
| Hex-encoded meta refresh | 0 | Incorrect acceptance; ST2 |

Initial decimal-entity probes were rejected by the old raw-colour heuristic, not the relevant semantic checks. Hex-entity probes isolate the actual HTML interpretation gaps. Previously reported encoded/query-bearing image failures were not rerun. Chromium proved decoded metadata and active refresh navigation; no full report visual acceptance or external network request is claimed.

Runtime commands were launched by:

~~~sh
mise exec -- bun /tmp/report-review-attempt2-smoke.ts
mise exec -- bun /tmp/report-entity-probe.ts
~~~

Both driver commands exited 0 and recorded each owning command's actual exit code. The encoded boundary fixture copied the retained implementation report into a new temporary directory; no retained evidence was changed. Both temporary package directories were removed in finally blocks. The browser tab was closed.

## Contract hazards and integration

The report boundary must use browser-equivalent HTML attribute values before selecting versions or blocking resources. That correction must retain the existing read-only and package-preservation guarantees. Immutable v1 assets and externally owned evidence records remain unchanged.

Plugin publication versions overlap other isolated streams. Reassess the current master metadata and affected contracts during integration. A passing frozen-source check would not prove compatibility with later base movement. Required integration scope remains the exact report-suite argv above.

## Independent axes and resource handoff

Standards ran in fresh depth2 run 1307ffb3-4ca0-43fa-8635-bb58894e2dff. Its typed review-axis/v1 result used axis "static" and explicitly identified the Standards brief and smell review. Spec ran in fresh depth2 run 23f03c10-2450-4df8-ad82-dcc53a4e5fd4 and returned axis "spec". Both received the frozen source, full diff commands, ticket/initiative, standards and compatibility context. Neither inherited a verdict. Both static results had no findings. ST2/SP2 are this independent reviewer's subsequent runtime findings, not attributed to those children.

Both typed results passed result-delivery schema, run/operation and hash verification. They were acknowledged with hashes e830bb693b6fa0429f76953270ad967816fbafd7afe1a0711efb5a06c8d4f77c and 1dadc0c002c6de6e06076fd0d2e76f66605f9c35c676e40a0ae06e6ef411a5d1. Both axis terminals were killed/removed through the documented pane lifecycle. herdr-app ls confirmed their tabs absent and this source space retained only the reviewer tab.

Spec process shutdown is confirmed. Standards cleanup remains pending: OMP PID 2128778, boot ID 5991de78-8389-4819-a4c0-3afc5e717e55, start ticks 9363819. Resource observation at 2026-11-30T02:13:15.932Z still reported it running after pane removal. No additional signal was sent. The parent explicitly instructed preservation of this process and immediate verdict publication; it owns approval and cleanup. This cleanup state is separate from the domain FAILURE verdict.

Standards: **1 finding; worst P2**. Spec: **1 finding; worst P2**. Verdict: **FAILURE**.

