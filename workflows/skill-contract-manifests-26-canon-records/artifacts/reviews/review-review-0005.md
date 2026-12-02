# Canon source-record review

Independent source review for the parent coordinator. Date: 2026-12-02T14:08:08.252Z.

## Overview

Verdict: FAILURE. Both axes report an attribution defect. The reviewer also found unsupported identity handling in the Spec axis.
Fix these defects before a new independent review. This report does not approve integration or a ticket transition.

## Scope

Ticket: tracker/tickets/skill-contract-manifests-26-canon-records.md.
Spec: tracker/initiatives/skill-contract-manifests/index.md.
Source branch: feature/skill-contract-manifests-26-canon-records. Base branch: master.
Reviewed commit: ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b.
Reviewed tree: 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3.
Review base commit: cbc0599db35983dee60e845c906db21760beeb52.
Diff: git diff cbc0599db35983dee60e845c906db21760beeb52...ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b.
The diff contains one source commit, ea1bf1cb, and 18 changed files.

Changed scope: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward; mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json; mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json.
Affected contracts: canon-source-record/v1, canon-source-record/v2, canon-reconciliation/v1, canon-reconciliation/v2, skill-contract-manifest/v1.

The source checkout remained separate from the publication checkout. The assigned implementation and parent-completion receipts establish the frozen source. The read-only inspector reported valid history and a clean matching source. Its generic ownership warning describes this assigned in-progress review, not authority for another launch. This reviewer used only the assigned review attempt.

## Standards

Standards: one finding. Reviewed frozen commit ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b against cbc0599db35983dee60e845c906db21760beeb52.

S1 — P2 — mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.ts:111. Protect resolved citations and attribution from extension fields. The returned object spreads ...claim after the verified reference and source metadata. The claim schema permits additional properties. A valid claim can therefore contain source, claim, title, publisher, url, file or accessed fields that replace the verified values in check-conflict output. [INFERENCE: static inspection; not exercised.] This violates the owning references/contracts.md Current records rules that source metadata retains attribution and unknown metadata does not become canon policy. It can make a checked citation appear to refer to a different source or claim. This is a documented-contract violation, not a smell judgement.

Required change: project only declared claim fields, or namespace extension fields. Keep the resolved source/claim pair and source attribution authoritative. Preserve unknown authored metadata in stored records. Add a regression with colliding extension fields and assert the original citation and attribution.

Validation command after adding the regression: mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.test.ts. Not run; the parent owns checks. NO ADR: this restores the documented contract without an architecture change.

Read AGENTS.md, CONTEXT-MAP.md, CONTEXT.md and docs/adr/index.md. Reviewed the full diff, owner implementation and inline comments. No additional baseline smell findings. Writing plugin and marketplace versions both change to 0.1.2. No source, tracker or workflow changes made.

Reviewer validation: the actual owning check-conflict command confirmed S1. It exited 0 and returned source.forged, invented, Forged title and Forged publisher. The cited conflict still referenced source.harbour-register/gate-closure. This finding blocks completion because a successful check misstates the source boundary. Severity remains P2. The review did not promote a smell into a hard rule.

## Spec

Spec review: FAILURE. Reviewed ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b (tree 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3) against cbc0599db35983dee60e845c906db21760beeb52. Scope: canon-steward and writing version metadata.

SPEC-1 — P2 — mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.ts:111. The checker lets claim extension fields overwrite resolved attribution and citation identity. The source schema permits additional claim properties. This return value spreads the claim after the trusted source fields and reference. Therefore a valid claim containing source, claim, publisher, title, url, file or accessed replaces those resolved values in the conflict report. This is a static finding; no runtime check was run.

Spec: “Preserve attribution, source boundaries, uncertainty, authored interpretations, and supported historical records during authorised mutation.” The same accepted source must retain its provenance when consumed by the conflict workflow. The guidance also promises that unknown metadata is not interpreted as additional canon policy.

Required change: Project only declared claim fields, or isolate extension metadata. Keep resolved provenance and citation identity authoritative. Add a regression with colliding extension fields; verify the report retains the supplied source and claim references and original attribution.

Validation command after adding that regression: mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.test.ts.

