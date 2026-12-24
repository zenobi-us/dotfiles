---
schemaVersion: tracker-initiative/v2
id: tern-markdown-selection-actions
title: "Plugin-defined Markdown selection and block actions"
upstream_repository: https://github.com/stencil-hq/tern
---

# Plugin-defined Markdown selection and block actions

## Problem

Plugins should be able to offer contextual actions on selected Markdown content without requiring users to copy it into another tool.

This should work independently of custom code-block renderers.

## Proposed behaviour

Allow plugins to contribute context-menu actions for selected text, whole blocks and multiple blocks.

Examples:

- Content conversion: “Convert selection to custom block.”
- Data validation: “Validate this block’s data.”
- External tools: “Send selected blocks to…”
- Document editing: “Format block” or “Replace with generated result.”

Plugins receive structured selection context, including selected source, block types, fence languages, document identity and source ranges.

## Acceptance criteria

- [ ] Conditional actions: show actions only when their selection and document-mode requirements match.
- [ ] Selection coverage: support text selections, single blocks and multiple blocks.
- [ ] Viewer support: allow read-only actions, such as copying, validation and export.
- [ ] Editor support: allow explicit document changes as undoable transactions.
- [ ] Stale-selection protection: reject edits when the captured selection no longer matches the document.
- [ ] Accessible invocation: expose actions through keyboard-accessible context menus.
- [ ] Lifecycle handling: remove actions when their plugin is disabled or unloaded.
- [ ] Failure isolation: report action failures without changing or losing document content.

## Scope

This request covers contextual actions on Markdown selections and blocks. Custom fenced-code-block rendering is a separate extension point and is not a prerequisite.

## Submission

Submitted on 2026-12-24: https://github.com/stencil-hq/tern/issues/714

## Tickets

## Comments
