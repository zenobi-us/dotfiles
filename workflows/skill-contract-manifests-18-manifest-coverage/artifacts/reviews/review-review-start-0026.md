# Ticket 18 independent review

Timestamp: 2026-12-24T11:23:53Z. Authorized phase: review. Phase start: review-start-0026, attempt 2.

## Outcome

Blocked. No usable overall verdict is issued. The source was clean at authorization. A final check found an unrelated modified file: `mise/conf.d/shells-tern/config/settings.json`. HEAD and its tree remain frozen. The review preserves this change. The dispatcher confirmed preservation and requested a blocked, no-verdict result. Axis findings remain evidence, not authorization for fixes or integration.

## Scope and identities

- Canonical ticket: `tracker/tickets/skill-contract-manifests-18-manifest-coverage.md`; backend: local-markdown.
- Canonical initiative: `tracker/initiatives/skill-contract-manifests/index.md`.
- Publication and context checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`.
- Source checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-18-manifest-coverage`.
- Source branch: `feature/skill-contract-manifests-18-manifest-coverage`; base branch: `master`.
- Frozen source commit: `23552e8398f162889159fc35c18b73b41bd905cc`.
- Frozen source tree: `a597a10b6d10eea663f55eb5ba261419c7ab979d`.
- Frozen review base: `fbf2485ac759c0639b74bc84deb36048e68fb7d9`.
- Three-dot merge-base: `6759dc5760b695f580eb6fee624248be18e1b64c`.
- Changed scope: `mise/conf.d/devtools-agent/bundles`.
- Affected contracts: `skill-contract-manifest/v1`, maintained-skill contract production and acceptance, authoritative definition discovery, and `pixelcore-plan/v1`.

The actual comparison was `git diff fbf2485ac759c0639b74bc84deb36048e68fb7d9 23552e8398f162889159fc35c18b73b41bd905cc`. The separate code-review comparison used three dots between those commits. The latter isolates source-branch changes from later base changes. Neither comparison used moving master. The canonical context advanced to `6945de316096eaa86bf58fa9a7c37e28ddd603f2` during review. This base-only movement does not alter the frozen source. Both checkouts resolve to the same real Git common directory, the publication checkout's `.git`.

## Authority and retained coverage

The review consumed the canonical implementation result `events/start-result-a08e5aeb-cd3e-4105-933b-ad29ab267491.yaml`, completion `events/start-complete-0023.yaml`, its PR draft snapshot, assessment, inventory and coverage. All references below are within `workflows/skill-contract-manifests-18-manifest-coverage` unless stated otherwise.

The retained coverage names the exact frozen commit and tree. It records 252 existing source skills with valid manifests. Base and installed observations recorded 46 valid and 206 missing manifests. These are retained observations, not a new deployment audit. This review verified 415 source input hashes and both installed validator hashes against that evidence; all matched. The prior assessment SHA-256 remains `8df7fcb090ace41b524fb1697e2ce3fe97ace9b255903fe0a7cbbc04fdc6c7cd`. It preserves 148 skills with notes, including 124 external-format mapping notes. Structural file coverage does not establish complete contract coverage.

Current coverage: `artifacts/evidence/start-result-a08e5aeb-cd3e-4105-933b-ad29ab267491/coverage.json`, SHA-256 `5cb208f0dda0e7bbedee25f20b6fc30d1181059599c8c36032c74711a6430ad7`. Current inventory: the same directory's `inventory.json`, SHA-256 `ccebeda27eadc00474955401af58f1ae96ed87e8242609b7f09875c7f4c02514`.

Pixelcore ticket 40 is canonically completed. Its owner finish is `workflows/skill-contract-manifests-40-pixelcore-plan/events/finish-complete-0021.yaml`. The imported manifest and definition came unchanged from owner commit `e0975399d43bf2f2098fc250fe4383bab9e674e3`. Website ticket 41 is completed. The website owns its persisted `docs.json` reader; the installed guidance skill does not. Those closed owner observations are not current blockers. Proxmox wrapper persistence remains unestablished. No new persistent owner is invented from that uncertainty.

## Independent reviewers

Both reviewers used verified OMP 19.7.0 releases of `openai-codex/gpt-6.1-sol` at depth 2. They did not execute worktree phases. Separate transient caller-approved targets held their prose. The phase result target was not reused. Both reports passed transport identity/hash checks and frozen-commit binding. Both results were acknowledged. Parent-owned Tern closure then confirmed that both reviewers' two owned processes had stopped.

