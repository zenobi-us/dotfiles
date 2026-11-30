# Independent formal review — attempt 3

Verdict: **FAILURE**. Standards: one Major blocker (ST3). Spec: one P2 blocker (SP3). Both axes identify the same URL-resolution mismatch.

## Review identity

| Field | Value |
| --- | --- |
| Ticket | tracker/tickets/skill-contract-manifests-17-report-generation.md |
| Initiative | tracker/initiatives/skill-contract-manifests/index.md |
| Source branch | feature/skill-contract-manifests-17-report-generation |
| Base branch | master |
| Frozen source commit | d56840e47ce9aa93d40558777fcd1b639745f22b |
| Frozen source tree | 0eba44115c640ac4293242f8f4cda47e5c45e836 |
| Review base commit | ac75ff35dee81e88ad39c0bdd5edf4898eb43a34 |
| Timestamp | 2026-11-30T03:54:52.760Z |
| Source checkout | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-17-report-generation |
| Publication checkout | /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles |
| Reviewer session | herdr-app:t2w3 |
| Parent start | events/review-start-0016.yaml |
| Latest completed fix | events/fix-complete-0015.yaml; events/fix-0014.yaml |

Full implementation diff: git diff ac75ff35dee81e88ad39c0bdd5edf4898eb43a34...d56840e47ce9aa93d40558777fcd1b639745f22b.
Latest fix diff: git diff 2d72b100cfc241914253d93eb5c275c7cc21e8f5..d56840e47ce9aa93d40558777fcd1b639745f22b.
Source commits: f1ad37f1 (contracts), 2d72b100 (portability), d56840e4 (attributes).

The inspector reported valid history and the exact clean frozen source. The recorded parent owner is live in the desktop. This is its assigned attempt, not a second dispatch.
Shared-context resolved repository-backed tracker and workflow records through the designated publication checkout. The only current ADR index entry concerns Pi Ink cleanup. No report ADR applies.

## Scope and contracts

- **Reviewed path:** mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports
- **Reviewed path:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- **Reviewed path:** mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json

- **Affected contract:** html-evidence-report/v1
- **Affected contract:** collect-evidence/v1
- **Affected contract:** collect-evidence/v2
- **Affected contract:** collect-feedback/v1
- **Affected contract:** collect-feedback/v2
- **Affected contract:** portable report v1 assets

Ten changed files cover the manifest, owner definition, template metadata, guidance, validator, public-command regressions, changelog and plugin versions. Marketplace and plugin versions agree at 0.2.88. No immutable v1 CSS or JavaScript asset changed.

The report manifest owns html-evidence-report/v1. External evidence and feedback definitions remain with their owners. Production and acceptance are separate. The existing evidence export remains collect-evidence/v2, not report HTML. There is no declared conversion or mutation command; this review requires no new migration API.

## Standards

Standards: FAILURE. One blocking documented-contract violation. NO ADR applies.

ST3 — Major — scripts/validate-report.ts:100–112,163–175 (under writing-reports).
Standard: references/html-evidence-report-v1.md, “Structure and portable files”: local links resolve after URL decoding; screenshots use their real dimensions.
Static trace: the new portability pass percent-decodes each URL pathname. The screenshot pass instead joins attrs.src directly to the report directory. For an existing shots/10-example.png referenced as shots/%31%30-example.png, portability succeeds, but screenshot validation checks the nonexistent literal percent-encoded filename. A browser resolves the existing image. HTML entity decoding does not correct this inconsistency. This blocks encoded screenshot paths in both current and historical reports.
Required change: use the same decoded, fragment/query-stripped local pathname for screenshot existence and size checks. Preserve the authored HTML. Add a public-command regression with a percent-encoded screenshot path and complete-package byte equality.
Validation command: scripts/validate-report.ts <completed-report-with-percent-encoded-img-src>/index.html; expect success and unchanged package hashes.

