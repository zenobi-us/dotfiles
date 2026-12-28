# Publish a specification

Invoke `/to-spec` with the established conversation, an existing initiative reference, or a canonical idea reference.

For conversation or initiative input, the skill synthesizes known intent and uses normal tracker initiative publication. It does not require a source idea.

For an idea, complete its grilling and confirmed clarifications first. Invoke `/to-spec <canonical-idea-reference>`. The skill uses [Idea conversion](references/idea-conversion.md), publishes the initiative through the tracker, and asks you to confirm the exact persisted coverage. Your answer can confirm several concepts together.

Read the resulting canonical idea and initiative references in a later session through public tracker reads. The tracker's coverage status reports planned scope, not implementation progress.
