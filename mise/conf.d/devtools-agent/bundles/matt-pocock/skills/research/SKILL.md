---
name: research
description: Investigates questions against primary sources and saves cited findings. Use for standalone research or a canonical idea reference with optional stable concept IDs. Idea research creates a separate exploration record and supporting concept links.
user-invocable: true
---

# Research

Use primary sources. Follow each claim to its official documentation, specification, source code, or first-party API. State uncertainty and keep proposals separate from confirmed intent.

Use short, complete sentences and active voice. Follow `iso-24495-1`. Preserve code, identifiers, commands, product names, and quoted source text.

## Select the workflow

- **Idea research:** If the request names a canonical idea reference, read [Idea research](references/idea-research.md). Accept optional stable concept IDs. Default to the whole idea. This workflow needs no application shell, graphical interface, or multiplexer.
- **Standalone research:** For an ordinary question, use the procedure below. An idea is not required. Do not create an idea or executable ticket implicitly.

## Standalone research

Resolve context with `shared-context` from the repository. Use its alignment root for domain context and the repository root for ordinary project files. Resolve shared artifact targets and follow their publication rules.

Use a background research agent while other work can proceed. Follow `muxer-subagents` for a delegated session. If delegation is unavailable, investigate directly and report that choice.

1. Investigate the question against primary sources.
2. Write findings to one Markdown file. Cite each factual claim and identify open questions.
3. Use the repository's existing notes convention. If no convention exists, select a suitable location and report it.
4. Read the saved findings. Report the canonical reference and any publication failure.

For an idea invocation example, read [Research an idea](how-to-research-ideas.md).
