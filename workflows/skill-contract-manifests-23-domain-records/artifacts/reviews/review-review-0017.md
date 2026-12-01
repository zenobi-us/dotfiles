# Domain record review — attempt 3

## Verdict

FAILURE. Standards: zero blocking findings. Spec: one blocking P2 finding, DOMAIN-SPEC-004. All four earlier findings are resolved. No implementation, fix, merge, push or finish is authorised by this review.

## Source and authority

Timestamp: 2026-12-01T07:24:59.442Z.
Ticket: tracker/tickets/skill-contract-manifests-23-domain-records.md. Backend: local-markdown.
Initiative: tracker/initiatives/skill-contract-manifests/index.md.
Source branch: feature/skill-contract-manifests-23-domain-records. Base branch: master.
Reviewed commit: 7cc4b89ff041029dc6d702ad2d17676bf17421b7.
Reviewed tree: 75f9cb82c96aee1e835009daa6fb3d2eb01c16a7.
Review base: 3c85b9271b4f39a3c57f1f7ea71e2b52818e2946.
Diff: git diff 3c85b9271b4f39a3c57f1f7ea71e2b52818e2946...7cc4b89ff041029dc6d702ad2d17676bf17421b7.
Parent: events/review-start-0016.yaml. Result: events/review-0017.yaml.

Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-23-domain-records.
Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
Both checkouts use the same real Git common directory. Shared-context independently resolved repository-backed alignment, ticket, initiative, workflow and evidence paths from the publication checkout. Source remained clean at the frozen commit and tree before and after command checks. Publication is outside source. Prior artifacts retain their recorded checksums.

## Scope and hazards

All 12 changed files across commits 0ccc07bb, 3c8dd6be and 7cc4b89f were reviewed. Changed scope is mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling, mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json and mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json.

Affected contracts: domain-glossary/v1, domain-glossary/v2, domain-navigation/v1, domain-navigation/v2, architecture-decision/v1, architecture-decision/v2, skill-contract-manifest/v1, and plugin version metadata.

review-start-0016 records parent ownership, explicit review authority, confirmed fixer shutdown, no domain-owner dependency and no contested domain resource. Other streams have independent owners. Shared marketplace and Matt Pocock plugin version fields advance from 0.1.18 to 0.1.21. These fields can conflict during integration. Reconcile metadata against the current base and rerun candidate-bound checks. This source review does not approve conflict resolution or an integration candidate. Base-only advancement does not invalidate frozen source review.

## Standards

The independent Standards session reports PASS: zero documented-standard findings and no separate Fowler heuristic worth reporting. It reviewed all 12 files and applied repository instructions, domain preservation guidance, TypeScript guidance and comment guidance. Tooling-enforced issues were excluded. Its research was static and read-only.

DOMAIN-STD-001 is resolved. owner.ts:177-185 changes block-scalar content separately from indicators, comments, indentation and newline boundaries. The focused suite covers historical/current folded and literal scalars, indicator comments, and following/final metadata. Reviewer public-command smoke also preserved a folded indicator comment and following metadata during historical/current status changes.

The sole repository ADR, docs/adr/0001-pi-ink-cleanup-trust-boundary.md, concerns device execution. It does not govern domain record interpretation or mutation.

## Spec

The independent Spec session found one blocking interpretation defect in the full diff. Reviewer public-command execution confirmed its static finding. Other requirements have implementation, guidance and operational evidence. No independent prose-versioning or owner-boundary scope defect was found.

### DOMAIN-SPEC-004 — P2 — Prose classification overrides explicit ADR identity

**Location:** mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts:11. Related logic: lines 9-15 and 56-60.

**ADR:** NO ADR. The repository ADR concerns Pi Ink device operations, not record-family selection. The initiative and domain owner's ADR contract govern this finding.

**Requirement:** The initiative says, “Validate artifact content against its declared source contract.” The ticket requires, “Update record creation, reading, and authorised mutation together.” ADR-FORMAT.md permits a short decision title and authored decision prose. references/contracts.md requires one title, decision prose and optional status; it does not reserve Language sections or navigation-like titles in explicit ADRs.

**Description:** inspect identifies schemaVersion but always derives family through classify. classify treats any level-two Language heading as a glossary and certain titles as navigation. Its identity comparison then rejects an explicitly declared architecture-decision/v2 record that satisfies the ADR structure. Ordinary authored wording therefore overrides a recognised explicit identity. This blocks creation, reading and authorised status changes for valid current records.

Reviewer fixtures used canonical numbered ADR paths and these two bodies, each with schemaVersion: architecture-decision/v2 frontmatter:

```md
# Use Rust

## Language

We choose Rust because memory safety matters.
```

```md
# Context map

We retain this name because users know it.
```

