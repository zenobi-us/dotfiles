---
name: narrative-repo-setup
description: Set up or reopen narrative repositories, validate consumed facet metadata, and preserve authored anchors and existing records.
disable-model-invocation: true
---

# Narrative Repository Setup

Use this skill to create missing narrative anchors or reopen an existing workspace. Use specialist skills to write stories, change facets, or reconcile canon.

## Resolve roots first

Use shared-context to resolve the active alignment root before running commands. Keep facets in the source repository. Keep CONTEXT.md, docs/agents/, and docs/adr/ at the resolved alignment root. Read existing context and relevant decisions first.

## Owning commands

Resolve this installed skill directory as NARRATIVE_REPO_SETUP_ROOT. Use the absolute entrypoint from any directory:

```sh
"$NARRATIVE_REPO_SETUP_ROOT/scripts/router.ts" reopen /absolute/repository /absolute/alignment
"$NARRATIVE_REPO_SETUP_ROOT/scripts/router.ts" setup /absolute/repository /absolute/alignment
```

Reopen validates existing facet metadata and reports missing anchors without writing. Setup performs the same validation before creating missing directories and anchors. Both commands refuse unknown explicit identities, conflicting reserved identity fields, malformed facets, duplicate IDs, and ambiguous legacy detection. Failure during validation leaves the workspace unchanged.

Setup preserves every existing anchor and facet byte. It never merges prose, changes existing instruction files, or converts records. If neither AGENTS.md nor CLAUDE.md exists, setup creates AGENTS.md with anchor pointers. Otherwise, review the existing pointer manually. Setup does not create fictional facts or example facets.

## Existing layouts

The optional final argument is a JSON layout file. Map default relative locations to existing relative locations. Apply the same layout to setup and reopen. Paths remain under their corresponding resolved root. Symlinks and path traversal are refused. Both commands validate the complete destination plan across the resolved roots before any writes. Anchor files must have distinct paths. A file cannot also be a directory or an ancestor of another destination. These rules include AGENTS.md and CLAUDE.md. Facet directories may share paths or nest; each record is read once. Existing equivalent locations are explicit choices, not automatic moves.

```json
{
  "characters": "cast",
  "docs/agents/narrative-domain.md": "docs/narrative-domain.md"
}
```

Supported layout keys are the default directories and anchor paths listed below, plus docs/adr. Existing domain and workflow prose remains authoritative. If a layout differs from the default template, review the generated prose and record the actual paths before writing facts.

## Boundaries and ownership

| Boundary | Consumer requirement | Owner |
| --- | --- | --- |
| Common facet frontmatter | id, type, name, status, canon, era; stable IDs and relative links | narrative-repo-setup |
| Specialist character and faction frontmatter | Specialist kind-based records | character-designer and faction-designer |
| Domain document | Authored facet terms, metadata guidance, IDs, and status rules | Project author |
| Workflow document | Authored storage locations and update rules | Project author |
| CONTEXT.md and docs/adr/ | Project language, canon boundary, decisions | Project author |

The continuity-keeper, character-designer, and faction-designer guidance consumes the domain/workflow anchors. Those anchors are prose, not machine record envelopes. Do not add schemaVersion to prose or opaque assets. Setup does not claim specialist canon, continuity, session, character, or faction contracts as outputs.

The common narrative-facet/v1 definition describes type-based YAML frontmatter. Types are story, character, place, faction, technology, history, term, and event. Statuses are draft, active, retired, and archived. IDs use <type>.<lowercase-hyphenated-slug>. Related facets use normal relative Markdown links. Unknown extension metadata and authored bodies remain untouched.

Unversioned common facets use exactly the same structural reader. Specialist unversioned character-record/v1 and faction-record/v1 readers use the definitions owned by those specialists. Explicit specialist v2 inputs resolve to those same owners. Unknown identities never fall back to legacy detection. Ordinary Markdown without facet metadata is exempt. Empty, scalar, and sequence YAML headers and mappings without facet or identity fields remain ordinary prose. Mapping fields id, type, or kind claim facet metadata. Explicit or reserved identity fields still require strict validation.

Setup produces no versioned domain records; its produced contract list is empty. Accepted contracts are declared independently in contracts.json. There are no upgrade procedures. Neither historical acceptance nor setup permission authorizes conversion.

## Default workspace

| Location | Purpose |
| --- | --- |
| characters/ | Character facets |
| stories/ | Stories and story-specific notes |
| timeline/ | Dated events and sources |
| world/places/ | Places |
| world/factions/ | Factions |
| world/technology/ | Technology |
| world/history/ | History |
| world/terms/ | Terms |
| CONTEXT.md | Premise, scope, tone, truths, canon boundary, terms |
| docs/agents/narrative-domain.md | Facet guidance |
| docs/agents/narrative-workflow.md | Storage and lifecycle guidance |
| docs/adr/ | Hard-to-reverse decisions |

Templates live in templates/. They contain author prompts, not invented setting facts. Preserve existing anchors even if they lack expected sections. Report missing canon boundaries, domain terms, or unclear paths for human review.

## Report and verify

Report the resolved roots, validated facets and contracts, preserved anchors, created paths, missing anchors, and unresolved path or canon decisions. Review existing instruction pointers manually.

Exercise setup and reopen on isolated fixtures. Compare complete file bytes before and after read-only and refused operations. Validate contracts.json with the public skill-contracts router. Use the owning commands, not helper tests alone.


The regression suite launches the absolute executable router directly. Its shebang uses `bun --install=fallback`, as the documented owning commands do. Keep this runtime policy when running regressions with an empty `node_modules` directory.
