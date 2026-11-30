---
description: Resolve ST2 and SP2 with browser-semantic HTML attribute decoding.
receipt_id: fix-0014
schemaVersion: worktree-pr-draft/v1
source_commit: d56840e47ce9aa93d40558777fcd1b639745f22b
source_tree: 0eba44115c640ac4293242f8f4cda47e5c45e836
title: Semantic attribute fix
type: Report
workflow_id: skill-contract-manifests-17-report-generation
---

# Semantic attribute fix

## Ticket summary

Fix ST2 and SP2 for skill-contract-manifests-17-report-generation. The report contract remains html-evidence-report/v1.

## Problem and implementation

HTMLRewriter exposes encoded attribute source values. The validator now uses entities@6.0.1 decodeHTMLAttribute before metadata selection, refresh checks, report-root identity and href/src interpretation. Screenshot attribute reads use the same decoder. Decimal character references no longer trigger the raw-colour rule. No partial entity table or conversion was added.

Preserve authored prose, images, local companion files, immutable v1 assets, historical read-only input and external HTTP(S) citations. The commit hook advanced developer publication metadata from 0.2.87 to 0.2.88.

## Changed files

- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/references/html-evidence-report-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/references/markup.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test/report-contract.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json

## Validation results

Source commit: d56840e47ce9aa93d40558777fcd1b639745f22b. Source tree: 0eba44115c640ac4293242f8f4cda47e5c45e836.

- Scoped suite: 58 passed, 0 failed, 236 assertions across two files. Public commands cover encoded metadata names/content, unknown/duplicate/missing/empty/misplaced metadata, encoded refresh, report-root identity, asset links, URL traversal and named references. Prior ST1/SP1 rejection coverage still passes.
- Actual generator/validator/CLI smoke: completed report, current and historical readers, relocation after deleting original, encoded external citation, encoded refresh rejection and future metadata rejection. Every validation preserved a complete sorted package SHA-256 inventory.
- Source clean after commit. No browser capture was needed; the rendered surface and immutable assets did not change.

[Suite log](../evidence/fix-0014/suite.log). [CLI smoke log and hashes](../evidence/fix-0014/cli-smoke.log). [Smoke command source](../evidence/fix-0014/cli-smoke.ts).

## Review history and finding dispositions

[review-0005](../../events/review-0005.yaml) recorded FAILURE. Its [immutable review](../reviews/review-review-0005.md) remains unchanged. [fix-0008](../../events/fix-0008.yaml) resolved ST1 and SP1 for their reported cases.

[review-0011](../../events/review-0011.yaml) recorded FAILURE against 2d72b100cfc241914253d93eb5c275c7cc21e8f5. Its [immutable review](../reviews/review-review-0011.md) remains unchanged. [review-complete-0012](../../events/review-complete-0012.yaml) retained that result.

ST2 and SP2: resolved by shared HTML attribute decoding and public-command checks. Both findings have NO ADR. ST1 and SP1 remain resolved.

## Remaining findings and questions

None. Latest reviewer verdict: null for changed source. A fresh independent review is required. No new formal review ran.

## Merge status

FIXED. Source committed and clean. No merge, push or ticket completion ran. Ticket remains claimed by the parent.

## Supporting records

[Fix start](../../events/fix-start-0013.yaml). [Fix result](../../events/fix-0014.yaml). [Prior fix snapshot](pr-draft-fix-0008.md). [Original implementation](../../events/implementation-0002.yaml).

