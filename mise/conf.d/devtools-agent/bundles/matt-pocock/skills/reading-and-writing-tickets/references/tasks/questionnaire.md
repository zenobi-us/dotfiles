# Questionnaires

Use this playbook for `questionnaire publish`, `questionnaire sync`, and `questionnaire check`. A questionnaire is a Markdown file under the alignment root, such as one that `to-questionnaire` writes. These operations publish it to a Confluence page and read the answers back. They do not read or change tickets, so they need no ticket store playbook.

## Prerequisites

- **Configuration:** a `questionnaires` block in the frontmatter of `docs/agents/issue-tracker.md` under the alignment root. The block works with every `backend`.
- **Tools:** `twg`, logged in to the Confluence site.
- **Script:** `scripts/questionnaire.ts`, relative to `TICKET_SKILL_ROOT`. Invoke it by absolute path.

```yaml
questionnaires:
  channel: confluence
  confluence:
    site: https://example.atlassian.net   # optional; defaults to the top-level site
    space: "~123456"                      # space key or ID
    parent: "1234567890"                  # page or folder ID to publish under
  link-base: https://example.github.io/ctx/  # URL where the alignment root is served
```

`link-base` is the URL of the alignment root. Relative links in the questionnaire resolve against it, so they work on the Confluence page.

## Questionnaire format

- The first `# ` line is the page title.
- Every line that holds only `>` is an answer stub. It belongs to the nearest `##` or `###` heading above it. Each heading has at most one stub.
- A heading that starts with a short ID, such as `G1.` or `Q2:`, gives that question ID. Other headings give a slug, such as `anything-else`.

## Check

1. Run `questionnaire.ts check --repository <absolute-repository-path>`.
2. If it fails, report the missing or invalid field. For a `local-markdown`, `github` or `gitlab` backend, offer the [Setup](setup.md) subcommand with a `questionnaires` answer. For a backend with no setup template, such as `jira`, offer to add the block by hand. Do not invent `site`, `space`, `parent` or `link-base`: ask the user.

## Publish

1. Run `questionnaire.ts publish --repository <absolute-repository-path> --questionnaire <absolute-path> --dry-run`. Show the user the question IDs and the target space and parent.
2. You MUST get the user's approval before the next step, because the page is visible to other people.
3. Run the same command without `--dry-run`.
4. Publishing creates the page and writes `questionnaire.json` beside the Markdown file. Publish the change with the `shared-context` publishing procedure.
5. Return the page URL.

Publish runs once. It refuses when `questionnaire.json` exists, because a second publish would overwrite answers typed into the page. To change questions after publishing, edit the Confluence page by hand.

## Sync

1. Run `questionnaire.ts sync --questionnaire <absolute-path>`.
2. Sync rebuilds `responses.md` beside the Markdown file. The result's `changed` field is `false` when nothing new arrived.
3. If `changed` is `true`, publish the change with the `shared-context` publishing procedure.
4. Report the answered panel count, the comment count, and every entry under "Unmatched comments".

Sync places answers as follows:

| Way to answer | How sync finds the question |
|---|---|
| Type in the "Your answer to" panel | The heading above the panel |
| Highlight text and comment | The heading above the highlighted text; if the text was deleted, the section that holds the original selection |
| Comment at the bottom of the page | A question ID at the start, such as `G3:` |

- A comment with no question ID goes under "Unmatched comments".
- Text added outside a panel goes under "Other text added to this section". Sync compares each section with the text recorded on publish.
- A page edit records only its last editor, so panel answers carry no author.

## Result

Return [Result contract](../result-contract.md) with `operation` set to `questionnaire-publish`, `questionnaire-sync` or `questionnaire-check`, and `backend` set to `null`. Set `initiatives` and `tickets` to empty arrays. Set `changes` to `{ "written": [<absolute paths of questionnaire.json or responses.md written>] }`, and `rendered` to the script's JSON output as a string.
