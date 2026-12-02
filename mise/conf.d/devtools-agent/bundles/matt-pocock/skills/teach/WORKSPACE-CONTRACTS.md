# Teach workspace contracts

## Inventory and ownership

Teach owns these four independently consumed records. Teaching decisions use their headings and meaning, not merely their filenames. The original skill had five Markdown guidance files and no executable workspace operations. No executable consumers referenced these names in the repository's TypeScript, JavaScript, shell, or JSON files at the implementation baseline. `scripts/workspace.ts` now owns persistence and resume. `scripts/records.ts` owns content validation. Shared skill-contracts owns manifest validation, path selection, locks, preservation checks, and safe persistence.

| Boundary | Input and output | Definition | Reader and writer | Compatibility and upgrade |
| --- | --- | --- | --- | --- |
| Mission | v1 input; v2 input/output | `contracts/records.json`, mission | Resume grounds teaching; create, append, revise persist confirmed changes | Unversioned mission template to explicit v2 |
| Resources | v1 input; v2 input/output | `contracts/records.json`, resources | Resume supplies trusted sources and community choices; create, append, revise curate them | Unversioned resources template to explicit v2 |
| Glossary | v1 input; v2 input/output | `contracts/records.json`, glossary | Resume supplies canonical terms; create, append, revise maintain understood definitions | Unversioned glossary template to explicit v2 |
| Learning record | v1 input; v2 input/output | `contracts/records.json`, learning-record | Resume uses prior understanding; create allocates numbers; append records supersession | Unversioned learning-record template to explicit v2; no body revision |

The v1 detectors describe the actual templates retained at baseline `1871e4cf2a16bbe9845eeebeec137868a7196426`. They do not assert a historical explicit v1 producer. An explicit `teach-*/v1` field is unsupported. Each current record declares its exact `teach-{kind}/v2` identifier through `schemaVersion`. The definitions and `contracts/upgrade.txt` specify validation and conversion. The four `*-FORMAT.md` files explain domain content and show current creation input.

Lessons and reference HTML, reusable assets, `NOTES.md`, ordinary explanations, resource annotations, term bodies, and learning evidence remain authored prose or opaque assets. They have no new identifiers. Optional historical `Status` frontmatter and body statements remain authored content, not a new status schema. Command output is human-readable diagnostics or record prose, not a machine result API. The manifest uses the built-in shared manifest definition.

## Commands

Resolve the installed directory containing `SKILL.md` as `TEACH_SKILL_ROOT`. Invoke its absolute `scripts/workspace.ts` path from any working directory. Pass an existing workspace explicitly. The mise shebang selects Bun and resolves dependencies. Markdown I/O uses mise-installed mq with okf.mq. Source input files can be outside the workspace. Persisted records must use root MISSION.md, RESOURCES.md, GLOSSARY.md, or direct learning-records/NNNN-slug.md paths. Reject nested lookalikes before shared mutation or conversion.

```sh
"$TEACH_SKILL_ROOT/scripts/workspace.ts" resume --workspace /absolute/course
"$TEACH_SKILL_ROOT/scripts/workspace.ts" create mission --workspace /absolute/course --from /absolute/mission-input.md
"$TEACH_SKILL_ROOT/scripts/workspace.ts" create resources --workspace /absolute/course --from /absolute/resources-input.md
"$TEACH_SKILL_ROOT/scripts/workspace.ts" create glossary --workspace /absolute/course --from /absolute/glossary-input.md
"$TEACH_SKILL_ROOT/scripts/workspace.ts" create learning-record --workspace /absolute/course --from /absolute/learning-input.md --slug retrieval-evidence
```

Use the corresponding format template for each input. Create accepts that unversioned template or a valid current record. It emits only v2, refuses an existing destination, and creates `learning-records/` only when needed. Numbering uses the largest existing record number plus one, under a workspace creation lock. Resume reads all four owned paths, including every learning record. It does not upgrade records, remove stale statements, or touch other files. A missing mission requires an interview, not a generated goal.

For an authorized append, prepare a JSON request:

```json
{"text":"Status: superseded by LR-0002. The later record corrects this conclusion."}
```

For an authorized, targeted revision of mission, resources, or glossary prose:

```json
{"before":"Ship one command.","after":"Ship two reviewed commands.","confirmed":true}
```

