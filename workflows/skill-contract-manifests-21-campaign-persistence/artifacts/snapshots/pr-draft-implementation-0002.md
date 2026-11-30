---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: implementation-0002
source_commit: 0e94094fd2a33de6396b4954f08f3f1ef0a550cc
source_tree: 34373908b916dce2e2ca700cdd35254a89a4e9fe
---
# Campaign persistence implementation

## Ticket and problem
[skill-contract-manifests-21-campaign-persistence](../../../../tracker/tickets/skill-contract-manifests-21-campaign-persistence.md) owns campaign persistence. The previous owner used a Markdown template and agent file-write instructions without an executable save boundary.

## Implementation
Add current v2 campaign output and explicit unversioned v1 input. The sole declared lossless upgrade prepends the identity comment. Creation is exclusive; updates use exact expected content and shared atomic persistence. Private GM reads return the complete state. Default player reads expose only the visible header and public situation, with comments removed. Unknown content and safety settings outside authorized replacements retain exact bytes.

## Changed files
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md

## Validation
- Runtime create, private reload, public reload, hidden-state update and situation update passed for v1/v2 source drafts.
- Stale runtime writes rejected with exact byte preservation.
- Bun command regressions: 2 pass, 0 fail, 208 assertions.
- Public skill-contracts validate and resolve passed for both declared contracts.
- Hidden-only header/title inputs reject without stdout; valid hidden-title input uses only the visible title.
- Unknown versions, mixed identity, invalid delimiters, unsafe line endings, unsafe requests, duplicate creation and immutable historical writes preserve original bytes.
- Inline implementation self-review covered scope, preservation and privacy boundaries. Independent parent review has not run.

## Review and integration
No review verdict or findings exist. No merge, push or ticket completion occurred. The ticket remains claimed. No services were started; the parent owns closure of this child terminal.

## Open questions
None. Partial historical saves require an explicit owner decision and remain unchanged.

## References
- Ticket: tracker/tickets/skill-contract-manifests-21-campaign-persistence.md
- Initiative: tracker/initiatives/skill-contract-manifests/index.md
- Parent: events/start-0001.yaml
- Result: events/implementation-0002.yaml
- Owner assessment: workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json
- Evidence: artifacts/evidence/implementation-0002-validation.json

## Scope note
The bundle-version hook generated shared metadata during the initial commit. Those generated edits were removed from the amended source commit. HK_SKIP_STEPS=bundle-versions kept both final commits owner-local. No unrelated source or workflow changes were staged.
