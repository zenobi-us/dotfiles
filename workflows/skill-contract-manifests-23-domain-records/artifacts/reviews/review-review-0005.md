# Domain record review

## Verdict

FAILURE. Standards: one blocking P2 finding. Spec: two blocking P2 findings, including one reviewer-confirmed finding.

## Source and authority

Ticket: `tracker/tickets/skill-contract-manifests-23-domain-records.md` (Local Markdown).
Initiative: `tracker/initiatives/skill-contract-manifests/index.md`.
Source branch: `feature/skill-contract-manifests-23-domain-records`. Base branch: `master`.
Reviewed commit: `0ccc07bb34f5acbddf701f287a26f171324bd014`.
Reviewed tree: `7366e7b2f8192f52557ee88750d429955a4f69b2`.
Review base: `29dcd93c625ccbde488c843eb9f86f04c972125a`.
Timestamp: `2026-11-30T21:44:59.446100+00:00`.
Parent authorization: `events/review-start-0004.yaml`; result: `events/review-0005.yaml`.

The review used `git diff 29dcd93c625ccbde488c843eb9f86f04c972125a...0ccc07bb34f5acbddf701f287a26f171324bd014`. The source stayed clean and retained its exact commit and tree before and after review. No source, tracker, projection or prior event changed.

Publication checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`. Source checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-23-domain-records`. Both resolve to the same real Git common directory. Shared-context independently resolved repository-backed ticket, initiative and workflow records from the publication checkout.

## Scope and integration hazards

The changed scope contains `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling`, the bundle marketplace, and the Matt Pocock plugin metadata. Affected contracts are domain-glossary/v1 and v2, domain-navigation/v1 and v2, architecture-decision/v1 and v2, skill-contract-manifest/v1, and plugin version metadata.

Both plugin version fields are `0.1.19`, up from `0.1.18`. These shared fields overlap other streams. Reconcile their versions against the integration base. This review does not approve an integration candidate or product-code conflict resolution. Base-only advancement does not invalidate this frozen source review.

The refreshed coordination assessment in review-start-0004 records no domain-owner dependency or contested product resource. It records unrelated incomplete inventory and shared metadata overlap separately. No merge, fix, push or finish is authorised.

## Standards

The independent Standards session found one documented-standard breach. It found no separate baseline smell worth reporting. Its review was static and read-only. The reviewer then exercised the affected owning command.

### DOMAIN-STD-001 — P2 — Preserve YAML block-scalar boundaries during status changes

**Location:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts:116`.

**ADR:** NO ADR. The repository ADR index contains only the Pi Ink cleanup trust-boundary decision. That decision does not govern domain record scalar replacement. The governing rules are the domain owner's preservation contract and the ticket.

**Rule:** `references/contracts.md:17` states, “Comments, ordering, links, term spelling and decision text are not normalised.” Line 26 states, “It changes only the scalar source range or inserts the missing status line.”

**Finding:** Valid folded and literal status scalars pass creation and source validation. The status mutation replaces their complete value range with a plain scalar. It removes the terminating newline. With following metadata, destination validation reports `Frontmatter must be a YAML mapping without duplicate keys.` With status last, it reports `Unclosed YAML frontmatter.` The accepted `status: accepted` operation therefore fails for supported authored YAML. An indicator comment also falls inside the replaced range.

The reviewer reproduced three cases: folded status followed by metadata, literal status last, and folded status with an indicator comment. Creation passed in every case. Status changes failed in every case. The shared persistence layer preserved original bytes after rejection; no corrupt file was committed.

**Required change:** Preserve scalar boundaries and authored comments while changing the semantic status. Retain following metadata and decision bytes. Cover folded and literal styles, indicator comments and final-field placement through the public owning command.

**Validation command:** `"$OWNER/scripts/records.ts" status --root "$FIXTURE" --artifact docs/adr/0002-scalar.md --request "$FIXTURE/status.json"`, with `{"status":"accepted"}`. Seed the ADR with `status: >-\n  proposed\ncustom: authored` in frontmatter. Expect success, the requested status, and unchanged unrelated bytes. Exact inputs and actual failures are in the validation artifact. Also run `mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts`.

## Spec

The independent Spec session found one missing owner operation. It confirmed the approved domain owner boundary, independent production and acceptance declarations, and the scope of the other additions. The reviewer confirmed that gap and found a second interpretation defect through isolated fixtures. These findings remain separate from the Standards axis.

### DOMAIN-SPEC-001 — P2 — Existing glossary definitions have no authorised update operation

**Location:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.ts:24`. Related implementation: `scripts/owner.ts:70-71,110`; owning guidance: `references/contracts.md:29`.

**ADR:** NO ADR. No repository ADR defines glossary mutation. The ticket and existing domain-modeling workflow govern this requirement.

**Requirement:** “Update record creation, reading, and authorised mutation together. Preserve domain terms, authored decisions, comments, and existing links.” Existing owner guidance requires: “When a term is resolved, update the domain file linked from `CONTEXT-MAP.md` immediately.”

**Finding:** The mandatory owning command supports creation, append, ADR status and conversion, but not correction of an existing glossary definition. Creation refuses an occupied path. Append only adds text, rejects duplicate canonical terms, and expressly cannot replace existing terms. Thus an approved vocabulary correction cannot use the owning command and its safe upgrade path. An agent must either stop or bypass that required path.

