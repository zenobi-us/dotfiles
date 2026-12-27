---
schemaVersion: tracker-ticket/v2
blocked_by: 
  - idea-capture-and-conversion-01-capture
id: idea-capture-and-conversion-03-research
parent: idea-capture-and-conversion
sequence: 3
title: Research ideas and attach concept evidence
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Provide a research playbook for real ideas through the research skill. Accept a canonical idea reference and optional stable concept identifiers. Default to the whole idea. Research uses primary sources and leaves a separate, cited research record.

Add the shared, versioned exploration-record operations and typed storage resolution needed by research and later grilling. Keep exploration records idea-owned and separate from executable tickets. Link findings beneath relevant concepts without expanding the compact checklist with summaries.

## Acceptance criteria

- **Selectable scope:** Research can target the whole idea or selected concepts. The playbook uses stable concept identities, not only display text or row positions.
- **Current selection:** The playbook reloads the idea and selected concepts before research. Missing, changed, or cross-repository selections cannot silently redirect research.
- **Separate record:** Research persists its findings and primary-source citations in a separately resolved exploration record. It records the originating idea and relevant concepts.
- **Labeled links:** Attach CITATION links for supporting evidence and NEEDS CLARIFICATION links for unresolved questions beneath the appropriate concepts.
- **Compact checklist:** The idea receives labeled links only. Research summaries remain in the separate record.
- **Supporting approval:** The agent can attach supporting links without separate approval. It cannot change the user's concept text, required scope, checked state, or coverage.
- **No resolution:** Research alone cannot clear a clarification block, establish completed grilling, or finish conversion. Suggestions for scope changes remain proposals.
- **Storage consistency:** Resolve exploration targets through shared-context and use the tracker-owned contract for their links. Apply the resolved store's publication rules.
- **Failure integrity:** Do not attach a success link to a missing or failed research result. Report a persisted research record accurately if a later link or publication step fails.
- **Independent execution:** The real playbook works without Herdr, Tern, a graphical interface, or a multiplexer.
- **Existing behavior:** Standalone research remains usable. Idea-specific behavior does not turn ordinary research into executable tickets or alter unrelated records.

## Verification

Invoke the real research playbook with a canonical idea reference, first for a selected concept and then for the whole idea. Read the separate result and its primary-source citations. Reopen the idea through public record operations and confirm the relevant labeled links and unchanged scope.

Add deterministic behavior cases for concept targeting, record identity, attachment boundaries, invalid selections, and partial persistence failures. Use the public exploration interface and current-reference validation cases. Do not test mocked prompt echoes.

Run the playbook without an application shell or multiplexer. Read its persisted results in a later session. Remove temporary smoke records after verification. No mod checks, layout refresh, or screenshots are required.

## Scope boundaries

This ticket supplies real research and the reusable exploration record interface. It does not resolve decisions through grilling, accept scope changes, or perform conversion.

## Comments

The user approved this slice after Herdr idea integration. The grilling slice reuses its exploration storage and evidence links.

The user removed the Herdr-only prerequisite. Research now depends directly on capture and uses an interface-independent playbook.


- Review SUCCESS at 2026-12-27T22:15:11.921Z. Commit `604ace9f9b8d9ad4e75def16b69d6842a723dd2f`; tree `80b92a51192bec5bcca499208a2a89d818de2cd6`. [Review artifact](../../workflows/idea-capture-and-conversion-03-research/artifacts/reviews/review-review-result-ab755759-6402-4de7-b826-da8ebda8db37.md).