The `before` text must occur exactly once in the body. Revise does not modify frontmatter. A mission append or revision requires `confirmed: true` after actual learner confirmation. A flag is not a substitute for that conversation. When the mission changes, also create a learning record that explains the change. These are separate authorized operations, not a claimed multi-file transaction. Learning records accept append only. Preserve earlier conclusions and cross-link the correction. New glossary terms still require demonstrated understanding. Resource revisions must preserve learner community preferences unless the learner changes them.

```sh
"$TEACH_SKILL_ROOT/scripts/workspace.ts" append --workspace /absolute/course --record learning-records/0001-retrieval-evidence.md --request /absolute/append.json
"$TEACH_SKILL_ROOT/scripts/workspace.ts" revise --workspace /absolute/course --record MISSION.md --request /absolute/revision.json
```

An otherwise authorized mutation invokes shared safeUpgrade. It validates the complete manifest, source identity and content, follows the exact declared v1-to-v2 edge if needed, checks preservation and the destination, and only then applies the request. It preserves unknown metadata and all unrelated text. Current valid records need no conversion. Unknown request fields fail.

## Explicit bulk conversion

Prepare a JSON array of workspace-relative paths. Select only records whose conversion is authorized:

```json
["MISSION.md","RESOURCES.md","GLOSSARY.md","learning-records/0001-retrieval-evidence.md"]
```

```sh
"$TEACH_SKILL_ROOT/scripts/workspace.ts" upgrade --workspace /absolute/course --artifacts /absolute/selected.json
```

The command uses shared bulkUpgrade. Each selected item commits independently. Partial and failed outcomes exit nonzero. Earlier successful items remain converted. A current record reports unchanged and retains its bytes.

## Refusal and preservation

Unknown explicit identifiers never use a legacy detector. Evaluate complete mission, resources, and glossary shapes independently. A learning record accepts any short title with explanatory prose when none of those complete shapes matches. Title words alone do not determine the kind. For example, a mission titled `Mission: Rust Resources` with both mission and resource sections matches two readers. Refuse it without a filename or priority fallback; the learner must resolve its intended record kind. Zero or multiple legacy matches, malformed source or destination, missing paths, immutable content, and unsupported requests stop without a write. `immutable: true` and paths within events, artifacts, snapshots, or evidence are read-only. Shared persistence also rejects symlinks, hard links, invalid UTF-8, and concurrent byte changes. Read-only resume can retain immutable learning history.

Conversion adds the explicit identity envelope or inserts its identity line into existing frontmatter. It does not serialize unknown metadata or the body. Preservation compares every other source byte and authored YAML values, including comments, ordering, learner choices, explanations, and line endings. Mixed line endings must not move metadata into prose. Empty pre-existing frontmatter is refused when preservation cannot distinguish it from an absent envelope. Keep the source unchanged and resolve that ambiguity explicitly. No automatic conversion is implied by installation, inspection, or acceptance.

Validate declarations with the absolute installed skill-contracts router:

```sh
"$SKILL_CONTRACTS_ROOT/scripts/router.ts" validate --skill "$TEACH_SKILL_ROOT"
"$SKILL_CONTRACTS_ROOT/scripts/router.ts" resolve --skill "$TEACH_SKILL_ROOT" --contract teach-mission/v2
```

Resolve every identifier listed in `contracts.json`, not only the example. Exercise the actual owning commands for all four shapes, historical input, confirmed mutation, current no-op conversion, immutable history, and refusal byte equality.


Run the owning regression from any directory with Bun available through mise:

```sh
mise exec -- bun test "$TEACH_SKILL_ROOT/scripts/workspace.test.ts"
```

This test invokes the real upgrade command and checks exact persisted metadata and body bytes. It does not replace the creation, resume, mutation, bulk, and refusal smoke scenarios.



## Caller isolation

Teach disables mq lockfiles for every owning query and hook. Resume, validation, and refused conversion neither read nor write caller-directory mq.lock files. Existing caller locks remain unchanged. The OKF import and query permissions remain enabled as required.


## Discovery ownership

Resume and learning-record numbering select only direct children of learning-records/. Nested content is unrelated and is ignored before validation or sequence allocation. Malformed direct Markdown filenames still cause refusal. Nested mutation and conversion remain refused.


## Physical record ownership

Normalize the selected workspace root to its physical path. Record parent directories must then match their declared physical paths exactly. Refuse a symlinked learning-records directory before append, revision, or bulk conversion, even when its target stays inside the workspace. Creation uses the same restriction. Refusal preserves the target record and caller state. A symlink used to select the workspace root remains supported.
