# Character record review

## Verdict

FAILURE. Both independent axes found the same consumer-visible precision defect. The findings remain separate by axis. Stored-byte checks passed.

## Scope

Ticket: `tracker/tickets/skill-contract-manifests-27-character-records.md` (local-markdown).
Spec: `tracker/initiatives/skill-contract-manifests/index.md`.
Source branch: `feature/skill-contract-manifests-27-character-records`; base branch: `master`.
Reviewed commit: `da268f2e4de6f1e3c54f7a7ccb81049072247465`.
Reviewed tree: `595e6e1629f7c168efe4980e05dc3435963fb252`.
Exact review base: `4219747c91c3d8e6a7065e0acc8ebac77896c46b`.
Timestamp: `2026-12-02T22:17:39.148088+00:00`.

Changed scope:
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`

Affected contracts: `character-record/v1`, `character-record/v2`, `skill-contract-manifest/v1`.

Reviewed the exact two-commit diff, original ticket criteria, complete initiative, owner guidance, schemas, adapter, router, tests, examples, implementation-0002/start-complete-0003 receipts, and PR snapshot. The complete diff is retained in `artifacts/evidence/review-0005/exact-diff.txt`. Base-only workflow evidence appears as removals in this comparison because source predates publication. These are not character-source deletions or permission to remove published history.

## Standards

Hard documented violations: none found. No relevant ADR applies; ADR 0001 concerns Pi Ink cleanup. No actionable Fowler smell found.

STD-1 — P2 correctness risk, NO ADR. scripts/records.ts:44 converts all YAML metadata through toJS(); router.ts:18 serializes the result. A targeted read returned custom: 9007199254740992 for authored custom: 9007199254740993. Unknown extension metadata can therefore change meaning in reader output, even though persistence remains byte-safe. Expose a lossless metadata representation or refuse values the reader cannot represent. Validate an unsafe integer and negative zero through the actual CLI. This is a correctness concern, not a hard documented-standard breach.

Observed CLI checks passed for historical read without writes, exact upgrade insertion, exact note append, unknown-version refusal, and immutable-record refusal. Both refused operations retained identical bytes. Upgrade preserved the unsafe integer's original lexeme.

### STD-1 — P2 — Reader silently rounds authored numeric metadata

NO ADR. The ADR index lists only the unrelated Pi Ink cleanup decision.

- File: `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.ts:44`.
- Output callsite: `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/router.ts:18`.
- Description: `toJS()` maps accepted YAML extension values to JavaScript numbers. Public JSON output changes `9007199254740993` to `9007199254740992` and `-0` to `0`. The reviewer independently reproduced both outputs. This is a correctness risk, not a hard documented-style breach or Fowler smell.
- Required change: Provide an exact reader representation for extension metadata. Preserve raw YAML with exact values, or explicitly refuse values that cannot be represented. Do not silently return changed values. Retain safe persistence behavior.
- Validation command: `"$CHARACTER_DESIGNER_ROOT/scripts/router.ts" read /tmp/character-precision.md`. Use current and historical fixtures with top-level and nested unsafe integers and negative zero. Assert exact output representation or explicit refusal, and unchanged source bytes.
- Blocking reason: Consumers cannot trust the public reader to return authored extension values.

## Spec

Spec: one P2 finding (SPEC-01; NO ADR). The ticket requires creation, loading and authorised changes to preserve unrelated fields. The public reader rounds accepted extension metadata: serial: 9007199254740993 becomes 9007199254740992 in v1 and v2 read output. Fix the lossless representation at records.ts:42-44 and verify public CLI output, not only stored bytes.

The remaining reviewed requirements are covered. The owner limits contracts to consumed fallback frontmatter; backstory, dialogue, relationships and references remain authored Markdown. Workspace metadata remains externally owned. Production declares only v2; acceptance independently includes unversioned historical v1 and explicit v2. Both definitions and the upgrade procedure resolve through the public validator. Creation, read, append-note and explicit upgrade work through actual commands. LF and BOM/CRLF historical upgrades preserve all original bytes except the inserted identity line. Refused future, explicit-v1, competing and duplicate identities, unmatched legacy records and immutable mutations leave bytes unchanged. No additional scope-creep finding.

### SPEC-01 — P2 — Preserve unknown numeric metadata when loading records

NO ADR. No applicable character-record ADR exists in the index.

- File: `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.ts:42-44`.
- Requirement: “Update real character creation, loading, and authorised changes together while preserving voice, relationships, authored narrative, references, and unrelated fields.”
- Description: Both accepted versions permit arbitrary metadata. The independent Spec session read v1 and v2 facets with `serial: 9007199254740993`; both returned `9007199254740992`. Persisted bytes remain unchanged, but loading does not preserve the unrelated field value.
- Required change: Define a lossless reader representation for values outside JSON number precision. Expose exact extension YAML or an exact typed value representation. Keep current create, append-note, and upgrade byte preservation.
- Validation command: `"$CHARACTER_DESIGNER_ROOT/scripts/router.ts" read /tmp/character-precision.md`, repeated for v1 and v2 with nested large integers. Verify exact public values and unchanged bytes.
- Blocking reason: The loading operation fails the original preservation criterion.

## Original acceptance criteria

1. Identify consumed character records, facet storage, backstory references, and dialogue structures without versioning ordinary fiction prose: covered. Only fallback frontmatter has a contract; authored body and reference guides remain prose.
2. Define owner contracts, validators, compatibility, production and acceptance while reusing workspace owners: covered. v1 is the detected historical unversioned fallback; v2 is explicit. Repository templates remain externally owned.
3. Update real creation, loading, and authorised changes while preserving narrative and unrelated fields: incomplete because of SPEC-01. Creation and mutation preserve stored bytes; reader output can lose numeric meaning.
4. Exercise current and historical records and unchanged refused conversions: covered by actual CLI checks and regressions. This does not negate the reader defect.
5. Declare production and acceptance independently and resolve all declarations publicly: covered. Produces only v2; accepts v1 and v2. Manifest validation and both public resolutions passed from `/tmp`.
6. Update guidance and examples; keep prose and opaque assets exempt: covered. Guidance documents fallback scope, create/read/append-note/upgrade, safe conversion, and refusal.

## Independent validation

`artifacts/evidence/review-0005/checks.json` retains complete commands and stdout/stderr.

- `mise exec -- bun --install=fallback test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.test.ts`: exit 0; 5 tests, 53 assertions.
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/router.ts read mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/historical.md`: exit 0; historical identity returned.
- Public `skill-contracts/scripts/router.ts validate --skill <absolute-owner>` and `resolve --skill <absolute-owner> --contract character-record/v1` and `character-record/v2`: exit 0 from `/tmp`.
- Reviewer smoke: 17 actual CLI commands, with exact-byte assertions. Historical read, automatic upgrade plus append, second append, current creation, overwrite refusal, invalid-request refusal, unsupported/competing/duplicate identities, explicit BOM/CRLF upgrade, immutable refusal, and evidence-path refusal passed. See `smoke.json`.
- Precision reproduction: actual `read` returned changed unsafe-integer and negative-zero values while leaving stored bytes unchanged. See `read-precision.json`.
- Final source identity remained exact and clean. See `final-source-identity.json`.

