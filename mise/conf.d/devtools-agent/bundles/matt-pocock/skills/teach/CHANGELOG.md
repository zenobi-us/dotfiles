# Changelog

## Review fixes

- **Historical titles:** Accept learning titles with Mission:, Resources, or Glossary words when no complete specialized structure matches. Keep structural ambiguity refusals and read-only byte preservation.

- **Workspace ownership:** Refuse nested mission, resource, glossary, and learning-record lookalikes before shared writes. Preserve unrelated records unchanged.

## Contract adoption

- **Record contracts:** Define mission, resources, glossary, and learning-record boundaries. Accept documented unversioned templates without read-time conversion. Produce explicit v2 records only.
- **Workspace operations:** Add create, resume, append, targeted revision, and explicitly selected bulk conversion. Use shared safe upgrades before authorized mutation.
- **Content preservation:** Retain learner choices, learning history, unknown fields, explanations, prose, and opaque assets. Refuse unsupported identities, unsafe conversion, unconfirmed mission changes, and learning-history revision without changing source bytes.


- **Ambiguous history:** Evaluate all legacy detectors. Refuse overlapping mission, resource, or glossary shapes without changing bytes. Keep an owning-command regression for this boundary.


## Caller lock isolation

- Disable caller-directory mq lockfiles for owning reads and hooks. Preserve caller files on resume and refused conversion.


## Direct-child discovery

- Ignore nested learning-record lookalikes during resume and sequence allocation. Keep malformed direct records and nested writes refused.


## Physical parent ownership

- **Aliased directories:** Refuse learning-record parent aliases before mutation and bulk conversion. Preserve nested and outside target bytes. Keep workspace-root normalization and direct record operations supported.