The reviewer observed the documented command list, rejection of duplicate-term replacement through append, and rejection of an update operation. Existing public tests do not cover glossary corrections.

**Required change:** Provide an owning operation for approved changes to existing glossary definitions. Apply the declared safe upgrade first. Preserve unrelated terms, comments, metadata and links. Update the guidance and exercise historical/current edits plus rejected edits with byte equality.

**Validation command:** `"$OWNER/scripts/records.ts" --help` currently shows no correction operation. Exercise the delivered correction operation on historical and current CONTEXT.md fixtures; verify the selected definition changes and all unrelated bytes remain. Run `mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts` with that behavioral coverage.

### DOMAIN-SPEC-002 — P2 — Inline emphasis is mistaken for canonical glossary terms

**Location:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts:70-71`.

**ADR:** NO ADR. This is a domain record interpretation defect under the ticket's compatibility and authored-content requirements, not a Pi Ink architectural decision.

**Requirement:** “Preserve domain terms, authored decisions, comments, and existing links.” The scope also requires: “Keep ordinary explanatory prose outside independent versioning.” CONTEXT-FORMAT.md defines canonical entries as `**Term**:` followed by their definitions.

**Finding:** The validator treats every Strong node after the Language heading as a canonical term. It does not distinguish entry labels from inline emphasis in a definition. A glossary with distinct Invoice and Credit entries fails if both definitions contain `**required**`. The owning check returns `Glossary requires unique, nonempty canonical terms.` These are not duplicate canonical terms. This also blocks reads, creation, upgrades and unrelated authorised mutations of valid authored content.

The reviewer reproduced this false rejection through the real CLI. The rejected check left fixture bytes unchanged.

**Required change:** Recognise canonical entry labels within the Language section. Exclude ordinary inline emphasis and unrelated sections from canonical-term uniqueness checks. Keep rejection of genuine duplicate entries.

**Validation command:** `"$OWNER/scripts/records.ts" check --root "$FIXTURE" --artifact CONTEXT.md`. Use distinct `**Invoice**:` and `**Credit**:` entries, each with `**required**` inside its definition. Expect success for historical and current records. A duplicate Invoice label must still fail. Run `mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts` with both cases.

## Acceptance checks

| Criterion | Result | Evidence |
| --- | --- | --- |
| Inventory context and ADR consumer structures | Met | Approved owner-request-6 and actual owner/consumer guidance checked. |
| Define owner contracts, validators and compatibility | Partial | Manifest resolves; glossary interpretation fails DOMAIN-SPEC-002. |
| Update creation, reading and authorised mutation together | Partial | Existing glossary correction absent; block-scalar status mutation fails. |
| Exercise current, historical and rejected real operations | Met as review evidence; defects remain | Public CLI fixture matrix and existing suite executed. |
| Declare production and acceptance independently | Met | Public validator resolves all six declarations and three procedures; production is v2 only. |
| Update owning guidance and examples | Partial | Creation/status/conversion guidance exists, but the required glossary correction workflow cannot execute. |

## Producer and consumer evidence

Approved group owner-request-6 references original request 19. Its recorded SHA-256 is `0e884e1462725776b786c6e486de0bc0d949bab2e49e3e3618ca7be5a57869ae`; the original evidence file matches. The assessment is bound to `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Its historical CONTEXT-FORMAT.md was read from that object.

CONTEXT-FORMAT.md, ADR-FORMAT.md and domain-modeling/SKILL.md define the producer boundary. diagnosing-bugs reads the glossary and relevant ADRs. codebase-design/DESIGN-IT-TWICE.md uses glossary vocabulary in design briefs. tdd uses that vocabulary for test names and interfaces. These are real record consumers; none requires separate identifiers on individual prose definitions.

The source's actual CONTEXT.md, CONTEXT-MAP.md, ADR index and numbered ADR all pass the new historical readers without conversion. Isolated historical records upgrade to v2 with only the identity insertion. Current creation is exclusive. Append preserves original bytes, Unicode and links. Plain status mutation succeeds. Unknown identities, invalid status and duplicate canonical terms reject without rewriting fixtures. The five existing tests cover bulk partial persistence, unsafe YAML, immutable paths and symlink rejection.

## Validation and lifecycle

`mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts`: exit 0; five tests, 111 assertions, no failures.

`/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling`: exit 0. All declarations resolve through the public shared validator.

The owning CLI smoke exercised real commands, not helper calls. The three blocking findings remain despite the passing existing suite. Full argv, working directories, exit codes, stdout/stderr, fixture inputs and resource observations are stored in `artifacts/evidence/review-0005-validation.json`. The mise warning about an unset DOTFILE_REPO_ROOT did not change command outcomes.

The parent explicitly authorised fresh manual prose-only axis sessions because code-review has no structured axis contract. Both sessions ran concurrently at depth two in the source workspace, with focus disabled. Neither received a typed result slot or invented schema. Both reported done. Their owned tabs were removed; their observed process identities stopped. The workspace and reviewer session remain for the parent.

Four implementation artifact hashes and byte counts match their authoritative receipt. Prior receipts, snapshots and evidence remain unchanged. Only this immutable review, checksum-bound validation evidence and review-0005 result are published.

Standards: one finding; worst within axis P2. Spec: two findings; worst within axis P2. The parent can record the failed review and arrange a fix. This review authorises no fix or integration.
