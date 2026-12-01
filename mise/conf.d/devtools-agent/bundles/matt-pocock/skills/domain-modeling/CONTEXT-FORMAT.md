# CONTEXT.md Format

## Structure

```md
---
schemaVersion: domain-glossary/v2
---

# {Context Name}

{One or two sentence description of what this context is and why it exists.}

## Language

**Order**:
{A one or two sentence description of the term}
_Avoid_: Purchase, transaction

**Invoice**:
A request for payment sent to a customer after delivery.
_Avoid_: Bill, payment request

**Customer**:
A person or organization that places orders.
_Avoid_: Client, buyer, account
```

## New terms

Use the owning `append` command for approved new terms. For example, `{"text":"**Credit**:\nA reduction.\n"}` inserts Credit inside Language before a trailing `## Notes` section. The term remains available to `correct`. Same-or-higher headings end Language; nested grouping headings do not. Duplicate canonical terms fail without changing the source.

## Corrections

Use the owning `correct` command for approved changes to existing definitions. Supply the canonical `term` and one exact, nonempty, single-line prose span as `from`, with its replacement as `to`. See [Record operations](SKILL.md#record-operations) for the command. The operation upgrades historical input safely and preserves unrelated authored bytes.

## Rules

- **Be opinionated.** When multiple words exist for the same concept, pick the best one and list the others under `_Avoid_`.
- **Keep definitions tight.** One or two sentences max. Define what it IS, not what it does.
- **Only include terms specific to this project's context.** General programming concepts (timeouts, error types, utility patterns) don't belong even if the project uses them extensively. Before adding a term, ask: is this a concept unique to this context, or a general programming concept? Only the former belongs.
- **Group terms under subheadings** when natural clusters emerge. If all terms belong to a single cohesive area, a flat list is fine.

## Single vs multi-context repos

Resolve `ALIGNMENT_ROOT` with the shared-context CLI before reading or writing these files. Do not derive it from the repository path, origin slug, ticket key, configuration, or environment.

**Single context (most projects):** One `CONTEXT.md` at the active alignment root.

**Multiple contexts:** A `CONTEXT-MAP.md` at the active alignment root lists the contexts, where they live, and how they relate to each other:

```md
---
schemaVersion: domain-navigation/v2
---

# Context Map

## Contexts

- [Ordering](./src/ordering/CONTEXT.md) — receives and tracks customer orders
- [Billing](./src/billing/CONTEXT.md) — generates invoices and processes payments
- [Fulfillment](./src/fulfillment/CONTEXT.md) — manages warehouse picking and shipping

## Relationships

- **Ordering → Fulfillment**: Ordering emits `OrderPlaced` events; Fulfillment consumes them to start picking
- **Fulfillment → Billing**: Fulfillment emits `ShipmentDispatched` events; Billing consumes them to generate invoices
- **Ordering ↔ Billing**: Shared types for `CustomerId` and `Money`
```

The skill infers which structure applies:

- If `CONTEXT-MAP.md` exists, read it to find contexts
- If only an alignment-root `CONTEXT.md` exists, single context
- If neither exists, create `CONTEXT.md` at the alignment root lazily when the first term is resolved

When multiple contexts exist, infer which one the current topic relates to. If unclear, ask.

## Versioned records

New glossaries declare `schemaVersion: domain-glossary/v2` in YAML frontmatter. New context maps declare `schemaVersion: domain-navigation/v2`. Keep `type`, `title` and other authored metadata when present. The templates above show current output. Their unversioned historical forms remain supported v1 input. Use scripts/records.ts create, read, check and append as described in [Domain record contracts](references/contracts.md). Ordinary term definitions and relationship prose have no separate version. Resolve domain files below `domains/<domain>/CONTEXT.md`, not the source-tree locations in the historical map example above.




