# Release metadata review

## Verdict

SUCCESS. Standards: zero findings. Spec: zero findings. No blocking defect remains.

## Scope and identity

Ticket: tracker/tickets/skill-contract-manifests-35-release-metadata.md. Initiative: tracker/initiatives/skill-contract-manifests/index.md.
Source branch: feature/skill-contract-manifests-35-release-metadata. Base branch: master.
Frozen commit: b213c49773e23721b4971704939953243688b7c4.
Frozen tree: 7420778732b66fa8a0efdaa58abc5432ba89a4ef.
Review base: 700c6102073ed2aed3715f51ed2789a013da51de.
Original producer/consumer pin: 32f03b1de98d9a5de018ab21106e22fbc6395c65.
Timestamp: 2026-12-04T09:36:49.008Z.

Reviewed the full original owner implementation and its validation fix, not only the latest commit. The source was clean at entry and exit. Source and publication checkout share /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. Base-only workflow evidence differences do not represent removed implementation. Publication remains outside the frozen source.

Changed scope: mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions; mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json; mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json. Affected contracts: publish-metadata/v1, publish-metadata-legacy/v1, skill-contract-manifest/v1.

## Authoritative evidence

Read the canonical ticket, initiative, domain context and ADR index, implementation/start receipts, immutable implementation draft, approved owner-request-18 recovery assessment, executable source and actual consumers. Compared the pinned original producer and npm consumer directly. The sole indexed ADR covers unrelated Pi Ink cleanup. NO ADR applies to this owner.

The delivered payload has seven source-derived fields plus current schemaVersion. The release version remains version. The proposal's component field and component-tag policy are not delivered. Native channel, SHA, Actions, Release Please and Moon formats remain external. Production and historical acceptance are independent; no upgrade exists. Metadata is read-only input. The guide uses PUBLISH_METADATA coherently and separates the unimplemented proposal. Pages remains unchanged.

## Standards

No blocking documented-standard violation or material baseline code smell found. Reviewed all 13 changed files for ticket tracker/tickets/skill-contract-manifests-35-release-metadata.md. Compared executable producer and consumer changes against source commit 32f03b1de98d9a5de018ab21106e22fbc6395c65.

The manifest separates production from acceptance, uses owner-local definitions, and declares no upgrades. Contract identity uses schemaVersion; version retains its release meaning. Native Actions, Release Please, and Moon formats remain external. The guide distinguishes delivered source-path tags from the separate component-tag proposal.

The shell tools use strict mode, quoted values, script-relative sibling commands, and shared preflight before environment output, package mutation, or npm publication. The resolver retains original channel, branch, first-parent distance, source-path tag, and run-attempt computations. The npm wrapper retains the original publication command and limits version mutation to next. No extra general-purpose abstraction is needed.

The Moon test task stays in moon.yml and declares changed executable inputs. Bats fixtures isolate HOME and packages, replace npm with a network-free command, and inspect persisted values, byte preservation, rejected writes, and publication calls. Plugin and marketplace versions agree at 0.2.96.

Standards sources: loaded repository instructions; CONTEXT-MAP.md and CONTEXT.md; docs/agents/domain.md; canonical initiative decisions; skill-contracts manifest rules; bats-testing; and adding-new-tasks. The ADR index lists only the unrelated Pi Ink cleanup decision. NO ADR applies.

This is a static Standards verdict. The parent owns runtime checks and the final combined review verdict.

Independent run: 62e1595f-075e-4e3b-9f14-c6bd6fc36840. Fresh non-focusing tab: skill-contract-manifests-35-release-metadata · Standards. Typed result identity and hash verified, acknowledged, and tab removed. Shutdown confirmed.

## Spec

No blocking specification defects found in the complete owner change. Reviewed the canonical ticket, initiative, owner-request-18 provenance, domain context, ADR index, all changed owner files, and plugin/marketplace version changes. Compared the original executable producer and npm consumer at 32f03b1de98d9a5de018ab21106e22fbc6395c65.

The implementation preserves the actual seven-field source-derived payload. It adds schemaVersion without treating the release version as contract identity. Source-path tags, latest/next policy, main/release bump rules, first-parent distance, and run-attempt construction remain unchanged. The proposal is explicitly separated from delivered behavior. Native workflow, Release Please, Moon, channel, and verified-SHA formats remain external.

