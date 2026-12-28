# Grill a canonical idea

Use this branch only when the user selects a canonical idea reference. It needs no application shell, display, launcher, or multiplexer. Keep the ordinary grilling interview for other requests.

## Load current intent

1. Resolve the selected repository with `shared-context`. Use `reading-and-writing-tickets` for all idea and exploration operations. Read its `references/explorations.md` and `references/grilling.md`.
2. Resolve `TRACKER_SKILL_ROOT` to the absolute installed `reading-and-writing-tickets` directory. Its script paths are relative to that skill, not the repository. Run from the selected repository with an absolute `--repository`.
3. Call `exploration prepare` with `idea_ref` and optional `concept_ids`. Omit IDs for the whole idea. Do not infer IDs from display position. Keep the exact returned `selection` and `meanings`.
4. Read the returned compact `idea`: original sentence, expansion, selected concepts, suggestions, and evidence links. Suggestions are not approved scope.
5. For every selected concept's research link, call `exploration read` with its `exploration_id`. Verify the returned canonical reference matches the link. Read the actual findings, citations, and unanswered questions. If a link is missing or invalid, report it; do not invent evidence.
6. Call `exploration status`. A concept without research still needs grilling. A stale confirmation does not cover its new meaning.

## Ask and preserve one question

1. Persist a `tracker-exploration/v2` running snapshot before asking. Include the returned selection and meanings, empty `turns`, `conclusions`, and `suggestions`, and a new ID. You may include the first unanswered question.
2. Ask one question about one selected concept. Give a recommendation, but do not select an answer for the user. Wait for the actual answer.
3. Record that answer verbatim with its real message or operator-answer provenance. Persist a new snapshot with a new ID and `previous: {id, sha256}` from the saved snapshot. Keep every earlier question and answer unchanged. Record the answer before asking another question.
4. Repeat until each selected concept has an actual answer and a proposed conclusion. Use linked research to expose uncertainty, not to choose the user's intent.
5. Put proposed checklist changes in exploration `suggestions`. Do not apply them. If the user separately approves a concrete change, use the current-hash idea update operation. Reload current selection afterward. Changed concept meanings need a new interview; unaffected confirmations remain valid.

If interrupted, persist a new `interrupted` snapshot when possible. Retain the last saved running snapshot if writing fails. In a later session, read the saved snapshot and its chain. Resume with a new running snapshot only if its selected meanings still match. Never replace failed or interrupted history.

## Propose, then confirm

1. Persist `status: proposed` with one conclusion for each selected concept. Each conclusion names `concept_id`, `text`, and `resolves`. Use an empty `resolves` list when no research question is resolved. Otherwise retain each exact research `{ref, exploration_id}`.
2. Show one exact conclusion and its proposed clarification resolutions. Ask one explicit confirmation question. Wait for the actual user answer. Do not preselect approval in a form or supply a default checkbox.
3. If the user does not clearly approve, keep it unconfirmed. A successful command, confidence, research finding, general advice, silence, or an interview exit is not confirmation.
4. Only after clear approval, add `confirmation: {approved: true, question, answer: {text, source}}` to that exact persisted conclusion. Use the actual question, answer, and provenance. Persist one confirmation per snapshot. Keep `proposed` while any selected conclusion remains unconfirmed.
5. After every selected conclusion receives explicit approval, persist `status: confirmed`. Do not invent an answer to finish the record.
6. Call `exploration resolve` with the saved ID and hash. Only this tracker operation can add concept confirmations and change the selected research labels from NEEDS CLARIFICATION to CLARIFIED. It retains the original research reference and adds a grilling-result reference.

## Reopen and report

Read the saved result and call `exploration status` in a fresh command. Show which concepts remain incomplete. Re-read the idea to verify that the original sentence, suggestions, comments, scope, checkboxes, coverage, and unrelated confirmations remain intact.

Follow every returned publication requirement. `ok: true` means the local operation passed; it does not mean Git publication occurred. If publication is required but fails, report the persisted records, attached links, and pending publication separately. Do not repeat persistence with an existing ID. An unresolved clarification still blocks grilling readiness even if another conclusion was confirmed.

Stop here. Grilling does not create or update initiatives or tickets, start conversion, or mark the idea done. `/to-spec` and `/to-tickets` are separate, explicit work owned by later workflows.
