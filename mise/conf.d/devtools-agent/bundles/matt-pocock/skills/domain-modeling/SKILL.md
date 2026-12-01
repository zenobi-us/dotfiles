---
name: domain-modeling
description: Build and sharpen a project's domain model. Use when the user wants to pin down domain terminology or a ubiquitous language, record an architectural decision, or when another skill needs to maintain the domain model.
user-invocable: true
---

## Language

All agent-authored prose MUST follow **ASD-STE100 Simplified Technical English**. Apply it to questions, explanations, recommendations, issue text, reports, handoffs, and procedures.

- Use short, complete sentences and active voice.
- Use one term for one meaning.
- Put conditions before commands.
- Use imperative sentences for procedures.
- Keep code, identifiers, commands, quoted text, product names, and exact domain terms unchanged.
- Use the `iso-24495-1` skill for the full rule set.

# Domain Modeling

Before reading or writing domain artifacts, use the `agent-core:shared-context` skill from the repository root. Use the root that the skill resolves as `ALIGNMENT_ROOT`; every structure below is rooted there. Follow [ALIGNMENT-ROOT.md](../../ALIGNMENT-ROOT.md).

Actively build and sharpen the project's domain model as you design. This is the *active* discipline — challenging terms, inventing edge-case scenarios, and writing the glossary and decisions down the moment they crystallise. (Merely *reading* `CONTEXT.md` for vocabulary is not this skill — that's a one-line habit any skill can do. This skill is for when you're changing the model, not just consuming it.)

Inspect source code and committed domain artifacts when you check the model. Use `/reading-and-writing-tickets` to read issue tracker content and resolve its canonical path or URL. Treat that content as planning input, not as codebase truth. This skill owns domain terms and decisions, not ticket mechanics.

## File structure

Read `CONTEXT-MAP.md` under the CLI-reported `ALIGNMENT_ROOT`.

For one domain, the map points to:

```text
<ALIGNMENT_ROOT>/CONTEXT.md
<ALIGNMENT_ROOT>/docs/adr/
```

For multiple domains, the map points to:

```text
<ALIGNMENT_ROOT>/domains/<domain>/CONTEXT.md
<ALIGNMENT_ROOT>/docs/adr/
```

Keep ADRs central under `docs/adr/`. Do not put domain documents or ADRs under
the repository source tree.

Create files lazily. Update `CONTEXT-MAP.md` when you create the first domain
document. Update `docs/adr/index.md` when you add or rename an ADR.

## During the session

### Challenge against the glossary

When the user uses a term that conflicts with the existing language in `CONTEXT.md`, call it out immediately. "Your glossary defines 'cancellation' as X, but you seem to mean Y — which is it?"

### Sharpen fuzzy language

When the user uses vague or overloaded terms, propose a precise canonical term. "You're saying 'account' — do you mean the Customer or the User? Those are different things."

### Discuss concrete scenarios

When domain relationships are being discussed, stress-test them with specific scenarios. Invent scenarios that probe edge cases and force the user to be precise about the boundaries between concepts.

### Cross-reference with code

When the user states how something works, check whether the code agrees. If you find a contradiction, surface it: "Your code cancels entire Orders, but you just said partial cancellation is possible — which is right?"

### Update the domain context inline

When a term is resolved, update the domain file linked from `CONTEXT-MAP.md`
immediately. Use root `CONTEXT.md` for one domain and
`domains/<domain>/CONTEXT.md` for multiple domains. Do not batch these updates.
Use the format in [CONTEXT-FORMAT.md](./CONTEXT-FORMAT.md). After a shared-root
write, read the shared-context publishing procedure.

`CONTEXT.md` should be totally devoid of implementation details. Do not treat `CONTEXT.md` as a spec, a scratch pad, or a repository for implementation decisions. It is a glossary and nothing else.

### Offer ADRs sparingly

Only offer to create an ADR when all three are true:

1. **Hard to reverse** — the cost of changing your mind later is meaningful
2. **Surprising without context** — a future reader will wonder "why did they do it this way?"
3. **The result of a real trade-off** — there were genuine alternatives and you picked one for specific reasons

If any of the three is missing, skip the ADR. Use the format in
[ADR-FORMAT.md](./ADR-FORMAT.md), use the `agent-core:shared-context` skill to resolve its path for `<ID>`, and update
`docs/adr/index.md`.

## Context resolution

Before reading or writing workflow or domain artifacts, use the `agent-core:shared-context` skill from the repository root. Use the root that the skill resolves as `ALIGNMENT_ROOT`. Use the repository root for source code and ordinary project files. Do not inspect the prompt or environment, or derive an alignment path by hand.

For a write under a shared `ALIGNMENT_ROOT`, use the `agent-core:shared-context` skill to resolve tracker, workflow, source, and ADR targets. Use that skill to update the source index only after a source directory changes and to apply the publishing procedure after the write.
Follow [ALIGNMENT-ROOT.md](../../ALIGNMENT-ROOT.md) for the complete rule.

## Record operations

Before creating, reading or changing a domain record, read [Domain record contracts](references/contracts.md). Use the installed scripts/records.ts command after shared-context resolves the alignment root and target. New records use v2. Read-only commands accept the documented unversioned v1 shapes without changing bytes. Authorised mutation uses the shared contract upgrader before the content change. Unknown identities and unsafe YAML stop the operation. Preserve historical records.

Use create for new records, append for approved new terms or navigation links, correct for an approved correction to an existing definition, and status for an approved ADR status change. Retain original decisions. Resolve each new ADR path and update the index with a separate approved append. These operations do not grant publication authority.

```sh
OWNER=/absolute/installed/domain-modeling
"$OWNER/scripts/records.ts" check --root "$ALIGNMENT_ROOT" --artifact CONTEXT.md
"$OWNER/scripts/records.ts" append --root "$ALIGNMENT_ROOT" --artifact CONTEXT.md --request /absolute/approved-term.json
"$OWNER/scripts/records.ts" correct --root "$ALIGNMENT_ROOT" --artifact CONTEXT.md --request /absolute/approved-correction.json
"$OWNER/scripts/records.ts" status --root "$ALIGNMENT_ROOT" --artifact docs/adr/0001-example.md --request /absolute/approved-status.json
```

Glossary append inserts approved new terms inside Language, before its next same-or-higher heading. Grouped entries remain inside Language. Trailing sections remain unchanged. Duplicate canonical terms reject without writing. Navigation and ADR append still write at EOF.

Append request example: `{"text":"**Invoice**:\nA request for payment after delivery.\n_Avoid_: Bill\n"}`. Correction request example: `{"term":"Invoice","from":"request for payment after delivery","to":"request for payment for delivered goods"}`. Select one literal prose span; the command preserves labels, links and comments. Status request example: `{"status":"superseded by ADR-0002"}`. Creation takes `{"content":"<complete Markdown>"}` and writes the current identity without reformatting authored content. See [upgrade rules](references/upgrades.md) for explicit conversion.