- Standards run: `a69533d5-42a6-48c5-9efd-37599adaa689`; session `01a2a7c5-d53b-759a-86cd-ce5c2ba378ca`; activation `d68bd2e5-5081-4a89-8c2d-784b3277c117`; revision 1. Report payload SHA-256: `7862679bdb4487ddc9e6908d46825c465578f188ed288cb42cbb8bdfa578e23c`. Shutdown confirmed at `2026-12-24T11:22:33.255Z`.
- Spec run: `d78b97cb-1532-4aca-98d9-e9c48fd6f749`; session `01a2a7c5-d53b-711d-baa1-7f1e277993f2`; activation `d4063d16-5069-4f2c-9bdb-e982f73c1b1f`; revision 1. Report payload SHA-256: `4188d868c48d0bf2ef1f892ee3bef7145d855a2124507f8db7f3bb667e44676f`. Shutdown confirmed at `2026-12-24T11:22:33.647Z`.

The following reports retain each axis's meaning and severity. The Spec axis's FAILURE label is its own conclusion, not a usable overall worktree verdict on dirty source.

## Standards

STD-1 — HIGH, blocking, documented-standard violation; NO ADR.

Files: mise/conf.d/devtools-agent/bundles/developer/skills/browsers/chrome-devtools/contracts.json:4-5; chrome-devtools-cli/contracts.json:4-5; cookie-debugging/contracts.json:4-5; debug-optimize-lcp/contracts.json:4-5; memory-leak-debugging/contracts.json:4-5. The latter four paths share the first file’s browsers directory.

Each hunk declares `produces: ["chrome-devtools-mcp-result/v1"]` and `accepts: ["chrome-devtools-mcp-request/v1"]`. These skills are clients, not MCP servers. Their SKILL.md workflows construct tool calls and inspect returned snapshots, network requests, traces or heap results. For example, cookie-debugging instructs: “Call get_network_request” and then inspect its response.

Rule: agent-core/skills/skill-contracts/references/manifest.md, Collections, defines produces as output identifiers and accepts as supported input identifiers. SKILL.md, Boundaries, requires independent input/output declarations; definition discovery proves neither. The declarations reverse the client boundary. Compatibility discovery therefore advertises the wrong producer and omits the actual result reader. The neighbouring troubleshooting manifest and figlens manifest use the client direction correctly.

Required change: declare chrome-devtools-mcp-request/v1 as produced and chrome-devtools-mcp-result/v1 as accepted in all five manifests. Preserve the upstream definitions and external bytes.

Concrete validation, from repository root:
`B=mise/conf.d/devtools-agent/bundles/developer/skills/browsers; C=mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts; for s in chrome-devtools chrome-devtools-cli cookie-debugging debug-optimize-lcp memory-leak-debugging; do "$C" validate --skill "$PWD/$B/$s" && jq -e '.produces == ["chrome-devtools-mcp-request/v1"] and .accepts == ["chrome-devtools-mcp-result/v1"]' "$B/$s/contracts.json" || exit; done`

No additional documented violations or baseline smells established. Repeated manifest fields follow the required manifest shape, not duplicated executable logic.

Review evidence: read both frozen diff comparisons, commit history, canonical standards and retained semantic notes. Ancestry identifies runtime/native-test changes and website metadata as base-only advancement, not ticket regressions. Structural coverage does not resolve the 124 external mapping notes. Pixelcore owner closure and website ownership remain intact. No runtime tests executed; no repository files changed.

## Spec

FAILURE — two blocking findings. Paths below are relative to mise/conf.d/devtools-agent/bundles ($B).

SPC-1 — High; NO ADR. agent-core/skills/converting-and-parsing-documents/contracts.json:4-11 and creator/skills/comfy-build/contracts.json:16-25. The ticket requires: ‘For supported externally owned structured formats, declare acceptance and authoritative definitions without injecting fields into those formats.’ The initiative also requires: ‘Separate contracts the skill produces from contracts it accepts.’ Docling explicitly exports persistent DoclingDocument JSON, but its manifest declares only HTML. Comfy Build explicitly imports Desktop snapshot JSON and both workflow JSON formats, but declares none of these inputs. CLI result schemas do not define those files. The current assessment retains these omissions and 124 external-mapping notes. Its honest semantic disclaimer does not complete this acceptance criterion. Required change: complete the supported external mappings, including independent output declarations, using actual owner definitions. Preserve external bytes. Resolve cross-repository ownership without substituting adjacent schemas. Concrete validation: `$router resolve --skill "$B/creator/skills/comfy-build" --contract comfyui-api-prompt-graph/v1`. Also exercise Docling JSON export and both documented workflow import forms against their actual owner validators.

SPC-2 — Medium; NO ADR. developer/skills/browsers/chrome-devtools/contracts.json:4-5. The initiative requires: ‘accepts lists supported input contracts.’ This skill interprets returned page IDs, snapshot UIDs and responses. However, it declares result support only under produces and accepts only requests. The same omission occurs in chrome-devtools-cli, cookie-debugging, debug-optimize-lcp and memory-leak-debugging. Troubleshooting already declares result acceptance, despite the same underlying tool interface. Definition discovery alone does not declare input support. This blocks accurate consumer discovery. Required change: declare accepted MCP results in each actual consumer. Audit request production independently rather than blindly swapping collections. Concrete validation: `jq -e '.accepts | index("chrome-devtools-mcp-result/v1") != null' "$B/developer/skills/browsers/chrome-devtools/contracts.json"`, then public manifest validation for each affected skill.

