# Continuity record review

## Verdict

FAILURE. CK-001 permits a promise record with stale required evidence to be persisted.

## Frozen scope

- **Ticket:** tracker/tickets/skill-contract-manifests-28-continuity-records.md. Backend: local-markdown.
- **Source branch:** feature/skill-contract-manifests-28-continuity-records. Base branch: master.
- **Source commit:** 205345133135e22d99656306ef416e3e2a2aad94.
- **Source tree:** b291e3dd10b062479ebabc9133097fd3cc86c391.
- **Review base:** e5fb99387bf9bd7bf762b9a290afa3195bf34d98.
- **Review timestamp:** 2026-12-03T03:30:42.477636+00:00.
- **Reviewed paths:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper; mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json; mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json.
- **Affected contracts:** continuity-review/v1, promise-reveal-record/v1, continuity-approved-change/v1, skill-contract-manifest/v1.

The two-dot comparison includes base-only workflow metadata absent from frozen source. It does not represent product deletions. The three-dot comparison has 16 changed product files. Both writing release metadata files advance from 0.1.5 to 0.1.6. Source remains clean at the supplied commit and tree. Publication uses the surviving Dotfiles checkout with the same real Git common directory. No source, tracker, projection, manifest, or prior artifact was modified.

## Standards

Fresh independent session: f1d95e6f-26a1-42ca-974d-0dff4d1e01d2.

Documented-standard breaches: none found. Heuristic smells: none warrant a change.

Reviewed commit 205345133135e22d99656306ef416e3e2a2aad94 against e5fb99387bf9bd7bf762b9a290afa3195bf34d98 using the three-dot diff. Inspected the two-dot comparison separately. Its workflow deletions and fixture rename detection arise from the two base-only workflow commits, not the product commit.

Read AGENTS.md, CONTEXT-MAP.md, CONTEXT.md, docs/agents/domain.md, and docs/adr/index.md. The listed Pi Ink cleanup ADR does not govern this slice. NO ADR change is required.

All three record families have separate produced and accepted declarations and local authoritative definitions. The owner uses the shared manifest loader rather than a competing manifest validator. Unknown identities fail without legacy detection. No historical structured input or conversion is claimed.

Guidance retains semantic review in the existing skill procedure. Story and workspace owners retain prose and metadata writes. New records preserve original JSON bytes and use exclusive creation. Approved changes require separate caller approval attestation, an unresolved finding with a matching decision owner, review evidence, and distinct before/after snapshots. Prior review verdicts remain unchanged.

The example review states a chronology conflict with source locators. The fixture update adds an explicit recording explanation without changing dates. The writing plugin and marketplace versions both change from 0.1.5 to 0.1.6.

Inspected source-bound implementation evidence and the PR draft. Validation was not rerun because the parent owns execution.

## Spec

Fresh independent session: 111cbaaa-4a8b-4294-8de9-2be6fd9e2a14.

No spec findings. Reviewed 205345133135e22d99656306ef416e3e2a2aad94 against e5fb99387bf9bd7bf762b9a290afa3195bf34d98 for ticket skill-contract-manifests-28-continuity-records.

1. Trace outputs: records.md maps reviews, promise/reveal fields, and approved changes to separate contracts. Suggestions do not grant write authority.
2. Define owner boundaries: all three schemas, the owner validator, current-only compatibility, and empty upgrades are explicit. Story, character, workspace, and repository owners retain their formats and writes.
3. Preserve records: the CLI writes original JSON bytes with exclusive creation. Review chronology, evidence, authored extensions, and previous verdicts remain intact. Approval requires separate matching caller authority and decision, plus an unresolved finding and verified snapshots.
4. Exercise real behavior: the supplied evidence includes a semantic review of the dated death and later appearance, not merely schema validation. The smoke procedure preserves the original story, applies the approved recording clarification, records the change through the owner CLI, and retains the prior FAIL verdict. It checks suggestion-only and refusal byte preservation.
5. Declare and resolve independently: produces and accepts each list the three actual families. The supplied command log records public validation and all three public resolutions. Definitions remain owner-local. No historical structured input or conversion is claimed.
6. Update guidance: SKILL.md, promise guidance, records.md, and examples explain the delivered commands, approval boundary, immutable records, and prose exemptions.

Writing plugin and marketplace versions both change from 0.1.5 to 0.1.6. No additional product behavior appears outside the named owner. The two-dot comparison also shows base-only workflow records and rename detection against fixture copies; these are not changes introduced by the reviewed commit's three-dot diff.

NO ADR: no relevant accepted ADR changes this owner contract.

## Lead reviewer validation finding

The two reports above are retained separately. Neither axis found the collision below. Their static assessments do not override observed CLI behavior.

### CK-001 — high — Required promise evidence can be bypassed

NO ADR: the accepted Pi Ink cleanup ADR does not govern continuity records. This violates ticket criterion 3, “Preserve chronology, evidence links, authored narrative, previous verdicts, and the authority required to record approved changes.” It also contradicts records.md: “record verifies source bytes before exclusive creation.”

