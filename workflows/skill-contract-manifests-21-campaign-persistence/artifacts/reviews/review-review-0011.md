# Campaign persistence review — attempt 2

## Verdict

FAILURE for 964fd6f25026b5f2ab55fca4a726d2ef1566157a. Four blocking findings remain. All four old finding IDs are resolved on this source. Existing regressions pass but miss the safety-field boundaries below.

## Frozen scope

- **Ticket/backend:** tracker/tickets/skill-contract-manifests-21-campaign-persistence.md; local-markdown.
- **Specification:** tracker/initiatives/skill-contract-manifests/index.md.
- **Source/base branches:** feature/skill-contract-manifests-21-campaign-persistence; master.
- **Reviewed commit/tree:** 964fd6f25026b5f2ab55fca4a726d2ef1566157a; 3c645656fbd39bf7e5a7b18751e5886ffac1142e.
- **Frozen review base:** 29dcd93c625ccbde488c843eb9f86f04c972125a.
- **Timestamp:** 2026-11-30T21:43:55.976Z.
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence.
- **Publication/alignment checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- **changed_scope:** ["mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"].
- **affected_contracts:** ["ttrpg-campaign/v1","ttrpg-campaign/v2","skill-contract-manifest/v1","shared skill-contracts UpgradeOwner safeUpgrade API","campaign HTML comment and START/END delimiter privacy boundary","SKILL_CONTRACTS_ROOT installed shared-runtime lookup","ttrpg-gm .skill archive create/read/update commands"].
- **integration_checks:** [{"argv":["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts"]},{"argv":["mise","exec","--","bun","--install=fallback","mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"]}].

Reviewed the full committed three-dot diff and the direct owner-scoped diff from the frozen base to the reviewed commit. Commits: 0b00bb24 saves; 0e94094f usage; 6ec5219d title; 56e5d423 identity; 4456c369 identity guidance; 964fd6f2 installed runtime.

Changed files:

- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/SKILL.md
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts.json
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/upgrade-v1-v2.json
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v1.md
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/examples/campaign-v2.md
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/package.ts
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.ts
- **Source:** mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md

Read the ticket, initiative, original owner-request-4 evidence, fix-0008, fix-complete-0009, fix snapshot, original review, context map, glossary, domain instructions and ADR index. The only listed ADR concerns Pi Ink. It does not govern campaign persistence. All findings use NO ADR.

## Standards

### Independent axis

One documented-contract violation. In campaign-owner.ts:61, adult-mode validation searches the whole document rather than the validated header field. A disabled campaign with matching internal state becomes unreadable if opaque narrative contains the inline text `**Adult Mode:** enabled`. Both owner definitions say other narrative remains opaque (contracts/campaign-v1.json:14,19 and campaign-v2.json:14,19). Read, update and upgrade therefore reject otherwise supported content. Parse the exact Adult Mode value from visibleHeader and compare that value with INTERNAL_STATE. No baseline smell warrants a separate finding. Source-only review of commit 964fd6f25026b5f2ab55fca4a726d2ef1566157a, limited to ttrpg-gm. No builds, lint, tests, formatters or runtime scenarios ran. The reported failure follows from source inspection, not execution. The parent must verify the scenario.

Run cc036fe5-4b3f-4cac-87c8-9cdc8f783e52; verified delivery SHA-256 a7d9fa835255491636f16c452395d6817da38f430b8d5d5ead38be7a198b74b0. The axis reviewed source only. It ran no build, lint, tests or formatter. Its medium finding maps to S-002 below. No optional smell findings.

### S-002 — P2 — Read adult mode from its validated field

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:61–62.

Owner definitions campaign-v1.json:14,19 and campaign-v2.json:14,19 keep authored narrative opaque. The ticket requires preservation of narrative and unrelated fields during supported updates.

Validation uses whole-document `content.includes("**Adult Mode:** enabled")`. An inline phrase in unknown lore therefore overrides the actual disabled header during validation. The otherwise valid record has one disabled metadata line and matching internal false state.

Observed for v1 and v2: append `The old note says **Adult Mode:** enabled.` under an unknown lore section. Real read, update and upgrade commands each exit 1. They print no campaign and preserve exact bytes. This blocks supported reads and mutations of opaque narrative.

Required change: derive adult mode from the unique validated visible Adult Mode field. Compare that value with the actual INTERNAL_STATE setting. Do not interpret metadata-like substrings in narrative. Validate both versions through the reproduction commands below. Expect successful reads and authorized Location updates, with the lore preserved exactly.

