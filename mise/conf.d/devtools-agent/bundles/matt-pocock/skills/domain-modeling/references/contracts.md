# Domain record contracts

## Consumed boundaries

The owner creates glossaries, context maps, numbered ADRs and an ADR index. CONTEXT-FORMAT.md defines canonical terms and navigation. ADR-FORMAT.md defines numbered decisions and optional status. SKILL.md consumes those files and maintains their links. diagnosing-bugs reads vocabulary and ADRs. codebase-design/DESIGN-IT-TWICE.md and tdd use domain terms. These consumers do not require versions on individual paragraphs, definitions, relationships or decision prose.

| Family | Consumed structure | Historical input | Current output |
| --- | --- | --- | --- |
| domain-glossary | One title, one Language section, unique bold canonical terms | domain-glossary/v1: unversioned CONTEXT.md | domain-glossary/v2 |
| domain-navigation | Context map or Architecture decisions/ADR index title and Markdown links | domain-navigation/v1: unversioned map or index | domain-navigation/v2 |
| architecture-decision | One title, decision prose, optional status | architecture-decision/v1: unversioned numbered ADR | architecture-decision/v2 |

V1 has neither schema nor schemaVersion. V2 requires exactly schemaVersion with the family identifier. Explicit unknown identifiers, mixed identities and explicit v1 labels fail. Recognised explicit identifiers select the family to validate; authored headings and titles do not override them. Only unversioned legacy detection classifies Language sections first, navigation titles second, then decision prose. The owning CLI also verifies the canonical path. A record with incompatible structure stops rather than guessing another family. No earlier tagged domain contracts are supported.

One nonempty level-one title is required. A glossary requires at least one unique, nonempty canonical `**Term**:` label at the start of a line inside its Language section. Inline emphasis and labels in other sections are not entries. Nested grouping headings remain allowed. Navigation requires at least one Markdown link. ADR status, when present, is proposed, accepted, deprecated or superseded by ADR-NNNN (at least four digits). ADR prose must follow its title. Validation does not decide whether a domain definition or architecture decision is correct.

The validator uses mq to parse Markdown. Frontmatter must be a unique-key YAML mapping. Aliases, anchors, explicit tags, nonfinite numbers, negative zero, CR and NUL bytes are rejected. Unknown authored metadata and all prose are retained. Comments, ordering, links, term spelling and decision text are not normalised. No OKF contract is redefined: existing type/title metadata stays authored data. Markdown, YAML and shared manifest definitions retain their external owners.

## Operations

Resolve the alignment root and each ADR target through shared-context first. Invoke the absolute installed scripts/records.ts with --root set to that alignment root. Paths must name CONTEXT.md, CONTEXT-MAP.md, domains/<domain>/CONTEXT.md, docs/adr/index.md or docs/adr/NNNN-slug.md. Parent directories must exist and must not use aliases. Workflow artifacts, snapshots, receipts and other historical paths are not live records.

- read returns the original Markdown bytes. check reports detected identity. Both leave records unchanged.
- create accepts a JSON request with only content. It validates the record and writes v2 exclusively; an existing path fails.
- append accepts only text. For a glossary, it inserts a newline and the authorised text inside Language, before the next same-or-higher heading. It adds a separating newline before that heading. If no such heading follows, it appends at EOF. Other records retain EOF append behavior. Existing authored bytes remain unchanged. The resulting record must validate, including canonical term uniqueness.
- correct accepts only term, from and to. It corrects exactly one literal prose span in an existing glossary definition. Select a canonical term and nonempty single-line source and replacement text. Missing terms, absent or repeated source text, and attempts to change labels, links or comments fail without writing. Historical input safely upgrades before correction. Unrelated terms, metadata, comments and links remain byte-identical.
- status accepts only status and applies only to ADRs. It changes only the scalar value or inserts the missing status line. Folded and literal indicators, indicator comments, indentation and terminating newlines remain unchanged. Supersession text does not rename or rewrite the referenced decision.
- upgrade converts a single selected record. bulk-upgrade takes an explicit JSON array of paths and reports each persisted result. Current records remain byte-identical during pure conversion.

Mutation authority comes from the user or calling workflow, not the command. These commands do not commit, publish, change storage routes, repair links, allocate ADR numbers or create directories. Use the existing shared-context and index procedures for coordinated multi-file work. Do not use append to replace existing terms or decisions. Keep an accepted ADR's original decision; record a later decision separately and change its status only when authorised.

Public manifest validation resolves every declaration. The shared skill-contracts owner owns manifest validation, upgrade planning and atomic persistence. This owner supplies interpretation, content validation and lossless conversion. Accepted historical formats are never installation-time rewrite targets.