NO ADR. No builds, tests, formatters or source mutations ran, as requested. No other spec findings. Version metadata remains in scope. Timestamp: 2026-12-03. Ticket: tracker/tickets/skill-contract-manifests-26-canon-records.md. Parent owns runtime checks. No missing upgrade is alleged: historical acceptance explicitly declares no lossless conversion. No competing external definitions were found. The manifest declares production and acceptance separately. Historical readers and append-only mutation were inspected. One finding. Highest severity: P2. Modify the projection, not the accepted extension convention. This preserves unknown authored fields without allowing them to become source attribution. Source files remain unchanged. Publication checkout supplied the ticket and initiative specification. The review used the requested three-dot diff. No second report artifact was created. Verdict applies to the spec axis only. Standards review is outside this assignment. Evidence is static source inspection. Runtime validation remains unperformed. Canon truth is not asserted. Attribution integrity is the reported defect. The change must preserve both claims and their original source boundaries in machine output. Shared writer inspection found no additional scoped spec defect. The report contains one actionable issue.

Reviewer validation: the actual owning check-conflict command confirmed SPEC-1. Its severity remains P2. S1 and SPEC-1 describe the same defect under separate axes; neither report replaces the other.

### SPEC-2: Reject obsolete or competing explicit identities

ID: SPEC-2. Severity: P2. Architecture decision record: NO ADR.
File: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.ts. Lines: 33-41 and 62-64.
Related adapter: scripts/owner.ts, lines 7-11.

The reader and legacy detector check only schemaVersion. They treat schema as ordinary metadata. A current record with schema: unexpected-record/v999 and schemaVersion: canon-source-record/v2 reads successfully. The owning append-note command also mutates it successfully. An old source template carrying only schema: unexpected-record/v999 is accepted as unversioned v1.

The initiative requires: “An unknown explicit identifier is not a legacy candidate. Preserve the artifact and reject operations that require unsupported interpretation.” Its field-name cutover requires coordinated schema to schemaVersion migration, not two permanent identity fields. No historical canon format declares a supported schema identity. Therefore these records have an unsupported or competing explicit identity, not harmless extension commentary.

This blocks completion because the interpretation-dependent reader accepts an unknown identity and the writer changes such a record. The schemaVersion-only v999 control correctly rejects. Both historical formats correctly reject writes when they contain no competing identity.

Required change: reject unsupported schema identity fields before current validation and before legacy detection. Apply the same rule in the shared upgrade adapter. Preserve ordinary extension metadata and all rejected input bytes. Do not invent a historical upgrade or silently remove the obsolete field.

Validation command: mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/router.ts read <mixed-identity.md>; then append-note <mixed-identity.md> <request.json>. Both must reject and preserve bytes. Repeat read with each historical template carrying schema: unexpected-record/v999. Add behavioral regressions to scripts/records.test.ts and run mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.test.ts.

## Validation

- **Owner regression suite:** 8 pass, 0 fail, 46 assertions. Command: mise exec -- bun --install=fallback test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.test.ts.
- **Current conflict command:** exit 0, unresolved; both supplied claim references, citations and uncertainties appear in the normal example output.
- **Public manifest validator:** validate and resolve passed for every declared current and historical contract. Produces and accepts remain independent. No upgrade edge is declared.
- **Historical commands:** read passed for both v1 templates. append-note rejected both. Exact bytes remained unchanged. check-conflict rejected historical reconciliation.
- **Current commands:** create passed. append-note passed and kept the entire prior record as an exact prefix.
- **Unsafe controls:** unknown schemaVersion and immutable-record mutations rejected with byte equality. Mixed schema identity did not reject. Claim-extension collision did not reject or preserve resolved attribution in output.

Full commands, exit codes, outputs and reproduction fixture contents are checksum-bound in artifacts/evidence/review-0005/commands.json. The reviewer used isolated temporary files, not personal data or source examples. No source fixes or permanent tests were written.

## Ownership and integration

The approved owner-request-9 evidence names the canon source template, layers, conflict rules and source-use reference. The recorded producer/consumer boundary links character, world, faction and continuity guidance through canon-steward. The owner keeps ordinary commentary exempt and makes historical records read-only. No absent conversion is reported as a defect.

The shared marketplace and writing plugin each change writing version 0.1.1 to 0.1.2. No unrelated plugin entry changes in the frozen diff. Parent coordination identifies triage and Godot streams with separate source ownership. Recheck current shared metadata and affected contracts during integration; this review does not substitute for candidate checks. Base-only publication movement does not change the reviewed source.

Standards child: ed201523-ab9f-4280-965c-25b3085e76da. Spec child: b51245b3-59d3-4589-adb2-9c37b03a6b4c. Both delivered verified reports. Their owned terminals were removed after resource observations. The parent owns closure of this reviewer and persistence of ticket state.

Standards: 1 finding, worst P2. Spec: 2 findings, worst P2. Verdict: FAILURE.
