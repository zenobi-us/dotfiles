# Review storage boundaries

Code-review aggregates agent reports as prose. It owns no structured review-body record, receipt writer, or converter. Its manifest therefore declares production and acceptance independently as empty collections. Delegating persistence does not declare the delegate's contracts as code-review inputs or outputs.

Read this inventory before changing aggregation or persistence. Paths below are relative to the installed skill directory, not the caller's repository.

## Inventory and owners

| Boundary | Direction at code-review | Owner and authority | Validation and compatibility | Upgrade policy |
| --- | --- | --- | --- | --- |
| Standards and Spec reports; aggregate review | Input and output prose | Code-review: SKILL.md steps 4–6 | Agent review; retain both axes separately, without merging or reranking | No record identity or conversion |
| Review artifact body | Output prose handed to worktree | [Worktree review playbook](../../../../developer/skills/git/worktree/references/playbooks/review.md) | Worktree inspection.ts reads Markdown with mq, requires readable nonempty text and searches for the exact source commit; it does not parse headings or frontmatter | Preserve historical and current bytes; no body schema |
| Verdict, frozen commit/tree, findings and artifact pointer in phase result | Delegated structured output; not the aggregate body | [Worktree contracts](../../../../developer/skills/git/worktree/references/contracts.md) and [receipts](../../../../developer/skills/git/worktree/references/receipts.md) | Worktree receipt-validation.ts, receipt-contract.ts, receipt-size.ts and write-result.ts; new worktree-receipt/v4, retained v1–v3 readers | Immutable; no receipt upgrades |
| Phase context and result transport | Caller-owned authorization and delivery, not axis reports | Worktree worktree-phase-context/v2; [result-delivery contracts](../../../../agent-core/skills/result-delivery/references/contracts.md) | Worktree phase-context.ts; result-delivery validates its result-delivery/v2 envelope and assigned target; retained handoffs follow owner rules | Never replace the assigned handoff or stamp old envelopes |
| Ticket, initiative and review comment | Delegated reads and persistence | [Ticket review operation](../../reading-and-writing-tickets/references/tasks/review.md) | Ticket owner validates records and membership; native tracker formats remain external | Use ticket operations, not a code-review converter |
| Diff, standards, ADRs, prose specs, logs and screenshots | Context/evidence | Existing source/media owners | Read their existing formats; opaque assets are not review-body records | No added identity |

## Aggregate and persist

1. Keep Standards and Spec reports separate. Retain their meaning and wording. Report skipped Spec explicitly when no spec exists.
2. Include the exact reviewed commit as literal text. This is the worktree reader's source-binding requirement, not a reason to version the prose.
3. In a worktree workflow, return one complete body to the worktree review playbook. Keep full finding details in that immutable artifact. Let the owner write compact finding metadata, verdict, source identity and checksum-bound artifact references in its receipt.
4. Outside a worktree workflow, use the ticket owner to persist the body once as a native comment. Do not create a second file.
5. Keep historical review artifacts and receipt chains byte-for-byte. Different old headings or frontmatter do not imply a conversion. Unknown explicit receipt versions require owner rejection, not prose-based fallback.

A matching commit substring proves only the reader's source-binding check. It does not validate the review's claims. Human/agent review must still check scope, validation, both axes and findings.

## Verification

Resolve SKILL_CONTRACTS_ROOT to the installed skill-contracts directory. Run its absolute scripts/router.ts from any caller directory:


```sh
"$SKILL_CONTRACTS_ROOT/scripts/router.ts" validate --skill /absolute/installed/code-review
```

The empty manifest has no domain declarations to resolve. Do not advertise worktree-receipt or result-delivery as supported here merely because their owners store or deliver this prose. Validate and resolve those contracts at their owning skill roots when exercising delegated persistence.

Use the [aggregation and persistence example](../examples/aggregation.md) for current and retained prose. Exercise the installed worktree writer and inspector in an isolated repository. Check persisted artifact bytes and prior receipt bytes. Reject unknown receipt versions, altered artifact hashes and embedded full findings through the existing owner. Do not add a code-review runtime to test this guidance.

