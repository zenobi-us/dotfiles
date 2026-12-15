# Playbook: submit

Submit the reviewed work for the resolved ticket as a pull request.

Submit publishes reviewed source and opens or reconciles its pull request through a fresh authorized worker. Read [Phase dispatch](../dispatch.md) first. The dispatcher inspects recovery, freezes reviewed source, prepares the start and standard handoff, and calls `dispatch.ts launch`. The worker executes only submission and its single typed result. The dispatcher validates, closes owned resources, publishes completion, and acknowledges through the shared boundary.

## Ticket resolution

Load `references/issue-tracker.md` and the ticket skill before resolving the ticket. Use the ticket skill to return the canonical ticket `ref` and backend. If no identifier is present, use the most recent unambiguous ticket mention in the conversation. Cross-check it against workflow records. Ask when it is missing or ambiguous. Do not guess.

## Inspect and recover first

Resolve the canonical ticket and absolute installed `WORKTREE_SKILL_ROOT`. From the repository or surviving base worktree run:

```sh
"$WORKTREE_SKILL_ROOT/scripts/inspect.ts" <canonical-ticket-ref> --json
```

Follow the shared decision and execution gates in `references/receipts.md` before the normal process below. This command recovers its own interrupted attempt. Inspection is read-only; the playbook performs any authorized reconciliation or retry. If a different action is recommended, dispatch that playbook rather than bypassing its gates. Observe active owners, check reservations and ownership, obtain required scoped takeover approval, and never auto-kill a session. Append recovery provenance; preserve prior receipts and partial source.

# Preconditions

- Use the `worktrunk` skill. Worktrunk is required for worktree and branch operations.
- Use the applicable Matt Pocock engineering skills, especially `code-review` and `implement`.
- Treat shared agent context as durable project memory. Run `shared-context`
  from the source repository and record its route table and alignment root.
- Follow `ALIGNMENT-ROOT.md` from the reported alignment root. Keep source code,
  commits, and pull requests in the worktree repository. Resolve every
  file-backed record to its configured store.
- Resolve the workflow root with
  `shared-context resolve workflow --id <ticket-id>`.
- Follow the `Shared-context writes and links` section of the
  `agent-core:shared-context` skill for each shared-store record.
- Follow `references/issue-tracker.md` and the ticket skill for tracker
  operations and the ticket `ref`.
- Read `references/receipts.md`.
- Require an immutable `SUCCESS` review receipt from the `review` playbook that
  covers the current source commit and tree. Read its artifact under
  `artifacts/reviews/`. See
  `references/troubleshooting/missing-review-verdict.md` if this gate blocks you.
- A manual test report is optional. A missing report does not block the pull request.
- Do not push directly to the base branch.

Ask the user for the missing ticket before continuing. Exit if the review artifact scope does not match the resolved ticket or if you cannot identify:

1. The source worktree.
2. The source branch.
3. The base branch.
4. The issue or ticket.

# Process

1. Run the shared-context CLI from the source repository. Record its route table
   and resolve the workflow root with `shared-context resolve workflow --id <ticket-id>`.
2. Resolve the source worktree from recorded Git and Worktrunk state. The dispatcher launches a fresh submit worker there. Keep publication in the designated surviving context checkout; execution cwd does not select workflow authority.
3. Use Worktrunk to verify the source branch and worktree state.
4. Require the source worktree to be clean and still match the reviewed commit and tree. Do not commit unreviewed source during submit. If intended source changes remain, preserve them and return to implementation/fix and fresh review; never push them under a stale verdict.
5. Run the smallest validation command recorded by the successful review.
6. Look for a manual test report for the resolved ticket. See "Manual test reports" below.
7. The dispatcher prepares the `submit` phase-start and calls `dispatch.ts launch` before publication. The authorized worker verifies that assigned start through `dispatch.ts worker`; it does not create another start or launch.
8. Observe the named remote branch before retrying a push. If the exact reviewed commit is already published, record the observation and skip push; otherwise use a safe non-force source-branch push and verify its outcome. Stop on uncertain identity or divergence.
9. Query existing pull requests for the exact repository, source branch and base before creation, including after an interrupted attempt. Reuse the matching PR and reconcile its URL/head; ambiguous matches require human input. Create only when observed absence is established, using the pull request creation skill if available, otherwise `gh pr create`. A prior failed/missing receipt does not prove that push or PR creation failed.
10. Add these items to the pull request body:
   - the ticket `ref` returned by the ticket skill;
   - a link, per the `agent-core:shared-context` skill's reference rule, to the successful review artifact,
   - a link, per the `agent-core:shared-context` skill's reference rule, to every ADR the review verdict relied on,
   - a link to every manual test report found in step 6, per "Manual test reports" below,
   - validation output,
   - a concise summary of changes.
