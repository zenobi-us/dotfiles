---
schemaVersion: tracker-initiative/v2
id: tern-markdown-codeblock-renderers
title: "Plugin-defined Markdown code-block renderers"
upstream_repository: https://github.com/stencil-hq/tern
---

# Plugin-defined Markdown code-block renderers

## Problem

Plugins should be able to render structured content inside Markdown documents without adding each format to Tern itself.

Inspired by Obsidian’s custom code-block processors, this would support maps, charts and other plugin-defined visualisations.

## Proposed behaviour

Allow plugins to register renderers for fence language identifiers, including namespaced and versioned identifiers:

````markdown
```my-plugin-identifier/v2
center:
  lat: -37.8136
  long: 144.9631
points: []
routes: []
```
````

An installed plugin would render this block as a map. The Markdown source remains authoritative.

## Acceptance criteria

- [ ] Plugin registration: plugins associate a renderer with an explicit fence language.
- [ ] Viewer support: render matching blocks inline, with access to their source.
- [ ] Editor support: switch between rendered content and editable source without losing content.
- [ ] Source preservation: copying and saving preserve the fence identifier and payload.
- [ ] Safe fallback: display source when a renderer is unavailable, disabled or fails.
- [ ] Lifecycle handling: refresh after edits and release resources when blocks disappear or plugins reload.
- [ ] Execution boundaries: document platform support and resource limits; never execute document-supplied code or automatically install plugins.

## Implementation context

Tern already has a [Rust fence-embed registry](https://github.com/stencil-hq/tern/blob/8055aad39be577abc82a0d5f1499d32e30988629/lib/markdown-view/src/embed.rs), used for [3D model fences](https://github.com/stencil-hq/tern/blob/8055aad39be577abc82a0d5f1499d32e30988629/lib/model/src/markdown.rs). Mapped editor renders currently fall back to code blocks.

This request extends that infrastructure through a supported plugin API and adds editor integration. The request is for a general extension point, not a built-in map renderer.

## Submission

Submitted on 2026-12-24: https://github.com/stencil-hq/tern/issues/715

## Tickets

## Comments
