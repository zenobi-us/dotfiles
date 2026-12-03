# Narrative Domain

Markdown facet files are the source of truth. CONTEXT.md owns project language and canon boundaries. docs/adr/ owns hard-to-reverse decisions.

## Facet metadata

Use one Markdown file per reusable facet. Common facets require id, type, name, status, canon, and era in YAML frontmatter. Use IDs of the form <type>.<slug>. Slugs use lowercase letters, digits, and hyphens.

Valid types: story, character, place, faction, technology, history, term, event. Valid statuses: draft, active, retired, archived. Link related facets with relative Markdown links.

Common explicit identity is schemaVersion: narrative-facet/v1. Unversioned common facets remain readable without conversion. Setup does not create facets.

Specialist character-record and faction-record contracts belong to character-designer and faction-designer. Their kind-based metadata does not use the common type-based contract. Use the specialist owner for changes and conversion.

Keep authored prose and opaque assets unversioned. Unknown metadata remains authored content. Reopen validates known fields without rewriting YAML or Markdown.