11. The worker publishes one typed `submit` phase-result through `write-result.ts`, with the PR URL, pushed commit, checks, and retained launch/model metadata. The dispatcher independently validates remote and PR identity, closes the worker, confirms resource shutdown, and uses `dispatch.ts accept` for completion and acknowledgement. Leave the source worktree open.

# Manual test reports

Manual test evidence belongs under `artifacts/evidence/manual-test-<run-id>/` in
the resolved evidence store. One run contains its test plan, results,
diagnostics, screenshots, scripts, fixtures, and report. The report MUST link
to these inputs. It MUST NOT copy them into a generated `report/files/`
directory.

## Find the report

Resolve the absolute installed shared-context skill directory as `SHARED_CONTEXT_SKILL_ROOT` before these commands. Run from the source repository.

1. Read workflow receipts and list the evidence run references they created.
2. Resolve each run's evidence root:

   ```bash
   "$SHARED_CONTEXT_SKILL_ROOT/scripts/shared-context/cli.ts" resolve evidence --workflow "<ticket-id>" --run "manual-test-<run-id>"
   ```

3. Inspect each resolved evidence root with the available filesystem tool. List
   every `index.html` under a `manual-test-<run-id>/` directory. Do not derive
   a root.
4. Treat zero results as "no manual test report". Say so in the output. Do not
   create one and do not block the pull request.

## Link the public view

A report is HTML. A raw git forge blob link renders source, not the page.

1. Commit and push the report before you build a link. An unpushed report is a
   dead link.
2. Use a public view URL only when the resolved evidence store is a public git
   store with a usable remote and the destination has the same access boundary.
   Read `PUBLIC-VIEW.md` from the resolved evidence store for the base URL and
   path rule. The URL MUST end in a trailing slash on the directory that holds
   `index.html`.
3. If the store is local-only, private, has no usable remote, or has a different
   access boundary, do not make a public URL. Use
   `SharedContext/<path relative to the resolved store root>` and say that the
   link is local/source-only, not a rendered public report.
4. Do not link a `file://` path, a path inside the worktree, or a public URL
   that crosses an access boundary.

# Safety rules

- Do not create a pull request without the matching immutable `SUCCESS` review receipt and review artifact for the current source commit.
- Do not include unrelated changes in the commit.
- Do not push directly to the base branch.
- Do not link a manual test report that is not pushed.

# Output

```md
## Submitted
- Pull request: {url}
- Ticket: {ticket}
- Source branch: {branch}
- Base branch: {base}

## Validation
- {command}: {result}

## Review gate
- Verdict: SUCCESS
- Scope: {reviewed scope}

## Manual test reports
- {url, or "none found"}
```

## Generated receipt identity

Use `references/receipts.md` to prepare `worktree-phase-context/v2` before each parent or child write. Pass `--phase-context <phase-context.json>` to `scripts/write-result.ts`. Supply only outcomes and evidence through `--input`; do not copy the receipt envelope.

Bind the context to the canonical ticket, resolved workflow ID, existing parent receipt, verified source worktree and current session. For child results, include the assigned run ID and operation ID in the session. Keep the source path separate from execution cwd and the publication checkout. Parent completion preserves the child result identity. Review, submit and finish preserve the frozen reviewed commit and tree; implementation and fix observe the new committed source. Retain the source identity after finish removes the worktree. Reject changed identity before publication or delivery.
