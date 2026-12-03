# Continuity implementation evidence

## Source and scope

Source commit: `205345133135e22d99656306ef416e3e2a2aad94`.
Source tree: `b291e3dd10b062479ebabc9133097fd3cc86c391`.

The cited `owner-request-11` identifies review findings, approved-change recording, and promise/reveal fields. The source owner has no structured historical records or executable review command. The implementation adds immutable records for those three consumed boundaries. It does not version ordinary prose or claim support for external story/workspace formats.

## Fixture semantic review

Read `examples/story.md`, `review.json`, and `promise.json`. The fixture has one character, two dated scenes, and no alternate identity. The death occurs on 2040-01-01. Ava speaks on 2040-01-02 without a stated recording or flashback. The review therefore reports a critical chronology and character-state contradiction with `FAIL`.

Identity is consistent. No faction, technology, licensed canon, or wider-scope claims occur in this boundary. Causality requires an explanation for the later appearance. The promise concerns why Ava appears after death. Reader knowledge differs from the archivist's knowledge. The supplied evidence names both source headings. Other world material is excluded because the fixture makes no claims about it.

## Separate authority and update

The fixture story owner explicitly approves one correction: identify the later appearance as a recording. The smoke procedure retains `before.md`, then applies only that authorised prose correction from `examples/after.md`. Dates, chronology, other prose, and old evidence remain unchanged. The actual `record-change` command verifies the prior review, unresolved finding, decision owner, separate caller attestation, and before/after checksums before creating the approved-change record. It never edits external source records or grants authority.

The prior review remains byte-identical with verdict `FAIL`. No automatic command changes that verdict. A later semantic review can establish a new verdict.

## Observed checks

`smoke.py` ran 24 actual commands against the committed source. `checks.json` retains argv, cwd, exit codes, stdout, and stderr. Public `validate` and `resolve` succeeded for all three declarations. The owner command created and read review, promise, and approved-change records. Missing authority, a different owner, stale evidence, unsupported identities, malformed identities, reserved aliases, existing outputs, prose-as-JSON, and unsupported conversion were rejected.

Suggestion recording did not change story bytes. Refused operations preserved input bytes. The original review and verdict remained unchanged after the authorised update. The regression suite passed two tests with 34 assertions. No historical structured contract is supported; no historical conversion was attempted or declared. Ordinary Markdown remains readable through the skill procedure.

## Compatibility and limits

Approval flags are a trusted caller attestation, not authentication. Semantic review remains the skill process, not a fake automatic comparison. Immutable records have no upgrade path. Exact JSON output preserves unknown authored metadata, unsafe integer extensions, and negative zero. The command rejects conflicting reserved root identities before interpretation.

## Metadata hooks

The commit hook also changed `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json` and `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`.

## Remaining work

No implementation question remains. The parent owns independent review and all later phases. This child did not edit the tracker, merge, or push.

