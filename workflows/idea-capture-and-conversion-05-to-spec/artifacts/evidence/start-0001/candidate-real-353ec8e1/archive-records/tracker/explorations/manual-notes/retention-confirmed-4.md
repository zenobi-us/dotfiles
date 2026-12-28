---
conclusions:
  - concept_id: retention
    resolves:
      - exploration_id: retention-research
        ref: tracker/explorations/manual-notes/retention-research.md
    text: Retain the temporary interview notes indefinitely; do not delete them.
    confirmation:
      approved: true
      question: Do you confirm this exact conclusion and clarification resolution?
      answer:
        text: yes
        source: operator-answer:functions.ask:retention_confirmation:2ecd2d9c-922a-4bda-8c6a-00ce2d9370ef
id: retention-confirmed-4
kind: grilling
meanings:
  retention: 8d1d380e63c92009f5de8f2c8c68a826796ec3316908003f2ed5e4b797f9d6a8
previous:
  id: retention-proposed-3
  sha256: e968eca9f02188cf5e793d8e7273ace3892e6fc65457782c3c9c2bb8bdbe34fe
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
status: confirmed
suggestions: []
title: Temporary note retention
turns:
  - answer:
      source: operator-answer:functions.ask:retention_answer:2ecd2d9c-922a-4bda-8c6a-00ce2d9370ef
      text: never delete notes.
    concept_id: retention
    question: When should these temporary interview notes be deleted?
---
