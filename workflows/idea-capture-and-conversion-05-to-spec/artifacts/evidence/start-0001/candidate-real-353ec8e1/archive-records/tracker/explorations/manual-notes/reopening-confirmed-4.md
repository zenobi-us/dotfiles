---
conclusions:
  - concept_id: reopening
    resolves: []
    text: Reopen notes by using the saved canonical idea reference to find its
      linked interview records.
    confirmation:
      approved: true
      question: Do you confirm this exact reopening conclusion?
      answer:
        text: yes
        source: operator-answer:functions.ask:reopening_confirmation:2ecd2d9c-922a-4bda-8c6a-00ce2d9370ef
id: reopening-confirmed-4
kind: grilling
meanings:
  reopening: fe22217cc8372cd421628fc29f7c79a668e2e358304a7eef21ecedbc8086ba5d
previous:
  id: reopening-proposed-3
  sha256: 4d79486ba33309bb87c550fb65b9674e44e2e571927045e979fa1d2053ebef2e
schemaVersion: tracker-exploration/v2
selection:
  concepts:
    - id: reopening
      text: Reopen notes in a later session
  idea_id: manual-notes
  idea_ref: tracker/ideas/manual-notes.md
  idea_sha256: 829c7caaaee074dcc2333bf070703e411332eedc4dc7f38ad6ddc5ce163abdfb
  repository: github.com/grilling-smoke/notes
  schemaVersion: tracker-exploration-selection/v1
  scope: selected
status: confirmed
suggestions: []
title: Later reopening interview
turns:
  - answer:
      source: operator-answer:functions.ask:reopening_answer:2ecd2d9c-922a-4bda-8c6a-00ce2d9370ef
      text: agree
    concept_id: reopening
    question: How should you reopen these notes in a later session?
---
