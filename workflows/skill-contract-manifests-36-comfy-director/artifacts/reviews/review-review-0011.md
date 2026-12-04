# Review review-0011

## Verdict

FAILURE. STD-01 remains blocking. Both independent axes found the producer/reader cutover incomplete.

## Frozen scope

Ticket: `tracker/tickets/skill-contract-manifests-36-comfy-director.md` (local-markdown).
Branch: `feature/skill-contract-manifests-36-comfy-director`; base branch: `master`.
Reviewed commit: `857f87eaec66246924577b7de6e2878bc9b1cf45`.
Reviewed tree: `6d2edf062468b1d7915815a047f13546dde78130`.
Review base: `a111e38b94f56b9abf533473736815a403b06fe5`.
Timestamp: 2026-12-04T10:50:38.946819+00:00.

The full original implementation and parser fix were reviewed. The diff contains ten files, including the director owner and creator plugin/marketplace release metadata. Source entry was clean and exact. Publication uses the canonical base checkout, outside the frozen source. Both checkouts resolve to the same real Git common directory. Base-only metadata advancement does not change this verdict's source binding.

Affected contracts: `director-job-map/v1`, `director-event/v1`, `director-view/v1`, and the built-in `skill-contract-manifest/v1`.

## Authoritative inputs and coverage

Read the canonical ticket, initiative, domain configuration, context map, context, ADR index, original producer/consumer guidance, implementation/fix receipts, active draft, and supplied parent failure. The only indexed ADR concerns Pi Ink cleanup; it does not apply.

Approved group `owner-request-20` refers to original request index 33. The original request file SHA-256 is `0e884e1462725776b786c6e486de0bc0d949bab2e49e3e3618ca7be5a57869ae`. The original owner guidance was read at `32f03b1de98d9a5de018ab21106e22fbc6395c65`. It requires every submit/resubmit mapping, event-time recovery decisions, frame QC findings, retained dead identities, and LOG-to-mapping-to-external-status recovery.

| Ticket criterion | Assessment |
| --- | --- |
| Actual mapping and recovery/QC requirements | Defined from original consumers; ordinary prose remains opaque. |
| Authoritative contracts, compatibility and validation | Local owner definitions resolve; external native formats remain unchanged. |
| Production, resume and QC updated together | Blocking STD-01: accepted production can make the entire history unreadable. |
| Safe owning operations and record preservation | Passing current/historical/refusal scenarios; known boundary failure remains. |
| Independent produces/accepts and public resolution | Public validation and each of three definition resolutions passed. Views are output-only; upgrades are empty. |
| Guidance, examples and prose exemptions | New owner procedure and examples cover real operations, stale precedence and historical review. Its proposed-record validation claim is false at STD-01. |

No shared/native Comfy definition or narrative/media version was invented. No upgrade or historical rewrite is claimed. No retired Cyberpunk/Cyberwise skill was recreated.

## Standards

FAILURE. STD-01 remains open at the producer/reader boundary. Full-source review covers the original implementation and JSON-reader fix, contracts, owner guidance, tests and plugin metadata. Manifest declarations resolve through the public validator. Historical readers preserve opaque notes and mapping identities in isolated owning-command scenarios. No separate baseline smell warrants a finding. The source was clean at entry and exit. No applicable ADR was listed.

Axis run: `bc24c624-f547-48d5-97ba-d6e5597f3a9a`. Typed result verified against its assigned delivery context and frozen identities, then acknowledged. Full axis evidence: `artifacts/evidence/review-0011/standards-result.json`.

### STD-01 — high — NO ADR

Location: `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts:48–54`; reader discriminator: lines 80–97.

Hard contract breach: record validates candidate mappings only with validateHistory (lines 46–54). It does not validate the serialized mapping through readState and its new JSON discriminator (lines 80–97). The supplied exact-source evidence shows a successful submit with jobName {"schemaVersion": and promptId "director-job-map/v999"} writing a complete JSON mapping. record exits 0; resume then exits 1. Thus this producer can persist a mapping that its declared reader rejects, blocking resume, QC and subsequent recording. This violates the initiative requirement to exercise current producers and consumers together and the owning records.md requirement to validate all proposed records before opening destinations. The JSON-reader fix does not complete the producer/reader cutover.

Required change: Validate the prospective serialized record bytes with the same mapping/log readers before opening any destination. Reject unrepresentable submit/resubmit identities without changing existing files or creating directories. Preserve valid opaque tokens, short IDs, historical byte prefixes and the existing JSON refusal boundary. Do not weaken the reader or add a narrow example-specific blacklist.

Validation: Retain supplied fix-complete-0009/producer-roundtrip-failure.json as the observed failure; it was not rerun. Add producer-to-reader closure coverage for submit and resubmit. Every successful record must remain readable by resume and qc. Rejected candidate serialization must preserve the entire project tree and input event bytes.

This blocks completion because record reports success after persisting history that resume, QC and later record cannot read. Preserving append-only bytes makes pre-append refusal essential. The supplied exact-source failure was accepted as ground truth and was not rerun.

