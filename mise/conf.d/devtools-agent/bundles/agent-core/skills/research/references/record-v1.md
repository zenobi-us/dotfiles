# structured-research-record/v1

## Historical reader

The directory research is installed as structured-research. At source commit 32f03b1de98d9a5de018ab21106e22fbc6395c65, SKILL.md Phase 5 defines the filename and five sections. Delegation steps 6 and 7 consume citations, confidence, contradictions and conclusions for synthesis. This definition names that historical unversioned boundary. It does not assert that historical files contained a version field.

Use research-{hash}-{parent_topic}-{child_topic}.md with nonempty components. Require exactly one nonempty level-two Thinking, Research, Verification, Insights and Summary section. Fenced headings do not count. Unknown sections and frontmatter remain authored content. A missing schemaVersion selects this reader only when this exact section detector matches and new research metadata is absent. Explicit structured-research-record/v1 also uses this reader. Reject schema, malformed identities, duplicate YAML keys and aliases. Unknown explicit identities never use detection.

load emits exact UTF-8 Markdown. Historical evidence has no fixed field syntax. This reader cannot supply parsed evidence or establish source validity. Inspect citations, access dates, type, publisher, declared confidence, contradictions and explanations manually before synthesis.

Historical inputs are read-only. No upgrade or mutation is declared. Do not stamp v2 onto them or copy them through create. When authorised, author a separate current research unit with citations to retained history. Preserve historical bytes.
