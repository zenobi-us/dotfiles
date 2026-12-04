---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-36-comfy-director
receipt_id: fix-0008
source_commit: 857f87eaec66246924577b7de6e2878bc9b1cf45
source_tree: 6d2edf062468b1d7915815a047f13546dde78130
---
# Fix STD-01: reject JSON mappings

## Change

Reject complete JSON representations before headerless token parsing. Apply the same check to individual rows so mixed representations cannot enter historical mapping state. No JSON mapping format or conversion is introduced.

Keep every existing consumer invariant: all job identities, stale precedence after passing QC, source attribution, native-unobserved status, and append-only byte prefixes. Headerless repeated names, opaque short IDs, LF, CRLF, and optional final newlines remain supported.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/creator/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/references/records.md
- mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts

## Verification

The final committed source passed six tests with 396 assertions. The regression matrix invokes resume, qc, and record for 34 JSON representations. Refusals preserve the complete fixture directory and event input bytes. Four headerless newline controls preserve every identity and original byte prefix.

The retained integration smoke passed. A separate actual-command smoke refused the original unsupported envelope for all three commands and preserved file bytes and missing directories. Public validate and all three definition resolutions passed.

No Comfy service, media generation, purchase, network request, rerender, or production mutation ran. Native status remains unobserved. No static typecheck was run.

## Review history and remaining work

Consumed review-0005 and review-complete-0006. Their FAILURE remains historical and is not superseded by this fixer. STD-01 is resolved in source; no selected finding remains unresolved. The parent must obtain a fresh full independent review before integration.

Parent owns tracker, projections, workflow publication commits, completion, and integration. No projection was modified. Broker and worker processes remain available for identity-bound natural parent wait; no raw signal was sent. No LSP or service was started by this fix.

## References

- Canonical ticket: tracker/tickets/skill-contract-manifests-36-comfy-director.md
- Consumed review: artifacts/reviews/review-review-0005.md
- Before proof: artifacts/evidence/review-0005/mapping-envelope-defect.json
- Validation: artifacts/evidence/fix-0008/validation.json
- After proof: artifacts/evidence/fix-0008/refusal-smoke.log
- Result: events/fix-0008.yaml

No open implementation question remains within the selected finding.


Parent validation FAILED at source `857f87eaec66246924577b7de6e2878bc9b1cf45`: accepted record writes a mapping that resume rejects. STD-01 cutover remains incomplete; `events/fix-complete-0009.yaml` and bound producer-roundtrip evidence govern. Receipt lifecycle completed under matching-child protocol; code acceptance rejected. No integration.


Current full review FAILURE at source `857f87eaec66246924577b7de6e2878bc9b1cf45`: both axes retain STD-01. Review `artifacts/reviews/review-review-0011.md`, completion `events/review-complete-0012.yaml`. Fix prospective serialized bytes before append; no integration.