Reviewed the complete implementation diff and the attribute-decoding fix. The manifest separates report ownership from evidence contracts. Plugin and marketplace versions agree. No immutable v1 asset file changes appear in the diff. No separate smell finding.

Static review only. No builds, lint, tests, formatters or runtime scenarios ran, as instructed. The validation command above is proposed, not executed.

ST3 full location: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts:102 and :163–175. Severity: Major, blocking. ADR: NO ADR.

Completion blocker: the newly documented report reader promises local URL decoding, but screenshot validation uses a different pathname. It can reject a packaged screenshot that the portability pass accepts. This is a contract-completion finding, not a claim that the older screenshot lookup was introduced by this diff.

## Spec

FAILURE: one P2 Spec blocker (SP3). Inspected the complete pinned diff, initial implementation, portability changes, final attribute-decoding fix, generator, CLI consumers, template, owner definitions, guidance, and tests. HEAD and tree match the supplied pins. Separate manifest ownership, HTML metadata, explicit historical detection, external contract references, and unchanged v1 asset scope are present. Attribute decoding addresses the named encoded refresh and future-metadata cases in the inspected code. SP3 remains a static inference; no runtime reproduction or test result is claimed. Build, lint, tests, and formatters were not run, as requested. No source, tracker, projection, or review artifact was changed.

### SP3 — Preserve authored encoded screenshot paths

Severity: P2, blocking. ADR: NO ADR.
Location: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts:102 and :163–175.

Requirement: ticket acceptance says, “Preserve authored content, asset links, and self-contained report behaviour.” The assigned review acceptance also says, “Preserve external anchor citations and authored encoded paths.” The owned definition requires local links to resolve “including after URL decoding and symlink resolution.”

Description: [INFERENCE from the pinned code] the portability loop resolves shots/%31%30-example.png to shots/10-example.png. The screenshot loop instead joins the original percent-encoded attribute to the package directory. It therefore checks a different filename. Both current and historical readers use this loop. HTML entity decoding does not resolve percent-encoded URL pathnames.

Required change: use one consistent local URL pathname for portability, screenshot existence and image-size checks. Retain the authored HTML bytes. Cover current and historical reports with an encoded screenshot URL and whole-package hash equality.

Validation command: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts <completed-report-with-percent-encoded-img-src>/index.html. Expect exit 0 with and without schemaVersion metadata. Then run the scoped test command below.

Reason blocking: the declared reader does not meet the explicit authored-path acceptance requirement. Rejecting this valid packaged reference is not a safety requirement. The correction does not require accepting remote resources or adding another markup feature.

## Prior finding disposition

| Prior finding | Disposition on frozen source | Evidence |
| --- | --- | --- |
| ST1 / SP1 | Corrected for reported alternate-resource cases | Actual commands reject remote image srcset and historical object[data]; all package hashes unchanged |
| ST2 / SP2 | Corrected for reported encoded metadata and refresh cases | Actual commands reject encoded future metadata and encoded refresh; supported encoded attributes pass |

The earlier review artifact recorded rejection of a percent-encoded screenshot URL as an observation, but did not make it blocking. This independent attempt does not inherit that classification. The explicit authored-path requirement and the new owner definition make the inconsistent reader a completion gap. The older raw lookup is unchanged; no new regression is claimed.

The known failing percent-encoded screenshot probe was not rerun merely to confirm it. ST3 and SP3 are static findings on the exact current code. No new runtime result is claimed for that probe.

## Verification

All final checks ran after both independent static axes completed.

| Check | Exit | Observed result |
| --- | --- | --- |
| mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test | 0 | 58 tests pass; 0 fail; 236 assertions |
| mise exec -- bun /tmp/report-review-0017-smoke.ts | 0 | Actual generator, direct validator and CLI wrapper scenarios passed |
| skill-contracts/scripts/router.ts validate --skill <absolute-source-writing-reports> | 0 | Manifest and all five definitions resolve |
| skill-contracts/scripts/router.ts resolve --skill <absolute-source-writing-reports> --contract html-evidence-report/v1 | 0 | Resolves the owned report definition from /tmp |