- **File and line:** mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper/scripts/router.ts:53.
- **Supporting definition:** references/promise-reveal-record-v1.schema.json:83–107 requires nonempty evidence but permits unknown root metadata.
- **Observed behavior:** A promise draft with evidence[0].sha256 set to 64 zeroes exits 1 and creates no output. Adding only an unknown sources: [] makes the same record exit 0 and persist exact input bytes. The expression value.sources ?? value.evidence selects a field from another family instead of the declared promise evidence. This bypasses evidence validation and blocks completion.
- **Required change:** Select evidence by the validated schemaVersion. A promise record must always verify value.evidence; a review must always verify value.sources. Unknown metadata must not select evidence or authority for any family. Preserve supported unknown metadata without granting it semantic control.
- **Real validation:** artifacts/evidence/review-0005/cli-checks.json retains both drafts, exact argv/cwd/stdout/stderr, exit codes, output existence, and byte equality. This independently reproduces the supplied parent observation rather than adopting its verdict.
- **Regression validation:** Run mise exec -- bun test mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper/scripts/records.test.ts after adding the collision case. Run the documented owner record command with stale required evidence plus sources: []; require nonzero exit, absent output, and unchanged input. A valid evidence record with that unknown metadata must still persist exact bytes. Cover review evidence: [] and approved-change extra sources/evidence fields without allowing them to replace required family fields.

## Acceptance assessment

All six original criteria remain in scope. The owner traces all three boundaries and retains semantic review as the existing claim-comparison procedure, not a purported automatic reviewer. It references existing story, character, and workspace owners without interpreting their external formats. Produced and accepted declarations are independent and resolve publicly. Historical structured input and upgrade paths are empty; no legacy conversion is claimed or required.

The fixture review identifies Ava's dated death on 2040-01-01 and unexplained speech on 2040-01-02. Identity is consistent. Character state and chronology conflict. The recording explanation is not present before the authorised correction. Faction, technology, licensed-canon, and wider-scope claims are outside this fixture. The retained semantic evidence therefore demonstrates actual review reasoning rather than record copying alone.

The isolated authorised update adds only “A recording of” to the later scene. It preserves dates, the pre-change snapshot, original review bytes, and the prior FAIL verdict. Missing or wrong caller approval refuses recording. Matching flags attest an already-authorised caller decision; they neither authenticate an owner nor grant permission. Unsupported conversion refuses and retains the old review and narrative bytes. Ordinary prose remains exempt.

CK-001 leaves criterion 3 and the unsafe-operation validation requirement incomplete. No separate semantic-review or historical-conversion blocker is asserted.

## Exercised validation

- **Regression suite:** 2 passed, 0 failed, 34 assertions through mise exec -- bun test and the scoped records.test.ts path.
- **Current readers:** All three documented example read invocations exit 0 and return their JSON bytes.
- **Public operations:** validate and resolve succeed for all three owner declarations.
- **Owner smoke:** Review and promise creation pass. Wrong approval refuses. Matching separate approval records the actual fixture update. Prior review bytes and FAIL remain unchanged. Unsupported conversion refuses without a rewrite.
- **Collision controls:** Stale promise evidence refuses without the extension and succeeds with sources: []. Stale review sources plus evidence: [] refuse. Approved-change unknown sources/evidence and decisionOwner cannot replace required approval flags or the review checksum.
- **Existing evidence:** All 18 implementation artifact checksums and byte counts match. All 24 retained command outcomes match their recorded expected exit codes. The full logs and source binding were inspected.
- **Source identity:** The final observation confirms the frozen commit, tree, clean source, and common Git identity.

Full new CLI logs are in artifacts/evidence/review-0005/cli-checks.json and collision-matrix.json. The exact two-dot diff is frozen-diff.log. Prior binding checks are prior-artifact-verification.json. Source checks are source-observation.json. Receipt outputs bind each file's SHA-256, byte count, and media type.

## Independent sessions and limits

Both axes ran in fresh nested muxer sessions, without implementation or prior reviewer reuse. Both completed, delivered schema-bound results, and were acknowledged after transport verification. Their owned terminals were killed and removed. Both post-close resource observations report confirmed shutdown. nested-resources.json retains before/after observations; nested-pane-observation.json retains the app observation. No owned external service was created.

The axes were read-only and did not execute validation. The lead reviewer ran the owner CLI, public resolver, and regression suite. Approval remains a trusted caller procedure. Semantic correctness beyond this fixture remains the skill's review procedure, not a schema guarantee. No merge, integration candidate, commit, push, or tracker completion was attempted. Shared writing metadata overlap needs an integration recheck against the then-current base, not a global implementation lock.

## Next step

Fix CK-001 in a fresh authorised fix session. Then obtain a fresh exact-source review. The parent owns phase completion, tracker publication, and later integration.

Independent axis totals: Standards 0 findings; Spec 0 findings. Lead validation: 1 high blocking finding, CK-001.
