# structured-research-record/v2

## Boundary

structured-research owns research-unit Markdown, not downloaded pages, native source documents, opaque assets or ordinary prose. The body keeps the five historical sections. Source evidence and declared confidence have one structured location in YAML frontmatter. Body prose and extension metadata cannot override them. Validation checks metadata, not source contents, truth, agreement or independence.

Use the filename and section rules in [v1](record-v1.md). Require schemaVersion: structured-research-record/v2. Reject reserved schema, malformed or unknown identities, duplicate YAML keys and aliases. Frontmatter must be a mapping. Optional immutable: true forbids synthesis. Retain unknown extensions.

## Evidence metadata

research.sources is a nonempty array. Each source has a unique nonempty id, an absolute HTTP(S) url, a real YYYY-MM-DD accessDate, a nonempty sourceType and publisher (author or publisher). These are authored declarations, not verified observations.

research.claims is a nonempty array. Each claim has a unique nonempty id, statement, confidence (HIGH, MEDIUM or LOW), nonempty sources (unique source ids), contradictions and explanation. State explicitly when no contradiction is known. Explain declared confidence and independence in explanation. Distinct URLs never establish independence. The validator never infers confidence from counts.

## Operations

create validates a complete current Markdown candidate before exclusive creation. Existing output remains unchanged. load validates identity and structure, then emits exact source bytes. synthesize accepts [research-synthesis-request/v1](synthesis-request-v1.md) and uses shared safeUpgrade locking and validated atomic replacement. Only named research files outside events, receipts and history paths are mutable. immutable: true also stops mutation.

Synthesis retains source evidence, statements, contradictions, explanations, unknown metadata and existing prose. It replaces only requested confidence scalars. It appends the reason and prior/new confidence to Verification, and conclusions to Insights and Summary. Review conclusions against retained evidence before authorising the update. Exact prospective output must validate before persistence.

No historical or bulk conversion exists. Acceptance is not production or conversion authority. Unknown identities, unresolved source ids, malformed requests, section injection and unsupported operations fail without replacing bytes. Source attribution comes from research.sources, never extension fields. CLI status text is diagnostic output, not another persistent family.
