# Review: skill-contract-manifests-36-comfy-director

## Verdict

FAILURE. Standards found STD-01. Spec found no blocking defect in its independent coverage. The lead reproduced STD-01 with actual owning commands. Passing integration checks do not supersede this refusal failure.

## Frozen scope

Ticket: tracker/tickets/skill-contract-manifests-36-comfy-director.md. Source branch: feature/skill-contract-manifests-36-comfy-director. Base branch: master. Reviewed commit: 6ccba64352ecf09615890becb2e67512eeca79c2. Tree: 4cc6a61cc6b16727ae143042d682064d9cfdcf7e. review_base_commit: f6ac1c2b91d4a7e931afb9586859aadeb349e3ee. Timestamp: 2026-12-04T10:19:17.084Z.

Full original 10-file implementation reviewed, not only declarations or a fix list. Scope includes the complete comfy-director owner, creator plugin version, and global marketplace creator version. Affected contracts: director-job-map/v1, director-event/v1, director-view/v1, skill-contract-manifest/v1. Source entry and exit are clean at the frozen identities. Publication uses the separate canonical Dotfiles checkout with the same real Git common directory.

## Authoritative coverage

Read the canonical ticket, initiative, CONTEXT-MAP.md, CONTEXT.md, domain configuration and ADR index. The listed Pi Ink ADR does not govern this owner. Read original request index 33 and approved owner-request-20. Read original owner SKILL.md at 32f03b1de98d9a5de018ab21106e22fbc6395c65. That source requires append-every-submit mapping identities, event-time recovery reasoning, frame QC, and LOG -> mapping -> external native state. Native formats remain external. Ordinary prose and opaque media remain exempt.

All six acceptance criteria were assessed. Mapping/event production, recovery/QC consumption, independent declarations, public definition resolution, guidance, stale precedence and historical preservation have working evidence. Unsupported structured mapping envelope refusal is incomplete, so criteria 2, 4 and the rejected-input verification boundary are not satisfied. No upgrade or historical rewrite is declared.

## Standards

FAILURE: one blocking compatibility defect. Reviewed the full original 10-file diff against f6ac1c2b91d4a7e931afb9586859aadeb349e3ee, owner definitions, guidance, tests, context map, engineering context, and ADR index. No relevant ADR applies. Source entry and exit were clean at the assigned commit/tree. Owner contracts resolve through the public validator. Isolated owning-command scenarios passed 18 checks for historical preservation, resubmit retention, failure/canonical/QC context, stale precedence, and unknown event refusal. A separate explicit mapping-identity scenario demonstrated an unsupported JSON envelope falling through to the headerless reader and permitting mutation. This contradicts job-map-v1.json:7 and skill-contracts' rule to reject unknown explicit identifiers without legacy detection. No additional maintainability blocker was found.

### STD-01 — P2 — NO ADR

File: mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts:85-88.

The headerless reader accepts the complete JSON document {"schemaVersion": "director-job-map/v999"} as two tokens. It invents jobName {"schemaVersion": and promptId "director-job-map/v999"}. The reserved bare-token check does not detect JSON identity. Actual resume and qc both exit 0. A valid record submit also exits 0 and appends to this unsupported persisted mapping.

This violates references/job-map-v1.json:7, which rejects JSON, and the skill-contracts rule that unknown explicit identifiers must not fall back to legacy detection. It also violates the review requirement that unsupported persisted envelopes refuse both read and append without changing original bytes. This blocks acceptance because an unsupported record gains a successful interpretation and an authorised append path.

Required change: reject structured mapping envelopes and explicit identifiers before headerless parsing. Retain real headerless mappings and short opaque IDs. Add consumer-visible regression coverage for resume, qc and record refusal on current/unknown JSON mapping envelopes, with complete original-byte equality.

Validation: isolated fixtures, actual scripts/records.ts resume PROJECT; qc PROJECT; record PROJECT EVENT.json. Include JSON whitespace variants and genuine headerless LF/CRLF/no-final-newline controls. Lead reproduction, argv, exits, stdout, stderr and before/after mapping bytes: ../evidence/review-0005/mapping-envelope-defect.json.

## Spec

Spec verdict: PASS. No blocking findings.

