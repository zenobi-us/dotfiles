---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-18-manifest-coverage
receipt_id: start-result-eb30675a-3527-4ba1-ad58-20589fd4c298
source_commit: 87581129866360558df15098f2b0c01c8a574a3e
source_tree: 1d01e3322dd7596e154ae2be0c47af17ce6f75b3
---

# Manifest coverage: implementation blocked

The installation contains 252 maintained skills. The restored source contains 244. No single validated checkout covers all 252 skills.

## Source changes

Commit `87581129866360558df15098f2b0c01c8a574a3e` adds a cross-bundle example to `mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/how-to-validate-contracts.md`. It resolves the same definition through the producer and consumer. The commit hook updates only the agent-core version in its plugin and marketplace metadata. No manifest, domain record, installer or updater changed.

## Checks

The public validator ran on every installed skill in seven bundles. It accepted 45 manifests. It rejected 207 directories with no manifest. No present manifest failed. Each manifest retained its original bytes. See the [per-skill results](../artifacts/evidence/eb30675a-3527-4ba1-ad58-20589fd4c298/installed-validation.json) and [command output](../artifacts/evidence/eb30675a-3527-4ba1-ad58-20589fd4c298/installed-cli-output.json.gz).

The [example results](../artifacts/evidence/eb30675a-3527-4ba1-ad58-20589fd4c298/cross-bundle-example.json) show identical owner and consumer paths and content on each checkout. The CLI rejected an unknown identifier without returning a definition. The [prior source run](../artifacts/evidence/manifest-coverage-recovery-0006/source-validation.json) covers the same 244 source manifests or absent paths: 201 passed, 43 were absent. These are historical results, not a new source sweep.

## Decisions needed

1. Authorize a reconciliation that preserves source ancestry on the feature branch. A merge preview against `909899be0e524d5f029f9371657b0068b6f71030` reports ten conflicts: three owner manifests and seven version files. Preserve the Godot and Cloudflare owner definitions. Do not resolve by copying stale manifests over them. See the [exact paths](../artifacts/evidence/eb30675a-3527-4ba1-ad58-20589fd4c298/final-source-merge-preview.txt).
2. Request a separate owner ticket for the pixelcore plan format. Its writer persists `plan.json`, and its reader checks the plan version. No empty declaration can represent it. Figlens needs an authoritative definition for the external Figma file format, not a new local owner.
3. Account for the 21 skills without a manifest on either checkout and the [prior external definition gaps](../artifacts/evidence/manifest-coverage-recovery-0006/unresolved-external-definitions.json). The [assessment](../artifacts/evidence/eb30675a-3527-4ba1-ad58-20589fd4c298/assessment.json) lists the skills and compares the two checkouts. The union of file paths does not prove support.

## Review and publication

No formal review or verdict exists. No review findings were resolved. The ticket remains claimed. No merge, push, ticket change or installer run occurred.

The [previous draft](../artifacts/snapshots/pr-draft-implementation-0006.md) retains earlier implementation history. The [takeover approval](../events/takeover-approval-0008.yaml) and [start receipt](../events/start-0009.yaml) authorize this attempt. The [implementation receipt](../events/start-result-eb30675a-3527-4ba1-ad58-20589fd4c298.yaml) records its outcome.
