# PR result contracts

The PR skill owns seven derived JSON results. It does not own GitHub API responses.
The authoritative structural definitions are in [results.schema.json](contracts/results.schema.json).
The manifest declares output production separately from executable input readers.

| Contract | Producer | Reader |
| --- | --- | --- |
| `pr-metadata/v1` | `meta --json`, `collectMeta` | `formatHuman`; create and resolve playbooks |
| `branch-verdict/v1` | `branch validate --json`, `branch build --json`, `validate` | Router validity and error selection; branch playbook |
| `pr-review-state/v1` | `threads list --json`, `fetchReviewState` | `formatHuman`, watch `assess`; resolve playbook |
| `pr-watch-event/v1` | `watch` | Router exit selection; watch playbook |
| `pr-thread-reply/v1` | `threads reply` | Output only; caller uses thread ID, comment ID and URL |
| `pr-thread-resolution/v1` | `threads resolve` | Output only; caller uses thread ID and resolved state |
| `pr-line-comment/v1` | `threads comment` | Output only; caller uses PR number, numeric REST comment ID, URL and location |

The four executable readers account for `accepts`. Output validation does not add a result import operation.
No command imports saved results. No historical result reader, legacy detector or upgrade is supported.
Earlier unversioned stdout is not accepted by the current owned readers. Keep stored historical bytes unchanged.
Nested thread, comment, check and summary objects are parts of their enclosing result, not independent contracts.
Watch snapshots and assessment keys are private in-process values, not separate result families.

## Interpretation

Check `schemaVersion` before interpreting an owned result. The exact identifiers above are supported.
Missing, null, unknown or conflicting identities fail. Other reserved top-level fields are forbidden:
`schema`, `version`, `schema_version`, `contract`, `contractVersion` and `$schema`.
The owner validates required fields, types and counts. Readers retain unknown extension fields and never change input.
Nested authored content and opaque metadata can contain these words without becoming result identities.

Metadata retains the fields documented in the create playbook. Its file count equals `changedFiles.length`.
PR number, title and URL are null exactly when no open PR exists.
`meta` still fetches origin refs as documented. It does not change authored files, PRs or reviews.

Review state retains the requested PR number and every thread, including resolved and outdated threads.
It walks thread, nested thread-comment, top-level comment and review pages. Invalid or repeated cursors fail.
`total` counts threads. `unresolved` counts threads whose `isResolved` is false.
Thread comments retain exact bodies, null authors and source locations.
Top-level comments exclude the PR author, bots, minimized comments, empty bodies, Copilot and ignored logins.
Review bodies use the same author filters and omit empty bodies. Their query selects COMMENTED and CHANGES_REQUESTED reviews.
Results sort by source creation/submission time. A review uses `submittedAt` when available.
Source author and body fields take precedence over unrelated extension metadata.
Watch rejects review state for a different PR before assessment.

Watch events keep their existing meanings and exit codes: done 0, action-needed 10, timeout 11, closed 12.
Two matching settled polls are required except for closed PRs. Timeout retains the last observed summary.
Watch comment items contain identifiers and timestamps, not copied review bodies.
Mutation result records are observations after an independently authorised operation. They grant no authority to reply, resolve or comment.

## External formats

Native GraphQL data and errors, REST responses, `gh --json` fields, Git refs and Git status text retain their external formats.
Do not add internal identities to them or reject legitimate external fields named `schemaVersion`.
GitHub defines [GraphQL objects](https://docs.github.com/en/graphql/reference/objects),
[GraphQL connections](https://docs.github.com/en/graphql/guides/using-pagination-in-the-graphql-api),
and [REST review comments](https://docs.github.com/en/rest/pulls/comments).
The [GitHub CLI manual](https://cli.github.com/manual/gh) defines its JSON selections.
`ghJson` decodes native JSON. It does not validate it as an owned result.
The owner selects source fields explicitly and adds its identity only to the derived output.
Ordinary human CLI text, review bodies, PR bodies and other opaque assets have no internal version.

## Verification

Run the configured `scripts/pr.ts` executable. Its mise/Bun shebang retains dependency-install flags.
Use `scripts/results.test.ts` for isolated consumer regressions. Its GitHub fixture refuses unknown commands and all mutations.
Use the public skill-contracts `validate --skill <pr-skill>` and `resolve --skill <pr-skill> --contract <identifier>` commands for declarations.
Fixture observations prove owner behavior, not live GitHub behavior. Contract verification never authorises a GitHub write.
