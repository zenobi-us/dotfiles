---
conclusions:
  - concept_id: retention
    text: Retain the temporary interview notes indefinitely; do not delete them.
    resolves:
      - ref: tracker/explorations/manual-notes/retention-research.md
        exploration_id: retention-research
id: retention-proposed-3
kind: grilling
meanings:
  retention: 8d1d380e63c92009f5de8f2c8c68a826796ec3316908003f2ed5e4b797f9d6a8
previous:
  id: retention-answer-2
  sha256: d8536035eee0c8049665eabd0752c0efd97ca87279c9200a462e8121448e59e8
schemaVersion: tracker-exploration/v2
selection:
  concepts:
    - id: retention
      text: Keep temporary interview notes
  idea_id: manual-notes
  idea_ref: tracker/ideas/manual-notes.md
  idea_sha256: 4d95aab379e9fd7a7aee23e62e6de3420eb245d7ea3a71fefeb67e0985da5924
  repository: github.com/grilling-smoke/notes
  schemaVersion: tracker-exploration-selection/v1
  scope: selected
status: proposed
suggestions: []
title: Temporary note retention
turns:
  - answer:
      source: operator-answer:functions.ask:retention_answer:2ecd2d9c-922a-4bda-8c6a-00ce2d9370ef
      text: never delete notes.
    concept_id: retention
    question: When should these temporary interview notes be deleted?
---