## Spec

FAILURE: STD-01 remains open. A successful submit can append a JSON-shaped mapping that resume, QC, and later mutation reject. The fix hardens readers but does not validate serialized producer output.

The remaining reviewed scope is coherent: the original pinned skill has prose consumers only; new guidance routes production, recovery, and QC through owning commands. Mapping identity, short IDs, historical prose, append-only records, explicit event rejection, independent produces/accepts declarations, and external native-status ownership have defined boundaries. The public validator resolved all three local definitions. No upgrades or historical rewrites are declared.

An independent isolated lifecycle preserved historical byte prefixes and exposed stale decisions, latest QC, and unobserved native status. That successful path does not override the supplied failing boundary. Parent integration acceptance remains required.

Axis run: `6ddb1607-8e7f-4595-ad42-0de6802681b6`. Typed result verified against its assigned delivery context and frozen identities, then acknowledged. Full axis evidence: `artifacts/evidence/review-0011/spec-result.json`.

### STD-01 — high — NO ADR

Location: `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts:53`.

The producer can commit a mapping that every reader rejects. The ticket requires: 'Update real mapping production, resume, and QC consumption together while preserving append-only log history and existing job identity.' The initiative requires: 'Exercise current producers and consumers together after each field cutover.' In run(), validateHistory(candidate) checks parsed identities, but additions serialize them without applying readState's representation checks. The supplied exact-source producer-roundtrip-failure.json proves record exits 0 for jobName {"schemaVersion": and promptId "director-job-map/v999"}, producing a complete JSON mapping; resume then exits 1. The new reader guard therefore leaves the same cutover defect open. This blocks subsequent record, resume, and QC operations on successfully produced history.

Required change: Validate the complete prospective serialized mapping and log bytes through the same reader boundary before opening any append destination. Reject unrepresentable submissions without changing files, directories, or event input. Preserve valid opaque tokens and historical bytes; do not weaken unknown explicit representation rejection or rewrite history.

Validation: Retain STD-01. Add an owning-command regression for the supplied producer event: rejection preserves an empty project, or successful production must remain readable through both resume and qc. Cover accepted opaque identities and existing headerless histories. The supplied failure was inspected, not rerun.

The same retained finding appears independently on both axes. Standards: one high finding. Spec: one high finding. No axis masks the other.

## Verification

The three exact supplied integration commands ran from the frozen source and exited 0. Full argv, cwd, exit codes, stdout and stderr are in `artifacts/evidence/review-0011/integration-checks.json`.

- **Owning tests:** Six tests passed, zero failed, with 396 assertions.
- **Integration smoke:** The supplied `review-start-0004/integration-smoke.mjs` passed actual disk operations.
- **Public manifest:** The frozen-source validator resolved all declarations. Each public `resolve` command also exited 0; see `contract-resolution.json`.
- **Independent scenarios:** Twenty-one actual owning CLI calls covered historical CRLF, blank lines, short IDs, missing final newline, exact prose, authorised failure/resubmit/canonical/QC appends, retained identities, stale precedence after passing QC, and native status remaining unobserved.
- **Refused operations:** Unknown/conflicting event identities, invalid QC, missing predecessors, JSON maps, extra columns and duplicate IDs exited 1 before mutation. Byte snapshots and complete logs are in `owning-scenarios.json`. All throwaway fixtures were removed.
- **Known failure:** The source-bound parent proof in `artifacts/evidence/fix-complete-0009/producer-roundtrip-failure.json` remains decisive despite passing general checks. No confirmation rerun occurred.

## Independence and resource ownership

Fresh non-focusing Standards and Spec tabs used the existing source workspace. Initial launches failed before terminal creation because the Python kernel lacked `HC_TERMINAL_ID`. Failed identities `053db7cd-035a-43e7-9c07-1f2d187076e2` and `b490591a-e133-42f4-b8d4-d059514d51fd` are retained in `failed-launches.json`. The lead's owned run manifest and app state identified its actual terminal before fresh retries. Both successful axes completed through native events. Typed results were verified and acknowledged. Only their owned terminals were normally closed through `hc kill` and `hc rm`; both resource reports confirmed shutdown. See `axis-lifecycle.json`.

No LSP server was started deliberately. The lead's live resource registry is retained separately; its own reviewer/broker lifetime remains for parent closure or natural exit. No raw signals were sent. No user app/core, unrelated process, base edit, tracker, projection or source file was modified.

## Limits and next action

No static typecheck, build, formatter, crash injection or I/O fault injection ran. Tests and actual CLI operations establish runtime behavior, not static typing. No network/native Comfy call, generation, purchase, media operation or production mutation ran.

Fix STD-01 at the prospective serialized-byte boundary. Preserve current reader refusal, valid opaque tokens, short IDs, append-only history and external formats. Obtain a fresh full independent review of any changed source. Parent owns phase completion, tracker/projections, integration and final resource cleanup.