Review evidence: inspected both frozen diffs, canonical requirements and retained assessments. No source changes or runtime tests. Structural 252-valid evidence does not resolve these semantic findings. No additional scope-creep finding. Base-only movement is excluded. The worktree manifest is unchanged in both comparisons. Pixelcore and website owner closures are not blockers. Proxmox persistence remains unestablished, not an invented owner failure.

## Focused validation

All source commands ran from the source checkout unless stated otherwise. `$router` below is `/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts`. `$B` is `mise/conf.d/devtools-agent/bundles`.

| Command or check | Observed result |
| --- | --- |
| `$router validate --skill $B/creator/skills/pixelcore` | Exit 0. |
| `$router validate --skill $B/agent-core/skills/shared-context` | Exit 0. |
| `$router resolve --skill $B/agent-core/skills/shared-context --contract shared-context-resolution/v1` | Exit 0. |
| `$router resolve --skill $B/developer/skills/git/worktree --contract shared-context-resolution/v1` | Exit 0. Owner and consumer paths and content matched. |
| `node /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/start-result-a08e5aeb-cd3e-4105-933b-ad29ab267491/check-pixelcore.mjs` | Exit 0. Produced and loaded v1. Rejected 0, 2, string 1 and absent version. Preserved direct-construction behavior and plan bytes. |
| Source coverage binding comparison | 415 source input hashes and 2 installed validator hashes matched. No coverage script reran or overwrote evidence. |
| Accepted MCP-result check in five browser manifests | Each `jq -e '.accepts | index("chrome-devtools-mcp-result/v1") != null'` exited 1. Confirms STD-1 and SPC-2. |
| `jq -e '.contracts | has("comfyui-api-prompt-graph/v1")' $B/creator/skills/comfy-build/contracts.json` | Exit 1. The manifest and documented import paths confirm the missing API graph mapping. |
| `jq -e '.produces | index("docling-document/v1") != null' $B/agent-core/skills/converting-and-parsing-documents/contracts.json` | Exit 1. The manifest and documented JSON export confirm the missing output mapping. |
| Axis delivery reads and field checks | Both passed; exact source binding and nonempty prose checked. |
| Axis resource observations after closure | Both confirmed shutdown; two stopped owned processes per run. |
| Final `git rev-parse HEAD HEAD^{tree}` | Exact frozen commit and tree. |
| Final clean-source check | Failed. `git status --porcelain` reported only ` M mise/conf.d/shells-tern/config/settings.json`. Change preserved. |

The Pixelcore scenario emitted Node's existing module-type warning. The assertions passed. No Comfy cloud import, paid build, deployment, device API, browser workflow or Docling runtime export ran. Those operations are not necessary to observe the declaration omissions and are not claimed as validated. No source, test, generated file, installer, installed-skill or tracker edit was made by this review.

## Compatibility and integration risk

The shared-context producer and worktree consumer resolve the same authoritative `shared-context-resolution/v1` definition. Their manifest is unchanged in the source-branch comparison. This preserves the shared-owner boundary.

The actual frozen-base comparison includes newer base-side worktree receipt recovery changes. In particular, `phase-evidence.ts` has retired-source cleanup proof support, and `receipt-diagnostics.ts` permits a bounded rejected-result completion case on the base. These are base-only differences, not ticket 18 removals. Integration must preserve that newer recovery behavior and immutable receipt compatibility. Do not replace base files with the source snapshot. Recheck the current base and run the affected worktree consumer checks on an authorized integration candidate.

The dispatch handoff records no hard blockers or reservations and identifies overlap with `worktree-receipt-recovery-05-worktree`. A fresh `coordination.ts` call with scope `$B` timed out after 60 seconds and produced no report. This review does not turn that timeout into a global dependency or claim a fresh complete coordination scan. The known shared interface was assessed directly as above. The dispatcher must recheck coordination before another phase.

Candidate integration checks retain relative skill paths: the two required validate commands and both shared owner/consumer resolve commands above. The Pixelcore producer/reader scenario must run against the candidate's skill path, not this frozen source path. A changed source requires fresh independent review.

## Classification and next action

Standards: 1 finding, worst severity High. Spec: 2 findings, worst severity High. Keep STD-1, SPC-1 and SPC-2 separate; all three are blocking within their respective axes. There are no classified non-blocking findings. The duplicate MCP issue remains visible in both independent axes and is not reranked.

Overall outcome: blocked, with no usable verdict. Preserve the unrelated settings change. The dispatcher owns source-state reconciliation, any required failed or blocked completion, fresh review authorization, result acknowledgement and this worker's shutdown. This artifact grants no fix, integration, deployment or cleanup authority.