For both fixtures, check, read, status and create returned exit 1 with “Unsupported record identity or record kind.” Existing bytes remained unchanged and rejected creation created no file. This is a compatibility failure, not a destructive-write failure.

**Required change:** Derive the family from a recognised explicit identifier and validate that family. Use legacy classification only when the identifier is absent. Retain canonical-path checks and reject unknown identities and family/path mismatches. Do not special-case these example headings.

**Validation command:** Run the public scripts/records.ts check, read and status --request on docs/adr/0003-language.md under an isolated --root. Use {"status":"accepted"} for status. Run create against an unused numbered ADR path with {"content":"<the complete v2 ADR>"}. Repeat for the navigation-like title. Require success, preserved decision prose and the requested status. Keep unknown-identity and wrong-path rejection byte-identical. Also run mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts. Exact executed argv and failures are in artifacts/evidence/review-0017/validation.json.

## Earlier findings

| Finding | Result | Reviewer evidence |
| --- | --- | --- |
| DOMAIN-STD-001 | Resolved | Historical/current folded status changes preserve indicator comment, metadata and prose; suite covers literal/folded and final/following metadata |
| DOMAIN-SPEC-001 | Resolved | Public correct upgrades historical input and changes only the selected definition span; comment/link edits reject unchanged |
| DOMAIN-SPEC-002 | Resolved | Historical/current reads accept repeated inline emphasis and grouped canonical labels |
| DOMAIN-SPEC-003 | Resolved | Historical/current append inserts Credit before Notes; correct addresses Credit; duplicate Invoice rejects unchanged |

## Producer and consumer evidence

Approved owner-request-6 identifies glossary, context-map, numbered ADR and ADR-index boundaries. Its original request 19 matches SHA-256 0e884e1462725776b786c6e486de0bc0d949bab2e49e3e3618ca7be5a57869ae. Pinned producer guidance at 32f03b1de98d9a5de018ab21106e22fbc6395c65 establishes the historical glossary and navigation shapes. Current CONTEXT-FORMAT.md, ADR-FORMAT.md and SKILL.md define production. diagnosing-bugs reads the glossary and ADRs. codebase-design/DESIGN-IT-TWICE.md and tdd use glossary vocabulary. Individual definitions and ordinary relationship or decision prose have no separate identity. Shared manifest validation and persistence remain with skill-contracts.

## Acceptance and validation

| Acceptance criterion | Result |
| --- | --- |
| Inventory context/ADR consumers; exempt prose | Pass; approved owner evidence and actual consumers checked |
| Define owner contracts, validation and compatibility | Partial; declarations resolve, but explicit ADR interpretation fails |
| Creation, read and authorised mutation preserve content | Partial; earlier fixes pass, but valid current ADR operations reject |
| Exercise current/historical operations and safe rejection | Performed; suite and isolated public commands exercised; new defect reproduced |
| Independent produces/accepts and public resolution | Pass; produces v2 only, accepts v1/v2; six definitions and three procedures resolve |
| Guidance and examples match delivered behaviour | Partial; guidance is updated, but the general ADR template is not reliably accepted |

The required focused suite passed once: 9 tests, 233 assertions, zero failures, 308.26 seconds. The required public manifest validation passed. Full outputs are in artifacts/evidence/review-0017/regression.log and manifest.log.

Public shebang smoke exercised historical/current glossary corrections, insertion, duplicate rejection, folded status changes, safe conversion, navigation and ADR creation/read/append, unknown identity rejection and real repository historical reads. It retained exact authored bytes for unrelated content and rejected operations. All four repository record shapes passed their historical readers unchanged. Eight explicit-ADR operations reproduced DOMAIN-SPEC-004. The 47 probe and checksum assertions passed; some assertions intentionally confirm the observed defect and are not acceptance success. Full argv, cwd, exit codes, stdout/stderr, fixtures and checksum observations are in validation.json.

## Lifecycle and preservation

Both axes ran concurrently in fresh non-focusing tabs in the existing source workspace at depth 2. Standards and Spec reported through prose only. No invented schema or typed axis result slot was used. Both native hc waits reported done. Neither child started tests, services or eval helpers. Both owned tabs were killed and removed. The app no longer listed them. Prior process identities stopped, and no process remained tagged with either run ID. Manual sessions have no router run manifests; resources returned ENOENT. Direct process and terminal evidence confirms shutdown without claiming router confirmation.

Only this immutable review, checksum-bound evidence and review-0017 result are published. Source, tracker, projections, manifest and historical artifacts remain unchanged. The parent owns review acknowledgement, tracker comment, publication commit and reviewer-tab closure.

Standards: 0 blocking findings. Spec: 1 blocking P2 finding, DOMAIN-SPEC-004.
