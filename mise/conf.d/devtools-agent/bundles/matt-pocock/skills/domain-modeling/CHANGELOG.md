# Changelog

## Unreleased

- Validate explicitly identified records against their declared family. Keep ADR Language sections and navigation-like titles as authored prose; retain unversioned detection and canonical-path checks.

- Insert approved glossary terms inside Language before trailing same-or-higher headings. Preserve authored bytes and reject duplicate terms without writing. Keep navigation and ADR EOF append behavior.

- Preserve folded and literal ADR status boundaries, indicator comments and following metadata.
- Add approved existing-definition corrections through the safe upgrade path.
- Recognise canonical glossary entry labels only within Language; ignore inline emphasis.

- Add independently declared glossary, navigation and ADR contracts.
- Add owning creation, read, check, append, status and explicit upgrade commands.
- Preserve supported unversioned input, authored metadata, comments, decisions and links.
- Reject unknown identities, unsafe YAML, immutable artifacts and invalid mutations without rewriting them.


