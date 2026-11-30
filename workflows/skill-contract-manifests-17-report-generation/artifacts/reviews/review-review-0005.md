# Formal worktree review

Verdict: **FAILURE**. Standards: one P2 blocker. Spec: one P2 blocker. Both axes identify the same resource-validation gap.

## Review identity

| Field | Value |
| --- | --- |
| Ticket | tracker/tickets/skill-contract-manifests-17-report-generation.md |
| Initiative | tracker/initiatives/skill-contract-manifests/index.md |
| Source branch | feature/skill-contract-manifests-17-report-generation |
| Base branch | master |
| Source commit | f1ad37f1215e34f54ca0e41781888ade81da0d5b |
| Source tree | 8dfc387bc236d0bac0345e281af6b9a1fd868a3c |
| Review base | b73840bb46b1bcbfc52841574fa229f6795c8735 |
| Timestamp | 2026-11-30T00:39:46.243Z |
| Source worktree | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-17-report-generation |
| Publication checkout | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles |
| Reviewer session | herdr-app:t2vm |

Diff: `git diff b73840bb46b1bcbfc52841574fa229f6795c8735...f1ad37f1215e34f54ca0e41781888ade81da0d5b`. One source commit: f1ad37f1, feat: skill-contract-manifests-17-report-generation contracts.

## Changed scope

- **Repository path:** mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports
- **Repository path:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- **Repository path:** mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json

The source diff changes ten files. The two plugin changes only advance developer from 0.2.85 to 0.2.86. The implementation records identify commit hooks as their producer. The four v1 asset files are unchanged. Base-only workflow metadata and unrelated dirty work in the publication checkout are out of scope.

## Affected contracts

- **Owned report:** html-evidence-report/v1.
- **Evidence readers:** collect-evidence/v1 and collect-evidence/v2.
- **Feedback readers:** collect-feedback/v1 and collect-feedback/v2.
- **Portable assets:** Existing report v1 asset contract.

## Standards

### ST1 — Validate alternate image resources

Severity: **P2, blocking**. ADR: **NO ADR**.

Location: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts:62-69.

Rule: references/html-evidence-report-v1.md:30-34 excludes remote resources and requires portable local files. The skill's core shape requires reports to survive moving or zipping.

The new scan inspects only href and src. A valid image can retain its packaged src and add srcset="https://example.org/remote.png 2x". That URL never enters localReferences. The real owning validator returned exit 0 and printed "report validation: ok" for this report.

Required change: Validate every srcset candidate against the portable-file rules, or reject unsupported source-selection attributes. Cover remote, missing and escaping candidates. Apply the same boundary to other supported browser resource attributes.

Validation command: scripts/validate-report.ts <completed-report>/index.html, using the absolute installed or source skill script. Add the srcset above to one valid screenshot before invocation. Expect nonzero exit and unchanged report bytes.

Completion blocker: The validator advertises a self-contained report while allowing the browser to select unpackaged evidence. [INFERENCE] A high-density browser can display the remote candidate and lose it offline. This review proved validator acceptance, not a browser network request.

No additional baseline smells warrant a finding. Repository standards override the smell baseline. No report ADR exists in docs/adr/index.md; its only entry concerns unrelated Pi Ink cleanup.

## Spec

### SP1 — Preserve self-contained evidence across browser resource selection

Severity: **P2, blocking**. ADR: **NO ADR**.

Location: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts:62-69.

Requirement: Ticket acceptance says, "Preserve authored content, asset links, and self-contained report behaviour." The owned report definition also excludes remote resources.

The independent Spec axis found the same omitted srcset boundary. The original src remains local, so screenshot dimensions and existence checks still pass. The owning validator accepted the remote srcset case. The scan also ignores object[data] and video[poster]; those related cases were identified statically, not exercised.

Required change: Reject unsupported resource-bearing attributes or validate every browser-selected resource URL against the portable-file policy. Keep external HTTP(S) anchor citations allowed. Add a consumer-visible regression case through the owning validator.

Validation command: scripts/validate-report.ts <completed-report>/index.html after adding a remote srcset to a valid image. Expect rejection without changes. Then run mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test.

Completion blocker: Passing this validator does not establish the ticket's self-contained report boundary. SP1 and ST1 need one implementation correction, but remain separate axis findings.

