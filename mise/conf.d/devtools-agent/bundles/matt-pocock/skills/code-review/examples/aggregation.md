# Aggregate one review body

This is prose, not a wire-format template. Replace example identities with the actual frozen review target. Keep both axis reports separate.

## Current worktree example

Ticket: tracker/tickets/EXAMPLE-1.md. Tracker: local-markdown.
Source branch: feature/EXAMPLE-1. Base branch: main.
Reviewed commit: 0123456789abcdef0123456789abcdef01234567.
Reviewed tree: 89abcdef0123456789abcdef0123456789abcdef01.
Scope: src/parser.ts. Timestamp: 2026-11-30T00:00:00Z.

### Standards

No findings.

### Spec

F-1 (high): src/parser.ts:12. NO ADR: preserve empty input.
The parser discards an explicitly empty value. This blocks the ticket's empty-input requirement.
Required change: retain the empty value instead of replacing it with a default.
Validation command: bun test src/parser.test.ts.

Standards: 0 findings. Spec: 1 finding; worst severity high.
Verdict: FAILURE. Validation: the empty-input check failed.

The worktree playbook stores this body once at artifacts/reviews/review-<receipt-id>.md. Its v4 result stores F-1's compact ID/severity/file/line/ref, the verdict and frozen source fields separately. The artifact pointer carries SHA-256, bytes and media_type. Do not put this body or full finding text in the receipt or delivery envelope. The ticket gets only the verdict, reviewed identity, timestamp and link.

## Retained prose example

An older artifact can use different headings, such as “Standards pass; Spec fail”, and still remain readable. Preserve its original text and exact reviewed commit. Do not add schemaVersion, normalize frontmatter, rename headings, or regenerate its receipt.

Worktree's retained v1, v2 and v3 receipts select their existing readers. Current v4 receipts do not convert their parents. Both SUCCESS and FAILURE become stale after the frozen source changes. An unknown explicit receipt version is not a legacy input.

## Without a worktree workflow

Return the same complete body to the ticket review operation. Store it once as a native tracker comment (under Comments for local Markdown). There is no extra review artifact or internal body identifier.