Production and acceptance declarations are independent. The owner produces publish-metadata/v1 and accepts current metadata plus explicitly detected unversioned historical metadata. There is no upgrade declaration. Reserved identity conflicts and unsupported explicit identities fail rather than falling back to historical interpretation. Unknown non-identity extensions remain untouched.

The export consumer completes metadata, target, channel, version, and distance checks before emitting native environment lines. The npm consumer repeats preflight and verifies the authored package version before package mutation or publication. Metadata version overrides conflicting environment values. Latest publication preserves package bytes; next changes the isolated package version. Pages does not consume this metadata and remains unchanged.

Guidance, definitions, consumer examples, Moon task inputs, and isolated behavioral fixtures cover the delivered boundary. No relevant release-metadata ADR exists. Runtime checks and public manifest resolution belong to the parent review. This axis verdict records static specification review, not runtime acceptance.

Independent run: 35240624-06f7-4624-a4ed-cc7815f901a7. Fresh non-focusing tab: skill-contract-manifests-35-release-metadata · Spec. Typed result identity and hash verified, acknowledged, and tab removed. Shutdown confirmed.

## Findings

None. Compact finding index: empty. No ADR violation or unaddressed acceptance criterion found.

## Runtime checks

Both required exact integration commands passed with exit 0:

1. mise exec -- node /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/review-start-0004/integration-smoke.mjs
2. mise exec -- bun --install=fallback mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions

The public validator resolved every current/historical declaration. It confirmed produces [publish-metadata/v1], accepts [publish-metadata/v1, publish-metadata-legacy/v1], and no upgrades.

Repeated actual owning smoke with new immutable snapshots. It ran the real Moon deployment:test task, original producer self-checks and seven real Bats cases. It executed both the current producer and the genuine pinned historical producer. Both records passed export/npm consumption. It checked saved metadata bytes, retained authored package properties, environment override precedence, and refusal before package writes or extra npm calls. Only a strict network-free fixture npm ran.

Additional disposable real-Moon producer fixture passed main and release/* next rules, latest, retry attempt, exclusion of prerelease stable tags, source-path tags and first-parent distance through a real side-branch merge. Distance was 2, not total commit count 3. Main versions were 1.3.0-next.2.1 and 1.3.0-next.2.2. Release version was 1.2.4-next.2.3. Latest remained 1.2.3.

Bats exercised current/historical inputs, latest byte equality, unknown/conflicting identities, malformed records, unsafe native environment text, target/channel/source-version mismatch, concatenated JSON, missing metadata and refusal-before-side-effect. No real npm publication, GitHub mutation, tag/release push or deployment occurred. Disposable fixtures were removed.

Full argv, exit, stdout, stderr and current/historical/package snapshots are under artifacts/evidence/review-0005. integration-1.json and integration-2.json bind exact required checks. owning-smoke.json and owning-smoke/smoke-checks.json bind actual owner calls. policy-scenarios.json retains the additional real-Moon policy command transcript. axis-runs.json retains both launch identities. All retained files are checksum-bound by the receipt.

## Limits and resource state

No compiler, build, formatter, LSP typecheck or live GitHub Actions execution was needed or performed. The changed executable surface is Bash/jq/Node with Moon/Bats integration. Hosted release authority and workflow deployment were not exercised. The proposal is not an implemented workflow.

No source, test, configuration, tracker or projection edits occurred. All unrelated user paths were preserved. Both owned axis tabs were normally removed, and their resource shutdown is confirmed. No raw process signal was sent. No test service remains. Reviewer agent PID 1770375 and its JS eval worker PID 1772127 remain owned runtime resources until parent closure; boot 5991de78-8389-4819-a4c0-3afc5e717e55, start ticks 46565981 and 46572578. This is cleanup pending, not a code-acceptance blocker. No new live LSP mux or retained broker was observed.

## Handoff

Parent owns authoritative result validation, reviewer closure, phase completion, tracker/projection updates, integration and publication. This review approves only the exact frozen commit/tree above.

