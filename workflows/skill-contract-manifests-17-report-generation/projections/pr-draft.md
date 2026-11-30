---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-17-report-generation
receipt_id: implementation-0002
source_commit: f1ad37f1215e34f54ca0e41781888ade81da0d5b
source_tree: 8dfc387bc236d0bac0345e281af6b9a1fd868a3c
---
# Report contract implementation

## Ticket summary

Implement [skill-contract-manifests-17-report-generation](../../../../tracker/tickets/skill-contract-manifests-17-report-generation.md).

## Problem

Template reports had no independently declared report contract. Their validator could not reject unknown explicit report versions.

## Implementation

Declare html-evidence-report/v1 with HTML schemaVersion metadata. Keep an explicit read-only reader for the existing unversioned v1-asset template. Reference evidence and feedback owners in the manifest. No conversions are declared. Preserve immutable assets and external record formats.

Validate metadata with the HTML parser before template checks. Reject duplicate, misplaced and unknown versions. Check ordered asset links and portable local files. Rejected operations preserve complete report packages.

## Changed files

- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/assets/report-template/index.html
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/validate-report.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/scripts/test/report-contract.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/references/html-evidence-report-v1.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/references/markup.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/SKILL.md
- mise/conf.d/devtools-agent/bundles/developer/skills/devtools/writing-reports/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json

The commit hook updated the developer bundle version to 0.2.86 in its two publication metadata files.

## Validation

All checks passed against source f1ad37f1215e34f54ca0e41781888ade81da0d5b, tree 8dfc387bc236d0bac0345e281af6b9a1fd868a3c.

- Scoped Bun suite: 18 passed, 0 failed, 75 assertions. It exercised actual generator and validator commands, historical input, relocation, rejection and whole-package byte hashes.
- Shared manifest validate and report-contract resolve passed from /tmp.
- The relocated runtime report passed its owning validator.
- Chromium loaded the relocated report through a temporary HTTP server. The image loaded at 1706x960. The lightbox opened and closed. No horizontal overflow appeared at 1365x768.

The relocated media path was unavailable to Chromium as a file URL. HTTP serving exercised the copied directory. The original temporary report was removed. No application acceptance or repository theme compliance is claimed. The immutable v1 style remains unchanged.

## Review history

No independent formal review ran. The parent owns the next review phase.

## Findings and questions

No unresolved implementation findings or open questions. Latest reviewer verdict: not reviewed.

## Merge status

Source is clean and committed. Not merged or pushed. Ticket remains claimed.

## Supporting records

- Start: ../../events/start-0001.yaml
- Result: ../../events/implementation-0002.yaml
- Validation log: ../evidence/implementation-0002/validation.log
- Portable report package: ../evidence/implementation-0002/report.tar.gz
- Browser observations: ../evidence/implementation-0002/browser-check.txt
- Lightbox screenshot: ../evidence/implementation-0002/lightbox.png

## Latest independent review

Verdict: FAILURE for source `f1ad37f1215e34f54ca0e41781888ade81da0d5b`. Review base: `b73840bb46b1bcbfc52841574fa229f6795c8735`.

[Immutable review](../artifacts/reviews/review-review-0005.md). [Review result](../events/review-0005.yaml). [Parent completion](../events/review-complete-0006.yaml).

Open findings: ST1 and SP1. The two axes identify one alternate-resource portability defect. No findings are resolved. The earlier snapshot records implementation-time state; this section records the current review state.

Validation: 18 tests passed; actual report generation, historical readers and relocation checks passed. The owning validator incorrectly accepted a remote image srcset. Parent baseline report validation passed. Source remains unchanged. No merge or push ran.