## Spec

### Independent axis

Two partial requirements remain. The corruption-recovery guidance still directs the GM to show recovered campaign data in player chat. The new validator also permits duplicate safety fields, including duplicates introduced by an otherwise supported field update. Both conflict with the delivered privacy and ambiguity boundaries. No unrelated scope expansion found. Reviewed owner commands, packaged runtime selection, manifests, historical acceptance, update splicing, guidance, examples and regression coverage at 964fd6f25026b5f2ab55fca4a726d2ef1566157a. Source-only review: no build, lint, tests, formatter, services or runtime scenarios ran. LSP was unavailable as supplied; initialization was not repeated. Behavioral consequences below are source-derived inferences, not observed executions.

Run 48b5dd39-60bb-499a-9076-a94741511a6e; verified delivery SHA-256 278a4d269aae159a93faf0a84fddea82d2441d281199d55c007a1d1d9491773e. Its two P2 findings map to P-004 and P-005 below. These remain separate from the Standards axis. No unrelated scope expansion was found.

### P-004 — P2 — Remove the private-data corruption fallback

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md:248; corruption protocol at lines 241–252.

The ticket requires: “Verify hidden state is not leaked” and “Update the owning guidance and examples with the delivered behaviour.” The normal reader and save-failure guidance now separate private state from player chat. The retained corruption protocol still tells the player: “Here's what I recovered: [valid data]”. It first directs extraction of valid sections without limiting those sections to public content.

This is a guidance inconsistency in the changed owner reference, not an observed CLI disclosure. [INFERENCE] Following that fallback can disclose valid INTERNAL_STATE or hidden character/companion sections when a different section is corrupt. It blocks the guidance acceptance criterion because the exceptional path bypasses the new privacy boundary.

Required change: retain recovered sections in a private local draft. Limit recovery chat to known public recap content and questions. Explicitly exclude hidden state and unvalidated full sections. Validation: use mq to inspect the Campaign File Corruption procedure and walk a malformed-save recovery with synthetic private markers. No private marker may enter the player response. This interactive guidance scenario was not executed in this review; only the conflicting instruction was inspected.

### P-005 — P2 — Reject duplicate safety metadata before persistence

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:70; field replacement at lines 95–99.

The ticket requires: “Preserve authored narrative, hidden information, safety settings, and unrelated fields during supported updates.” Both owner definitions require rejection of malformed or ambiguous content before writing.

Safety validation checks only that Lines and Veils each exist. It does not require uniqueness. Field replacement permits newlines and new safety metadata. An authorized Lines update can therefore persist two contradictory Lines fields.

Observed for v1 and v2: request `{"section":"Lines","expected":"[Topics never included]","text":"No gore\n**Lines:** Gore allowed"}`. Update exits 0. A subsequent GM read exits 0 and contains both `**Lines:** No gore` and `**Lines:** Gore allowed`. A later targeted update cannot select one because updateRange rejects duplicate markers.

This blocks safe persistence: the producer writes an ambiguous safety record that its consumer accepts. Required change: require one unambiguous Lines field and one Veils field in the safety section. Reject updates that introduce duplicates. Validate the same request through owning commands; expect nonzero rejection and byte-identical original content for both versions.

## Additional command review

### R-001 — P2 — Replace only the authorized adult-mode fields

NO ADR. File: mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts:92–93; validation at line 61 also permits the result.

The ticket requires preservation of unrelated fields and safety settings. The owner contract says adult_mode changes both settings together. Its update must not change opaque narrative.

The adult-mode branch uses unanchored string replacements. Put `GM note: **Adult Mode:** disabled` before the valid campaign title. This is accepted opaque header content. A false-to-true update changes the note instead of the actual public metadata line, then changes the internal setting.

Observed for v1 and v2: read succeeds before mutation. The adult_mode update exits 0. GM output shows the unrelated note changed to enabled and internal adult_mode true. Player output still reports `**Adult Mode:** disabled`. The saved bytes differ from the authorized two-field replacement. Whole-document validation accepts this inconsistent save because the changed note contains enabled.

This blocks the update contract: it changes unrelated authored text and leaves public/private safety settings inconsistent. Required change: select exact validated ranges for the visible Adult Mode field and the SETTINGS adult_mode field. Check expected values at those ranges, then replace only those ranges. Validate with the header-note fixture below. Expect the note unchanged and both actual fields enabled. Keep this mutation finding separate from S-002's read-only false rejection.