Reviewed the full original diff from f6ac1c2b91d4a7e931afb9586859aadeb349e3ee to 6ccba64352ecf09615890becb2e67512eeca79c2, tree 4cc6a61cc6b16727ae143042d682064d9cfdcf7e. Source entry and exit were clean and retained those identities.

The canonical ticket, initiative, owner-request-20, original request checksum, and original owner guidance at source pin 32f03b1de98d9a5de018ab21106e22fbc6395c65 support the delivered boundaries. Mapping production, recovery, and QC use one owner CLI. Existing identities and log bytes remain intact. Historical prose remains opaque review context, not proof of usability. Contract declarations distinguish produced views from accepted mapping/event inputs. The public validator resolved all three definitions.

Isolated real CLI scenarios passed for empty current production, historical LF/CRLF/no-final-newline records, short IDs, repeated job names, failure/resubmit retention, canonical and invalidation decisions, and QC pass after staleness. Resume and QC retained decision context and authoritative source attribution despite conflicting extension metadata. Unsupported persisted event identities refused resume, QC, and record without byte changes. Duplicate IDs, conflicting input identities, and unmapped decisions refused before append. Fixtures were removed.

No native Comfy status, generation, media use, purchase, network, or service operation was exercised. Native status remained unobserved. No build, test suite, formatter, typing check, or LSP was run; the parent owns exact integration checks. Crash atomicity and noncooperating writers remain documented limits; no crash or I/O-fault injection was performed.

## Independent sessions

Standards: fresh run 7c6ebb4f-aab3-43a9-b8ed-fb0022b850c2. Spec: fresh run 3686934e-db09-4f23-9033-53cc35124434. Both used fresh non-focusing tabs in the existing source workspace. Both returned assigned code-review-axis/v1 transport objects. The lead verified schema, axis, frozen commit and findings, acknowledged the validated hashes, and closed only the owned tabs through hc kill/rm. Both shutdown observations are confirmed. No failed launch occurred. Detailed lifecycle and exact typed reports remain in bound evidence; those caller-specific transport identities do not establish a repository contract.

## Validation

The three supplied exact argv checks passed. The test wrapper retained stdout and stderr and observed 4 pass, 0 fail, 54 assertions. The supplied actual integration smoke passed. Public manifest validate and three independent resolve commands passed. integration-checks.json retains exact argv, exit, stdout and stderr.

The lead additionally exercised 30 actual owning operations. Fixtures cover historical LF, CRLF and no final newline, exact prose context, short IDs, append-prefix preservation, failure and resubmit identity retention, canonical stale decisions after QC pass, authoritative source precedence over extension fields, nativeStatus=unobserved, current structured events, requiresHistoricalReview, and byte-preserving unknown/missing/conflicting event refusals. acceptance-checks.json retains complete command outputs and before/after record snapshots. Every temporary fixture was removed.

A separate three-operation owning probe confirms STD-01. Its exit codes are zero, contrary to required refusal; the record operation changes mapping bytes. No source change was made to conceal this outcome.

## Limits and integration risks

No media generation, purchases, native status checks, network/Comfy service access or production mutation ran. No typecheck/build/lint/formatter/LSP session ran. Tests and CLI execution do not prove static typing. Locking and rollback were reviewed against documented limits: cooperating Linux flock only, no noncooperating-writer guarantee, and no process/system-crash multi-file transaction. No crash/I/O-fault injection occurred. Inconsistent QC copies refuse interpretation. Historical prose requires human review; it is not silently made usable.

Concurrent publication/base advancement does not change this frozen source verdict. Parent must validate eventual integration against its then-current base and shared marketplace/plugin versions. The supplied coordination artifact is 4deee9f22ef9a71bca3cf4902866bc6a581f3935efa3f0bc7826491759d46309. All publication stayed outside source; unrelated user/base files were not edited. The lead run remains live for result delivery; it started no service. Owned axis processes have confirmed shutdown.

## Result

Standards: 1 blocking finding, worst P2. Spec: 0 findings in its independent report. Overall FAILURE from the reproduced unsupported mapping-envelope defect. Parent owns fixing, fresh review dispatch, tracker/projections, integration and final cleanup.

