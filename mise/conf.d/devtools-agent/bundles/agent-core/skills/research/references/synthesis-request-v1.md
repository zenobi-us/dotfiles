# research-synthesis-request/v1

This JSON request authorises one synthesis of a selected mutable current unit. It does not authorise research or changes to historical evidence.

Require schemaVersion: research-synthesis-request/v1, nonempty insights, summary and reason strings, and a confidence array. Reject other fields. Each confidence entry contains only claim (an existing claim id) and level (HIGH, MEDIUM or LOW). Reject duplicate ids. An empty array appends conclusions without changing confidence.

Prose must not introduce level-one or level-two Markdown headings. It appends within existing sections. Prior and new confidence and reason remain in appended Verification history. Existing conclusions, evidence and extensions remain intact. Invalid prospective output stops before persistence.

Example:

```json
{"schemaVersion":"research-synthesis-request/v1","insights":"Both reports use one upstream dataset.","summary":"Treat their agreement as one evidence chain.","reason":"Synthesis found shared upstream attribution.","confidence":[{"claim":"comparison","level":"LOW"}]}
```