## Prior finding dispositions

| Prior ID | Disposition on reviewed source | Exercised evidence |
| --- | --- | --- |
| S-001 | Resolved | V1/v2 public reads select the validated Session Summary title and omit an unknown secret heading. GM reads and source bytes remain exact. |
| P-001 | Resolved | The same default-read commands confirm the privacy fix for the separately reported Spec finding. |
| P-002 | Resolved | The real package CLI creates the archive used for extraction. Extracted help, create, GM/public read and update succeed outside the repository with documented installed SKILL_CONTRACTS_ROOT. |
| P-003 | Resolved | V1/v2 reads and authorized updates accept ordinary schema/schemaVersion prose. Unknown/mixed identities still reject and preserve bytes. |

Historical review-review-0005.md remains unchanged and applies only to its old commit. These dispositions do not reuse that verdict.

## Runtime verification

All source checks bind to 964fd6f25026b5f2ab55fca4a726d2ef1566157a / 3c645656fbd39bf7e5a7b18751e5886ffac1142e. Each auxiliary axis completed before these checks ran. No personal campaign data was used. Temporary roots were /tmp/campaign-review2-smoke-1ihUKK and /tmp/campaign-review2-safety-b0Q6lg; both were removed.

| Command/scenario | Cwd | Observed result |
| --- | --- | --- |
| `mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts` | Source checkout | Exit 0; 5 pass, 0 fail, 410 assertions. Ran once. |
| `mise exec -- bun --install=fallback mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts validate --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm` | Source checkout | Exit 0; produces v2 only, accepts v1/v2; both definitions and declared upgrade procedure resolve. Ran once. |
| Same public router, `resolve --skill mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm --contract ttrpg-campaign/v1` and v2 | Source checkout | Each exit 0; resolved authoritative owner files. |
| `mise exec -- bun /tmp/campaign-review2-smoke.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence` | /tmp | Exit 0; 102 command executions with assertions and explicit bug observations. |
| `mise exec -- bun /tmp/campaign-review2-safety.ts /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-21-campaign-persistence` | /tmp | Exit 0; 14 command executions; adult narrative rejection and duplicate Lines persistence reproduced for both versions. |

The smoke harnesses return zero when their expected observations are confirmed. Their exit status is not a product-success verdict. The four safety-field observations above are product defects.

The 102-command run exercised historical/current exact GM reads, public title selection, unknown narrative privacy, ordinary schema prose, authorized Location updates, stale requests, no-op upgrades, unknown and mixed identities, malformed PC delimiters, adult mismatch, CRLF rejection and immutable historical upgrade rejection. Every rejected operation left source bytes unchanged. Supported Location updates changed only the selected value plus the declared v1 prefix.

The real package CLI's verify and package commands exited 0. Tar extracted that CLI-produced archive. Extracted v1/v2 creates produced current saves; public/GM reloads and authorized updates succeeded. Empty, relative and missing SKILL_CONTRACTS_ROOT values rejected updates without printing campaign content or changing bytes. The scoped regression suite also exercised absent runtime lookup. The independent smoke used the installed authoritative runtime at /home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts, not a copied validator.

## Reproduction commands

Run from the frozen source checkout. Use a new temporary directory for each case. Set SKILL to the absolute reviewed owner directory and point SKILL_CONTRACTS_ROOT at the installed authoritative owner. These snippets recreate the independently observed failures without retaining the throwaway harnesses.

```sh
SKILL="$PWD/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm"
export SKILL_CONTRACTS_ROOT=/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts
TMP=$(mktemp -d /tmp/campaign-review-repro-XXXXXX)
export TTRPG_CAMPAIGNS="$TMP"
# Repeat each selected case for v1 and v2.
VERSION=v2
```

### S-002

```sh
mise exec -- mq --allow-http-import --lockfile /tmp/campaign-review-repro.lock -I raw -F raw \
  'import "github.com/harehare/okf.mq" | . + "\n## Unknown Lore\nThe old note says **Adult Mode:** enabled.\n"' \
  "$SKILL/examples/campaign-$VERSION.md" -o "$TMP/probe.md" --no-clobber
mise exec -- bun --install=fallback "$SKILL/scripts/campaign.ts" read probe
# Observed: exit 1. Expected: successful public read, unchanged campaign bytes.
```

### P-005

Use a fresh temporary directory, then:

