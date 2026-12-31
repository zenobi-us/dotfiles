# Correction operations

The tracker owns correction authority, current meanings, and the existing shared coverage lifecycle. The [correction playbook](../../capturing-ideas/references/corrections.md) owns analysis and genuine user interaction.

From the selected repository, invoke the installed tracker's absolute `scripts/records.ts` path:

```sh
records.ts correction propose --repository "$REPOSITORY" --idea "$ID" --request /absolute/proposal.json
records.ts correction apply --repository "$REPOSITORY" --idea "$ID" --request /absolute/approval.json
```

These are ordinary terminal operations. Optional `--shared-context-base` selects an isolated store. Intermediate operations do not consume a final handoff.

## Propose before approval

Supply current `expected_sha256`, `analysis: {adjustment, intent_comparison, classification}`, and `changes`. Compare original stated intent and current confirmed concepts. Classification is `accuracy`, `changed-meaning`, or `new-intent`.

`new-intent` returns `recommendation: "new-idea"`, `persisted: false`, and no changed records. It never captures or adds concepts. New capture requires its own explicit request.

Each correction change is `{concept_id, text, meaning_changed, coverage_changed, explanation}`. Both decisions are required booleans, not inferred from hashes or spelling. Select unique current stable IDs. Accuracy requires both decisions false. Changed meaning or questioned coverage requires at least one true. Coverage can be questioned without changing text.

The owner persists a `tracker-corrections/v1` proposal in the selected idea. It saves before/after wording and revisions, the analysis, an ID, a content-basis hash, and an exact `question`. The checklist remains unchanged. New proposals do not approve earlier ones.

## Apply current explicit approval

Read the saved proposal and present its exact question. Supply current `expected_sha256`, `proposal_id`, and `confirmation: {approved: true, question, answer: {text, source}}`. The question must exactly match that proposal. Retain genuine conversation evidence and use a new answer source. Prior correction, coverage, or linked grilling approval cannot substitute for this answer. The API validates declared provenance; it cannot authenticate the caller's claim about a human response.

The current source hash and the proposal's idea-content basis must both match. Changes to meaning, scope, metadata, or authored body stale the proposal. Applied proposals cannot apply twice. A rejected or stale request changes no checklist bytes. Obtain new approval after a new proposal; never replay an old answer.

Approved accuracy records establish a scoped equivalence chain. Current meaning uses that approved chain, not text similarity. Meaning changes or questioned coverage receive a fresh writer-owned revision. Old approvals cannot resurrect that revision, even after a wording round trip. Only affected clarification labels reopen. Keep prior confirmations, grilling results, original research, destination links, unknown metadata, comments, and authored body.

The ordinary `update` interface still owns metadata, display order, and explicit scope add/remove. Confirmed checklist updates require an additional `confirmation` with a genuine positive answer and the exact question `Approve checklist update at <expected_sha256>: <JSON.stringify(fields)>?`. Confirmed wording changes use correction proposals instead. Initial unconfirmed capture corrections retain their existing approved-update contract. Reordering does not change meanings or reset valid confirmations.

After applying, use ordinary public read/list, exploration status, and coverage status. Subsequent conversion retains the universal all-current-concept grilling gate, even for partial destination writes. Accuracy equivalence does not skip destination publication or content-freshness checks. No correction operation writes a destination or starts an interview or conversion.

## Contracts

Embedded `tracker-corrections/v1` uses `contracts/corrections-v1.json` and `scripts/corrections.ts`. Ideas remain `tracker-idea/v1`; old records need no rewrite. Grilling and coverage use the same current-meaning owner. Results remain `tracker-result/v2`. This is not a second lifecycle or coverage implementation. Read-only operations never migrate historical evidence.
