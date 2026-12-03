# Narrative Workflow

## Source of truth

CONTEXT.md stores project scope, core truths, canon boundaries, and domain terms. docs/adr/ stores hard-to-reverse decisions. Facet files store reusable setting and story data. Timeline files store dated events and sources. Story files store story-specific arc and continuity notes.

## Storage

Store characters in characters/, stories in stories/, and events in timeline/. Store places, factions, technology, history, and terms in their matching directories under world/. For existing equivalent paths, supply an explicit layout to setup and reopen. Preserve existing authored storage rules.

## Update rule

Create or update a facet when a story introduces a reusable fact. Link it to that story. Record dated consequences in timeline/. Record unresolved questions instead of inventing facts. Run continuity review after changes to shared facts.

Setup creates missing anchors only. Reopen is read-only. Neither operation converts existing records or changes authored domain/workflow documents. Use specialist owners for specialist records.

