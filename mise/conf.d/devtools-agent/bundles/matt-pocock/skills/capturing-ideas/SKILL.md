---
name: capturing-ideas
description: Captures an explicit idea request from one sentence and the current conversation, saves stable concepts, and returns a canonical reference without research or an interview.
user-invocable: true
---
# Capturing ideas

Save an idea only when the user explicitly requests capture. Ordinary discussion creates no record.

## Capture

1. Use the session's resolved repository identity. If absent, resolve it with `shared-context`. Ask no repository or storage-selection question.
2. Use only the supplied sentence and current conversation as content. Keep the sentence byte-for-byte, including whitespace and punctuation.
3. Write one or two short expansion paragraphs. Add no unstated requirements. Extract a concept checklist from stated intent. Assign each concept a unique, stable ID, such as `exact-text`.
4. Put agent-proposed exploration directions in `suggestions`, never in the checklist. Save named relationships without a `ref` when the conversation supplies no canonical reference. Preserve all supplied canonical initiative and ticket associations. Associations establish no coverage.
5. Read [Idea operations](../reading-and-writing-tickets/references/ideas.md). Use its public `create` command immediately. Generate a collision-resistant idea ID, such as a short title plus a UUID. Do not ask for checklist approval before saving.
6. Return the canonical reference and concept checklist with IDs. Report persistence only after the public command succeeds. Keep unresolved relationships visible.

Resolve installed skill roots to absolute paths. Scripts belong to their owner skill, not the repository. Use the source checkout's owner scripts when testing an unpublished skill.

## Boundaries

Read only operation guidance, required resolver configuration, and the idea being reopened or explicitly updated. Do not inspect project records or source code to expand capture. Do not research, grill, convert, implement, initialize storage, migrate routes, create claims, or write workflow receipts. Do not require a ticket tracker definition: ideas use the initiative store even when executable tickets use an external adapter.

For example, “Keep my exact note and reopen its concepts next week” can produce `exact-text` and `reopen-concepts`. It does not authorize reminders, search, or implementation. Keep “next week” in the expansion without inventing a scheduled action.

## Reopen and correct

Use the public `read` and `list` operations in [Idea operations](../reading-and-writing-tickets/references/ideas.md). For an adjustment to a saved idea, follow [Correct an idea](references/corrections.md). Analyze intent before recommending a correction or new idea. Preserve the original sentence and stable concept IDs. Capture a new desired outcome only after an explicit capture request.

## Contract ownership

The tracker owns `tracker-idea/v1` and `tracker-result/v2`. Shared-context owns `shared-context-resolution/v1`. Use their validators; do not create a second record format. Conversation text and human checklists are prose, not separate machine records. No schema migration is supported.
