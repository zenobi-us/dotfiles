---
schemaVersion: tracker-initiative/v2
id: retained-interview-notes
title: Retain and reopen interview notes
fixture_marker: candidate-real-353ec8e1
---

## Problem Statement
Interview notes must remain available when the operator returns in a later session.

## Solution
Retain the temporary interview notes indefinitely. Never delete the notes. Reopen them through the saved canonical idea reference and its linked interview records.

## User Stories
1. As the operator, I want to keep interview notes indefinitely so that the original answers remain available.
2. As the operator, I want no automatic deletion after verification so that verification does not remove notes.
3. As the operator, I want to reopen the saved canonical idea reference in a later session so that I can find its linked interview records.
4. As the operator, I want the linked interview records to preserve questions, answers, conclusions, and provenance so that I can recover the decision.

## Implementation Decisions
Use persisted idea and exploration records. Preserve the original sentence, current concept meanings, research evidence, and explicit confirmations. Retain the notes indefinitely; do not implement note deletion. Use the canonical idea reference as the reopening entry point.

## Testing Decisions
Use the current public tracker operations to read the saved idea and its linked interview records in a fresh process. Check indefinite retention and canonical-reference reopening against the preserved operator conclusions. This conversion exercise does not implement an application or run a new interview.

## Out of Scope
Application implementation, new interviews, note deletion, external publication, and work dispatch are outside this isolated conversion exercise.

## Further Notes

Reuse the genuine retention and reopening interviews from run 2ecd2d9c-922a-4bda-8c6a-00ce2d9370ef. They are grilling evidence, not conversion coverage approval.

This named-section update preserves the original specification, the existing fixture discussion, and the discovered child membership. Notes remain retained indefinitely and reopen through the canonical idea reference.

## Tickets
- [Existing fixture child](../../tickets/existing-note-fixture.md)

## Comments
Fixture setup discussion: retain this note and the existing child during specification updates. The child is deterministic setup, not generated implementation work.
