# Triage record contracts

## Boundaries and ownership

| Boundary | Input/output | Owner and definition | Validator | Compatibility and update policy |
| --- | --- | --- | --- | --- |
| Agent Brief comment body | Both | triage; this definition | scripts/records.ts, read and handoff commands | Current v1; unversioned legacy reader; append a new comment instead of rewriting history |
| Triage Notes comment body | Both | triage; this definition | scripts/records.ts, read and handoff commands | Current v1; unversioned legacy reader; preserve unanswered questions in the next comment |
| .out-of-scope concept record | Both | triage; this definition | scripts/records.ts, read and append-request commands | Current v1; two unversioned legacy readers; only current live records accept request appends |
| Ticket record and comment storage | Delegated | [reading-and-writing-tickets](../../reading-and-writing-tickets/references/schema.md) and its [manifest](../../reading-and-writing-tickets/contracts.json) | Ticket owner's records.ts and configured tracker | Triage does not parse or change tracker metadata; no second ticket schema |
| Ordinary discussion, evidence links and narrative reasoning | Opaque authored content inside records or ordinary prose | Original author | Human decisions; preserve exact text | No independent identifier; do not infer readiness, verification, approval or completion |
| CLI diagnostics and request JSON | Local command interface | router.ts --help; append request described below | Command argument and request validation | No persistent result record; stdout from read/handoff is the original Markdown |

The owner-request-8 assessment found conflicting rejection examples. The relaxed heading form is the current rejection format. The bold-field form remains a distinct historical input. Neither form grants authority to reject a request. The maintainer confirms the concept and decision.

## Identity

New records contain exactly one standalone HTML comment:


```html
<!-- schemaVersion: triage-FAMILY/v1 -->
```

Replace FAMILY with agent-brief, needs-info or out-of-scope. Use the exact marker syntax shown in the examples. This is an owned Markdown field, not frontmatter. It survives tracker comment publication without moving the required AI disclaimer. Do not inject identity into tracker-owned frontmatter.

The marker must be the first top-level node, or the second node after the AI disclaimer. Current brief and notes bodies start with the exact disclaimer from SKILL.md. The marker follows it. Current concept records put the marker before the title; an optional AI disclaimer can precede it. Unknown identifiers, schema instead of schemaVersion, duplicate or malformed markers, frontmatter identity fields, and mixed fields fail. Markers inside fenced examples are ordinary examples, not record identity.

Unversioned is not current. The reader tries the four explicit legacy shapes below and requires exactly one match. It does not stamp or write input. Explicit identifiers never use legacy detection. The complete raw Markdown remains the authored record; mq AST validation does not rewrite it.

## triage-agent-brief/v1

Use one level-two Agent Brief heading and these unique bold labels, with nonempty content after each label: Category:, Summary:, Current behavior:, Desired behavior:, Key interfaces:, Acceptance criteria:, Out of scope:, Unresolved questions:. Category is bug or enhancement. Acceptance criteria include at least one nonempty Markdown task-list item. Unresolved questions must state the outstanding questions or an explicit None. A validator checks structure, not truth or approval. Human judgement still checks specific, independently verifiable criteria.

Key interfaces describe stable interfaces rather than transient paths. For a PR, current behavior describes the attached diff and desired behavior describes the remaining work. For ready-for-human, include the human-only constraint in the brief. A brief with unresolved implementation questions must not be represented as ready-for-agent without a maintainer decision. The command emits content only; it never changes a role.

## triage-needs-info/v1

Use one level-two Triage Notes heading. Require the unique bold label What we've established so far: with nonempty content. Require one bold label What we still need from you (@REPORTER):, replacing REPORTER with a nonempty handle without spaces. Its content is one or more nonempty list items. Keep resolved decisions, reproduction results and evidence under established facts. Keep each unanswered question explicit. Reporter replies are context, not automatic answers: confirm which questions they resolve before producing new notes.

## triage-out-of-scope/v1

Use exactly one nonempty level-one concept heading. Put a nonempty decision paragraph before the next heading. Include the unique level-two headings Why this is out of scope and Prior requests. The reason must be nonempty. Prior requests is the final heading and contains only one or more top-level list items. Each item includes an issue/PR reference, either a Markdown link or a #NUMBER reference. Preserve evidence links, code examples, authored decisions and other text. One file represents one concept. Concept matching needs maintainer confirmation; the validator does not perform semantic deduplication.

