# Idea research

Research one canonical idea reference and optional stable concept IDs. Omitted IDs mean the whole idea. Keep findings in an idea-owned exploration record. The idea receives labeled links only.

## Load the current scope

1. Load `shared-context`, `reading-and-writing-tickets`, and `mq-query`. Resolve the session repository and routes. Do not initialize or migrate storage.
2. Resolve `TRACKER_SKILL_ROOT` to the absolute installed `reading-and-writing-tickets` directory. Its scripts are relative to that directory, not the repository. Run them from the selected repository. Read its `references/explorations.md` contract.
3. Prepare a JSON request with `idea_ref` and optional `concept_ids`. Use the canonical reference returned by public idea reads. Never substitute a title, row position, path from another repository, or a guessed ID. If the caller supplies a read hash, include it as `expected_sha256`.
4. Run `"$TRACKER_SKILL_ROOT/scripts/records.ts" exploration prepare --repository "$REPOSITORY" --request /absolute/selection-request.json`.
5. Read the returned `selection`. It contains the current idea hash and selected concept IDs and text. Read the whole idea through `records.ts read --idea <selection.idea_id>` for its original sentence and context. Missing, changed, unsafe, or foreign input stops research. Do not silently choose another concept.

## Investigate and persist

Research directly without an application shell or multiplexer. Optional background research must use the same selection and must return findings, not mutate the idea.

1. Investigate each selected concept against primary sources. Use web reads, official specifications, or first-party source code. Cite credential-free HTTPS source URLs. Keep a citation with each finding.
2. For each concept, write findings or an unresolved question. A source for one concept does not support another concept automatically. Scope changes remain proposals in the research record.
3. Create a new `tracker-exploration/v1` request. Copy the exact `selection` from prepare. Set `kind: research`, a new stable `id`, a descriptive `title`, `status`, `findings`, and `questions`. Each finding contains `concept_id`, `summary`, and `citations`. Each citation contains `title` and `url`. Each question contains `concept_id` and `question`.
4. If research fails, use `status: failed` and `failure_reason`. Retain useful partial findings. A failed record receives no supporting links. If research succeeds with unresolved questions, use `status: completed` and record those questions explicitly. Completed research does not mean completed grilling.
5. Run `records.ts exploration persist --repository "$REPOSITORY" --request /absolute/research.json`. The owner resolves a separate exploration target, validates current scope, and creates the record exclusively. A stale selection requires a new prepare and a review of the changed scope before more research.
6. Keep the returned record reference, hash, and publication requirement. Read it through `exploration read` before attachment. Use `mq` for Markdown inspection. Never place findings in an executable ticket or the idea checklist.

## Attach and publish

1. Prepare `{ "idea_ref": "<canonical idea ref>", "id": "<saved exploration id>", "expected_sha256": "<saved exploration hash>" }`.
2. Run `records.ts exploration attach --repository "$REPOSITORY" --request /absolute/attachment.json`. No extra approval is needed for these supporting links. The owner adds CITATION for findings and NEEDS CLARIFICATION for questions to only their relevant concepts.
3. Reopen the idea through its public read operation. Confirm the labeled links and unchanged concept text, checked state, scope, suggestions, relationships, and status. Existing clarification links remain. Research cannot replace them with CLARIFIED, resolve decisions, establish coverage, or complete grilling or conversion.
4. Apply each resolved store's publication rules. Repository storage needs the caller's normal commit/publication workflow. Shared storage uses `shared-context` publication. Report local-only storage as local. Do not describe a required commit or push as completed.
5. Report the research reference, selected concepts, attached labels, unresolved questions, and actual publication state. If attachment or publication fails, report the persisted research reference and the failed step. Do not rerun persistence or claim full success. No success link may point to a missing or failed record.

A later session can read the persisted record with `exploration read`. Read returns the saved research even if the idea has since changed. A new attachment still requires the original current selection to match.