The Spec child separately exercised 30 public owner and manifest commands. The Standards child separately exercised read, upgrade, append, unknown-version refusal, and immutable refusal. Their retained result envelopes record commands and limits. They ran no test suites and made no source edits.

## Independent sessions and shutdown

- Standards: fresh nested run `4bd0e3d8-7139-4926-b488-5cad3148a19a`; result hash `762e4513f7af02b5ef385b0fce2897d065b6d6783c9493f7cc770ab1edbb4259`.
- Spec: fresh nested run `9890c16f-2ba6-4fff-b0ea-07345a5a9417`; result hash `c795339423ac971b6d43f76277b29317ae339708fbc583422c58bc66cfc9ab8c`.

Both result envelopes passed transport verification and acknowledgement. Both owned terminals were closed and removed. The Spec session left two owned OMP worker daemons. Their exact PID/start-tick/run identities were verified before SIGTERM; pidfd exit observation succeeded. Final resource reports confirm shutdown for both runs. The app listing confirmed removal of both child tabs while retaining the source workspace and reviewer tab. No earlier session was resumed or reused.

## Coordination and limits

Consumed coordination: `artifacts/evidence/review-start-0004/coordination.json`, SHA-256 `7c4cf9b0223defa36085547b1c06e6270c7cd6b76732219d1422c5011283f220`. The delegated phase-start remains the authorization for this active review. Inspection reported valid history and the exact clean source; its generic unknown-ownership retry observation does not authorize a duplicate reviewer.

Writing marketplace/plugin version overlap requires an integration recheck against the then-current base. It is not a global source-review blocker. Unrelated malformed historical goal records and unknown streams remain unmodified and are not presumed compatible. Base advancement does not change this source review.

No race-condition audit, personal-data operation, broad filesystem threat-model audit, explicit bulk-upgrade run, or fresh static-type check was performed. Runtime checks provide the reported evidence. No source, tests, tracker, projections, manifests, earlier artifacts, commits, merge, or push were changed by this review. Temporary smoke fixtures were removed. Parent owns phase completion, publication, tracker changes, and integration.

## Axis summary

Standards: 1 P2 correctness finding; no hard documented-standard breach. Spec: 1 P2 finding; unrelated metadata preservation during loading is incomplete.