Only rejected enhancements belong here. Already-implemented features and rejected bugs do not. The validator cannot prove a maintainer decision from prose. Before create or append-request, obtain that decision through the triage workflow. Live mutable records use .out-of-scope/<kebab-case>.md. Evidence, events, receipt and snapshot paths are immutable even when they contain a .out-of-scope directory.

## Historical contracts

| Identifier | Explicit detector and validation |
| --- | --- |
| triage-agent-brief-legacy/v1 | No identity. Same Agent Brief structure and category/task-list rules; Unresolved questions: is optional because the old template did not define it. Preserve any questions in the body; absence does not prove that none remain. |
| triage-needs-info-legacy/v1 | No identity. Same Triage Notes heading, established facts and reporter-question lists. The AI disclaimer is optional for retained records. |
| triage-out-of-scope-legacy/v1 | No identity. Same title, decision paragraph, Why this is out of scope and final Prior requests list as the relaxed historical template. |
| triage-out-of-scope-fields-legacy/v1 | No identity. One level-one concept heading and unique nonempty bold Decision:, Reason:, Prior requests: fields. Prior requests contains issue/PR list items. This is the older agent-brief example, not a second current output. |

There are no tagged historical versions to invent. Legacy identifiers name the explicitly supported unversioned shapes; they are never stamped onto historical input or produced by create. Conflicting or incomplete shapes fail rather than silently choosing a meaning. Historical comments and evidence stay immutable.

## Production, handoff and authorised updates

Resolve the directory that contains the installed triage SKILL.md as TRIAGE_SKILL_ROOT. All scripts are relative to that directory, not the caller repository. Invoke its absolute scripts/router.ts from the target repository. The mise shebang selects Bun and its dependencies. mq must be installed through mise.


```sh
"$TRIAGE_SKILL_ROOT/scripts/router.ts" read /records/comment.md
"$TRIAGE_SKILL_ROOT/scripts/router.ts" create agent-brief /drafts/brief.md /records/new-brief.md
"$TRIAGE_SKILL_ROOT/scripts/router.ts" handoff /records/new-brief.md
"$TRIAGE_SKILL_ROOT/scripts/router.ts" append-request /repo/.out-of-scope/dark-mode.md /requests/prior-request.json
```

Create reads a newly authored unversioned draft, validates the selected current shape, inserts the current identity and required disclaimer, and creates a new file exclusively. It refuses existing output paths and versioned input. It does not edit a historical record. Use the output as the complete comment body, including the disclaimer and identity, through reading-and-writing-tickets. Handoff validates and emits the exact saved brief or notes bytes. Read also accepts concept records. Neither command writes input or implies a tracker transition. The ticket owner retains all configured role, claim, completion and publication gates.

Append-request accepts a JSON object with exactly one request field: a nonempty single-line Markdown issue/PR reference and description. It appends one list item to the current live concept record through shared safeUpgrade. The existing record is an exact byte prefix of the result; reason, decisions, evidence and ordering do not change. Unknown request fields, unsupported contracts, immutable paths and unsafe filesystem targets fail before persistence. Shared locking, byte checks and atomic replacement protect the write.

No upgrade paths are declared. In particular, historical acceptance is not permission to add metadata or reconcile the two rejection formats. An append to a historical record stops with no declared path and unchanged bytes. Keep the old record. Ask the maintainer to resolve any format or decision change before separate new authorship; do not overwrite it with create. No bulk conversion command is supported. Comment corrections use a new comment linked to the old one, not a mutable rewrite.

## Examples and verification

The examples directory contains all three current records and all four supported unversioned shapes. New brief and notes examples retain evidence and explicit questions. Read each with the owning command. Exercise a new brief handoff, a current concept append, a refused historical append and an unsupported explicit version. Compare exact input bytes after reads and rejected writes. Run the public skill-contracts validate and resolve commands for every declaration. The reader uses the skill-local mq.lock with --frozen, so a different caller directory cannot create or update its module lock. For the focused regression suite, install the repository workspace dependencies with mise exec -- bun install --frozen-lockfile, then run mise exec -- bun test mise/conf.d/devtools-agent/bundles/matt-pocock/skills/triage/scripts/records.test.ts. Do not use a successful content check as evidence that an issue was labelled, verified, closed, merged or completed.
