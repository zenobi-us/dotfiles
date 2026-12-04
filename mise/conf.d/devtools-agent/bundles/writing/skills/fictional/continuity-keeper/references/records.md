# Record boundaries

## Ownership

`continuity-review/v1` records the completed review procedure and its evidence. `promise-reveal-record/v1` records the promise fields from `promise-and-reveal-tracking.md`. `continuity-approved-change/v1` records a separately authorised source update. These definitions belong to continuity-keeper. The manifest declares each accepted input and produced output independently.

Story prose and local facet templates remain with `story-architect`, `character-designer`, and the repository workflow. Workspace metadata remains with `narrative-session-recorder`. This command does not interpret their formats, assign their identities, or change their content. No external contracts are claimed as accepted inputs.

## Commands

Invoke the installed `scripts/router.ts` with `mise exec -- bun --install=fallback`.

```sh
mise exec -- bun --install=fallback scripts/router.ts read review.json
mise exec -- bun --install=fallback scripts/router.ts record draft-review.json new-review.json
mise exec -- bun --install=fallback scripts/router.ts record promise-draft.json new-promise.json
mise exec -- bun --install=fallback scripts/router.ts record-change change-draft.json new-change.json --authority 'Story owner' --decision 'fixture approval'
```

Run from the story workspace. Evidence paths resolve from the caller directory. Each evidence object has a `path` and the exact lowercase SHA-256 of that file. `record` verifies source bytes before exclusive creation. `read` validates the record without checking today's source against historical evidence. It returns the exact JSON bytes, including unknown authored metadata and unsafe numeric extensions.

The validated `schemaVersion` selects required evidence: reviews verify `sources`; promise records verify `evidence`. Unknown metadata, including fields from another family, remains opaque and cannot replace required evidence or approval authority.

## Review and promise fields

Follow the semantic review process in `SKILL.md` first. Use `examples/review.json` for the output shape. Record chronology in supplied order, including dates or explicit uncertainty. Keep every claim locator in finding evidence. Each finding requires all eight review fields. A critical or high unresolved finding requires `FAIL` or `BLOCKED`. `PASS` cannot retain open findings or decisions.

Use `examples/promise.json` for promise tracking. Keep reader knowledge separate from character knowledge. Preserve setup evidence and the choice or pressure changed by a reveal. Create a new record when the promise state changes. Retain the old record.

## Approval and source updates

A correction is a suggestion, not authority. Keep the original review and verdict unchanged. Ask the decision owner identified by the finding for approval. If approval changes plot, fate, or the ending, the user must provide it. Proposal metadata cannot provide this authority.

After approval, retain a pre-change snapshot. Update the source through its owner first. Preserve unrelated narrative and metadata. Then propagate the authorised fact to dependent records under the repository workflow.

Use `record-change` only when the caller has that authority. Pass `--authority` and `--decision` separately from the draft. The authority must match the unresolved finding's decision owner. This is a caller attestation, not authentication or an automatic grant of permission. The command checks the review checksum, finding, owner, and before/after evidence bytes. The snapshots must be distinct and different. Record the approval reference in `decision`, the chronology effect in `chronology`, and the actual correction in `correction`. Keep approval evidence under the repository's own workflow.

The command creates only the immutable continuity record. It never edits a story or changes an old verdict. Create a new semantic review to establish the post-change verdict.

## Compatibility and refusal

Only the three explicit v1 identities are supported. No historical structured contract was found in the cited owner evidence. Existing Markdown reviews and promise checklists remain ordinary prose, not auto-detected legacy inputs. Read them with the skill procedure. Do not rewrite or stamp them.

There is no declared conversion. Unknown or malformed identities, alternate reserved identity fields, duplicate JSON keys, missing evidence, incorrect checksums, missing approval attestation, and existing output paths stop before writing. Keep immutable records byte-identical. Use a separate new record instead of an upgrade. Ordinary prose and opaque assets are exempt.