The diff otherwise separates the report contract from evidence contracts. It adds HTML metadata and a read-only historical reader. It declares no conversions. No extra migration requirement applies.

## Integration checks

Required integration check:

~~~sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test
~~~

Observed: 18 passed, 0 failed, 75 assertions. The tests exercise generation, historical input, relocation, version rejection, unsafe links and byte preservation.

The installed skill-contracts router also passed validate --skill <source-writing-reports> and resolve --skill <source-writing-reports> --contract html-evidence-report/v1. All five referenced definitions resolved. Manifest production and acceptance lists remain separate. No upgrade procedure is declared.

## Owning-command observations

The review created a temporary report with new-report.ts from /tmp. It completed the template with three real 1x1 PNG files and an authored companion file. It then ran the actual validator and report-cli.ts, not imported helpers.

| Scenario | Exit | Observed result |
| --- | --- | --- |
| Actual new-report.ts generation | 0 | Creates a current report template |
| Completed current report | 0 | report validation: ok |
| Supported unversioned report | 0 | report validation: ok |
| Current report after relocation, CLI wrapper | 0 | All package SHA-256 values unchanged |
| Historical report after relocation, CLI wrapper | 0 | All package SHA-256 values unchanged |
| Current read-only validation with sorted SHA-256 inventory | 0 | All package bytes unchanged |
| Remote image srcset | 0 | Incorrectly accepted; ST1 and SP1 |
| Remote source srcset | 0 | Ignored by portability scan |
| Encoded local image URL shots/%31%30-example.png | 1 | Screenshot lookup reports missing file |
| Local image URL with ?rev=1 | 1 | Screenshot lookup reports missing file |
| Explicit html-evidence-report/v99 | 1 | Unsupported schemaVersion rejected |
| Direct validator --upgrade | 2 | Usage rejection |
| CLI validate --upgrade | 1 | Unknown flag; all package SHA-256 values unchanged |
| Generation into existing report | 1 | Refuses to overwrite |

Encoded or query-bearing image URLs still reach the older raw screenshot lookup. These observations do not establish a regression introduced by this diff. They are not additional blocking findings.

The initial scratch hash inventory used unsorted directory enumeration. It was not stable and is not evidence of mutation. The corrected sorted SHA-256 inventory was stable. Current validation, rejected CLI conversion and both relocated readers preserved every inventoried file.

## Reproduction

Generate and complete the existing template as in scripts/test/report-contract.test.ts:24-35. Keep all four assets, screenshots, the companion file and current metadata. On the first screenshot, change only this fragment:

~~~html
src="shots/10-example.png" srcset="https://example.org/remote.png 2x"
~~~

Invoke the absolute source scripts/validate-report.ts against that index.html. At the reviewed commit, it exits 0 with "report validation: ok". No remote image file is packaged. This is a boundary check beyond helper wiring.

## Hazards and limits

- **Acceptance risk:** Alternate browser resources bypass the new portable-file boundary.
- **Historical policy:** The unversioned v1-asset template remains read-only. Acceptance does not imply conversion. No conversion exists or is required for this slice.
- **External ownership:** Browser evidence and feedback retain their owner definitions. Ordinary prose and opaque images need no separate identifiers.
- **Visual limit:** This review exercised owning commands. It did not repeat the implementation's browser screenshot checks or claim browser rendering proof.
- **Source integrity:** Final git rev-parse confirmed the exact commit and tree above. Final porcelain status was empty. No source, tests, configuration, generated files, tracker or projections changed during review.

## Independent axes and shutdown

Standards ran in fresh child 566e9422-7a2f-401e-aff9-f06759519c07. Spec ran in fresh child 136709d1-889a-4dea-95cd-97885c54bfe8. Both received the exact source identity, diff and standards/spec inputs. Standards received the full smell baseline. Both returned one P2 blocker independently.

Both review-axis/v1 results passed result-delivery identity and hash verification and were acknowledged. Their panes were removed. Resource observations confirmed both owned OMP processes stopped. The app listing confirmed both axis tabs were absent. No owned service remains. The temporary report directory was removed.

Standards: **1 finding; worst P2**. Spec: **1 finding; worst P2**. Verdict: **FAILURE**.

