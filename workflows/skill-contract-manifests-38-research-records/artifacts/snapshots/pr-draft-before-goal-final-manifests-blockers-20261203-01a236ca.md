# Adopt structured research record contracts

Ticket: skill-contract-manifests-38-research-records
Source commit: 0421504c90ef61102fe5b4b1fc32238802b9d714
Source tree: 2a8af3f5bd870a2910c750dd801b067647fc35d0

## Changes

Keep research as the installed directory and structured-research as the skill name. Add current research-unit and synthesis-request definitions. Keep ordinary prose, native sources and opaque assets outside independent internal contracts. Accept historical units through a byte-preserving read-only reader. Declare current production separately from current, historical and request acceptance. Declare no upgrades.

Add create, load and synthesize commands. Current synthesis changes declared confidence and appends reasons and conclusions. Retain source evidence, prior confidence history, authored conclusions and unknown metadata. Shared locked writes validate prospective content before replacement. Unknown identities, conflicting schema fields, unsafe requests, immutable paths and links refuse writes.

Update owning guidance and examples. Correct thinking.md to the Thinking section. State that metadata validation does not verify source contents, truth, agreement or independence.

## Verification

The committed source passed 40 owning/public command checks and four permanent CLI regressions with 32 assertions. Coverage includes current creation, read-only byte equality, persisted synthesis, both unversioned and explicit-v1 historical reads, historical mutation refusal, malformed and unknown identities, conflicting reserved fields, invalid source references and dates, prospective section damage, immutable content and paths, symlinks and hard links. Retained output and rejected-source bytes remain equal. See ../evidence/implementation-0002/commands.json and summary.json.

Before the final smoke run, direct owner tests could not resolve versioned imports under Bun test. Tests now exercise the actual executable CLI using built-in test dependencies. The CLI shebang resolves its pinned dependencies. The final source-bound regression command passes.

## Metadata

The commit hook changed only version fields from 0.1.48 to 0.1.49 in mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json and mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json. Other fields match their prior committed values. Platform remains 0.1.4. No plugin entry was added or removed.

## Limits and handoff

Historical mutation and conversion remain unsupported because historical evidence syntax is not fixed. Read-only support does not claim structured evidence validation. No research was conducted. No production, personal or external data was modified. No service was started. Temporary fixtures were removed. Source is committed and clean. Parent owns tracker state, current views, review, integration and workflow metadata commits.

Unresolved questions: none.

## Independent review

SUCCESS for 0421504c90ef61102fe5b4b1fc32238802b9d714; tree 2a8af3f5bd870a2910c750dd801b067647fc35d0. Both fresh axes passed all six criteria. See ../artifacts/reviews/review-review-0005.md and ../events/review-complete-0006.yaml. Every allocated process is stopped.

## Integrated and finished

Integration dfb4dc2141b193b59ef646ad6ff89f00e1531d3d is published on origin/master. The canonical ticket and all six criteria are complete. Both owned workspaces and all four allocated runs are removed or stopped. Installed CLI checks passed after cleanup. See ../events/finish-complete-0014.yaml.