The smoke invoked public executables from /tmp. It generated and completed a temporary report with three real 1x1 PNG fixtures and authored companion files. Fixture pixels prove file and dimension handling, not application acceptance.

| Owning-command scenario | Exit | Package bytes |
| --- | --- | --- |
| Actual generation | 0 | New temporary package |
| Completed current direct validation | 0 | Unchanged |
| Completed historical CLI validation | 0 | Unchanged |
| Relocated current CLI validation | 0 | Unchanged |
| Relocated historical direct validation | 0 | Unchanged |
| Encoded supported metadata, report class, asset paths, image path and external citation | 0 | Unchanged |
| HTML-encoded ampersand companion path and percent-encoded space companion path | 0 | Unchanged |
| Encoded future metadata | 1 | Unchanged |
| Encoded refresh through CLI | 1 | Unchanged |
| Remote alternate image srcset | 1 | Unchanged |
| Historical embedded object resource | 1 | Unchanged |
| Unknown explicit report version | 1 | Unchanged |
| Unsupported direct --upgrade | 2 | Unchanged |
| Generation into existing destination | 1 | Unchanged |

Each validation compared a sorted whole-package SHA-256 inventory before and after. The relocated package validated after removal of the original directory. No metadata was added to prose or opaque images. Temporary reports were removed. The throwaway smoke script is not a domain output.

No new browser screenshot was captured. This review changes no rendered surface. Current verification proves command behavior and package preservation, not visual style or browser acceptance.

## Integration hazards

The parent start records no hard blocker for isolated read-only review. Plugin-version overlaps on other branches do not contend with this source review. The global inventory limitations concern unrelated stale copies, a missing prototype checkout and historical journals. They do not establish report compatibility.

Integration must compare the current master with the frozen review base. Reassess plugin publication versions and affected producer/consumer contracts. Run at least:

~~~sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test
~~~

This verdict binds only d56840e47ce9aa93d40558777fcd1b639745f22b, tree 0eba44115c640ac4293242f8f4cda47e5c45e836. Base advancement alone does not invalidate that source identity. No integration, merge, push, ticket mutation or projection update was performed.

## Independent sessions and cleanup

| Axis | Fresh run | Typed result SHA-256 | Closure |
| --- | --- | --- | --- |
| Standards | 7785770b-8e6d-486c-a2a0-eff37d20b86d | 435854b58566d90b14fc79f4dca01a316e63c76e05b906d13897c19cedd64cd5 | Acknowledged; tab removed; process shutdown confirmed |
| Spec | 96194795-6c86-4854-8ad4-a2f05cb9ade0 | ca3b516f21c97a40dd321a79c82cf4e61f4ac2dd72b00caa8dadce000cdeb4f1 | Acknowledged; tab removed; cleanup_pending |

Both axes used fresh depth-2 sessions in the existing source workspace. Their typed review-axis/v1 results match the frozen source and were verified before acknowledgement. Desktop inspection confirms both child tabs are absent and the review workspace remains open.

Spec residual identity at 2026-11-30T03:53:45.235Z: run 96194795-6c86-4854-8ad4-a2f05cb9ade0; PID 2268101; boot 5991de78-8389-4819-a4c0-3afc5e717e55; start ticks 9968601; command omp; observer state running; shutdown pending. Normal child closure did not confirm shutdown. No additional signal was sent. The parent owns any approval and cleanup. This does not delay publication of the review verdict.

## Outcome

Standards: one Major blocker. Spec: one P2 blocker. Keep both axis IDs; one implementation correction can resolve both. Prior ST1/SP1 and ST2/SP2 cases pass their corrected-case checks. ST3/SP3 remain open. Verdict: FAILURE.

