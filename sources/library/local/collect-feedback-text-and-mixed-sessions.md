---
date: 2026-11-30
description: Expand collect-feedback with routed screenshot and rich-text playbooks, mixed sessions, element notes, and cross-element character selections.
id: collect-feedback-text-and-mixed-sessions
source: local
status: open
title: Text and mixed-media feedback sessions
type: Idea
---

# Text and mixed-media feedback sessions

Expand collect-feedback so users can review text directly, alongside screenshot feedback when needed.

## Original wording

> the idea is that we'd expand the skill with reference router pattern so we have a playbook for screenshot based things and / or text based things.

> I'm imagining that we support feedback sessions that have a mixture if required.

> We'd also support highlighting specific sequences of characters, which can span, start, stop across different elements. (so perhaps a diff type is more useful? )

## Context

The user experiences collect-feedback as screenshot-oriented and wants to review files, text blocks, and rich text without reducing text to images.

The installed skill already supports evidence from web, TUI, and GUI workflows, including images and registered WebM recordings. Its documented annotation types are Point and Box. The gap is direct text review, not simply support for non-browser captures.

## Concepts

These concepts capture user intent. Unchecked items mean no confirmed conversion coverage, not incomplete implementation tasks.

- [ ] **C1 — Reference router:** Give the skill a reference router with separate screenshot and text playbooks. Select either playbook or both according to the requested review material.
- [ ] **C2 — Text inputs:** Accept files and supplied text blocks as review material, rather than requiring screenshots of that text.
- [ ] **C3 — Rich-text presentation:** Render Markdown as rich text before presenting it for feedback. Preserve the document structure users need to review.
- [ ] **C4 — Mixed sessions:** Support screenshot-only, text-only, and mixed screenshot/text feedback within one session.
- [ ] **C5 — Element feedback:** Hovering over a paragraph, heading, or row reveals a margin button and borders or highlights the target element. Clicking the button opens feedback entry attached to that element.
- [ ] **C6 — Line and row targets:** Extend the annotation model beyond dot/point and box notes to support lines or rows and the text elements described above. Final type names remain undecided.
- [ ] **C7 — Character-range feedback:** Let users highlight exact character sequences and attach feedback. A selection can begin inside one element, cross intervening elements, and end inside another.

## Clarifications before conversion

- **Range versus diff:** Is a text range with a comment sufficient, or should users propose replacement text as a diff? The user raised diff as a possibility, not a confirmed requirement.
- **Target terminology:** Decide whether block, line, row, and character-range targets need separate note types. A visual wrapped line and a source-file line are different targets.

## Exploration suggestions

These are agent suggestions, not approved concepts or added scope.

- **Stable text anchors:** Explore source snapshots, exact selected text, and start/end anchors so notes retain their meaning after rendering or reload.
- **Source/render mapping:** Explore how a selection across formatted text maps back to Markdown source, including inline formatting and table rows.
- **Accessible interaction:** Explore keyboard and touch equivalents for the hover margin button and text-range feedback.
- **Unified records:** Explore how mixed-media notes retain their source identity and target type in one session export without treating text coordinates as image coordinates.

## Planning status

Open idea only. No implementation, initiative, executable tickets, or conversion coverage is approved by this capture. Research and grilling remain separate activities.

This is a plain Markdown idea in the existing library source store, not a registered tracker-idea/v1 record.