```sh
mise exec -- mq --allow-http-import --lockfile /tmp/campaign-review-repro.lock -I raw -F raw \
  'import "github.com/harehare/okf.mq" | .' "$SKILL/examples/campaign-$VERSION.md" \
  -o "$TMP/probe.md" --no-clobber
printf '%s' '{"section":"Lines","expected":"[Topics never included]","text":"No gore\n**Lines:** Gore allowed"}' > "$TMP/request.json"
mise exec -- bun --install=fallback "$SKILL/scripts/campaign.ts" update probe "$TMP/request.json"
mise exec -- bun --install=fallback "$SKILL/scripts/campaign.ts" read probe --gm
# Observed: both exit 0; two contradictory Lines fields persist.
# Expected: update rejects and original bytes remain unchanged.
```

### R-001

Use a fresh temporary directory, then:

```sh
mise exec -- mq --allow-http-import --lockfile /tmp/campaign-review-repro.lock -I raw -F raw \
  'import "github.com/harehare/okf.mq" | replace(., "# Ash Harbour - Session Summary", "GM note: **Adult Mode:** disabled\n# Ash Harbour - Session Summary")' \
  "$SKILL/examples/campaign-$VERSION.md" -o "$TMP/probe.md" --no-clobber
printf '%s' '{"section":"adult_mode","expected":"false","text":"true"}' > "$TMP/request.json"
mise exec -- bun --install=fallback "$SKILL/scripts/campaign.ts" update probe "$TMP/request.json"
mise exec -- bun --install=fallback "$SKILL/scripts/campaign.ts" read probe
mise exec -- bun --install=fallback "$SKILL/scripts/campaign.ts" read probe --gm
# Observed: update succeeds; note enabled, public disabled, internal true.
# Expected: note disabled, public enabled, internal true.
```

## Coordination and tooling limits

Shared-context independently resolved repository-backed alignment, tickets, initiatives and workflow publication through the designated checkout. Source and publication checkouts share /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. The read-only inspector found valid history and the exact clean reviewed source. Its generic ownership field remains unknown; the supplied matching owner receipts/native parent observation establish this authorized fresh child, not a takeover.

Supplied worktree-coordination/v2 observations show no hard blockers, proposed reservations or scope overlaps. Tickets 19-godot and 23-domain-records have distinct observed paths. Inventory remains incomplete because of unrelated unavailable historical roots, linked ticket drift and noncanonical goal records. Unknown scopes are not compatibility proof. No goal dispatch applies. No ports or exclusive runtime resources were used.

Observed master at cb14ec3c1fa7165f2582bf7be4780c970fa1b10f. Since the frozen review base, its changed paths are only workflow publication for tickets 19, 21 and 23. Shared upgrades.ts blob is 04dfb74c475bb3c9227cb4fb2732511ab0e27f96 on source and base. Shared contracts.ts blob is 4d4fc99a206350051eb7fa5027046afb43e88f5b on both. No shared runtime drift was observed. This is not merged-candidate validation.

LSP cannot initialize because this workspace lacks a valid TypeScript installation. The known failure was not repeated. No static typecheck is claimed. Real Bun owning commands, producer/consumer checks and package-runtime execution supplied runtime evidence. P-004 is instruction inspection, not a claimed runtime disclosure.

## Auxiliary closure and handoff

Standards: run cc036fe5-4b3f-4cac-87c8-9cdc8f783e52, terminal t2xz; Spec: run 48b5dd39-60bb-499a-9076-a94741511a6e, terminal t2xy. Both emitted native completed sequence 2. Typed axis-review/v1 deliveries were verified and acknowledged. Both tabs were removed; desktop inventory no longer contained their terminals. No services were started.

Spec owned processes 3835211 and 3855905 stopped through terminal closure. Standards terminal closure left stopped/reparented OMP 3835338 and Python child 3848103 alive. Their recorded boot ID, start ticks and command/parent relationships were verified before TERM; OMP also needed CONT to process TERM. The owning resources observer then reported both stopped and shutdown confirmed. No unrelated process was stopped. The parent retains closure of this main reviewer terminal t2xx.

Temporary smoke scripts, fixtures and archives are removed after this proof. No source, tracker, projections, commits, branches or integration state were changed. Only this review artifact and review-0011.yaml are authorized durable outputs.

Standards: one blocking P2 finding, no optional smell findings. Spec: two blocking P2 findings. Additional command review: one blocking P2 finding. Verdict: FAILURE. Parent owns tracker comments, phase completion and any subsequent authorized fix.

