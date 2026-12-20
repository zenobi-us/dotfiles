# Review an initiative's historical non-blocking findings

Run:

```text
/skill:worktree retro <initiative-id> [extra instructions]
```

You can run a retrospective before, during, or after initiative completion.
Extra instructions can focus the analysis, such as "prioritise public API risks".
They do not authorize code changes or ticket changes.

The retrospective includes all completed child tickets and all their historical review attempts.
It includes non-blocking findings from SUCCESS and FAILURE reviews, including findings that later fix receipts claim to resolve.
It excludes unfinished tickets and reports their count.
Missing evidence, unsupported adapters, corrupt records, and uncertain historical prose appear as coverage gaps.

The agent compares each issue with actual current definitions, callers, contracts, and tests.
It reports current validity as valid, resolved, superseded, or unverifiable.
It preserves original severity and assesses current severity separately.
Every valid issue has actionable fix options and tradeoffs.
Rows retain their source tickets, reviews, finding IDs, artifact references, and checksums.
Identical IDs from different tickets or reviews remain distinct unless code evidence proves they describe one issue.

The output is a Markdown report with unresolved and resolved/unknown groups.
The operation creates no tickets, applies no fixes, changes no claims, and writes no phase receipts.

For the full read-only procedure, use [the retrospective playbook](references/playbooks/retro.md).

## Inspect the collector inventory

Resolve the absolute installed `WORKTREE_SKILL_ROOT`, the directory containing this skill's `SKILL.md`.
Run this script from the selected repository or supply its path:

```sh
"$WORKTREE_SKILL_ROOT/scripts/retro.ts" <initiative-id> \
  "<extra instructions>" --json --repository <absolute-repository>
```

The script produces `worktree-retro/v1`, defined in [the inventory contract](references/contracts/retro-v1.json).
Its output is an inventory for analysis, not a completed current-code assessment.
The script preserves instructions as data and never executes them.
A partial inventory exits nonzero and includes explicit gaps.
No completed tickets produces an explicit empty inventory, not evidence that the initiative has no issues.
