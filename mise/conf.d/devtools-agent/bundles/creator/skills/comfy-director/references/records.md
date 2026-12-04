# Director disk records

Use this procedure for job mapping, recovery decisions, and frame QC. It does not submit jobs or contact Comfy.

## Record an event

Run the installed skill's absolute entrypoint. The project directory must exist. Bun and Linux flock are required.

```sh
"$COMFY_DIRECTOR_ROOT/scripts/records.ts" record /absolute/project /absolute/event.json
"$COMFY_DIRECTOR_ROOT/scripts/records.ts" resume /absolute/project
"$COMFY_DIRECTOR_ROOT/scripts/records.ts" qc /absolute/project
```

At submit time, copy the externally returned job name and prompt ID into an event. Run `record` for every submit and resubmit. It appends the mapping and LOG entry together. It does not submit the job. A failed record operation requires attention before you continue production.

```json
{"schemaVersion":"director-event/v1","kind":"submit","at":"2026-12-04T17:30:00Z","jobName":"shot_s3","promptId":"27dd45b4","reason":"Approved shot; first take"}
```

A resubmit uses a fresh prompt ID. Keep the old identity in `previousPromptId`. A resubmit may use a new job name.

```json
{"schemaVersion":"director-event/v1","kind":"resubmit","at":"2026-12-04T17:36:00Z","jobName":"shot_s3_resubmit","promptId":"next-short-id","previousPromptId":"27dd45b4","reason":"transient_auth; same workflow, no re-login"}
```

Use `failure` with `code` for a failed mapped job. Use `qc` with `verdict` and frame `findings`. Explain reroll decisions in `reason`. QC records append identically to LOG.md and qc/QC_LOG.md; you do not copy them by hand.

```json
{"schemaVersion":"director-event/v1","kind":"qc","at":"2026-12-04T17:44:00Z","jobName":"shot_s3","promptId":"27dd45b4","verdict":"fail","findings":"Frame 12: background crawl behind the face.","reason":"Reroll with the same keyframe and a new seed; recut if the second take fails"}
```

Record a recast or replacement at decision time. Use `invalidate` with `affectedPromptIds`, or `canonical` with those IDs and the new `reference`. These IDs name prior work made stale, not the new canonical work.

```json
{"schemaVersion":"director-event/v1","kind":"canonical","at":"2026-12-04T17:50:00Z","jobName":"shot_s3","promptId":"27dd45b4","affectedPromptIds":["27dd45b4"],"reference":"ref_ray.png","reason":"Recast protagonist; regenerate old casting's shot"}
```

## Resume and QC

Read `resume` output before checking native job states. It includes every mapping in submit order, authored event reasons, canonical references, invalidation context, and all historical notes. `qc` returns the QC entries and the same per-job recovery context. A later QC pass does not clear a stale decision.

Every native status is `unobserved`. When authorised, inspect it separately through the externally owned `comfy jobs status` operation. A completed native job does not make stale work usable. These commands neither infer native status nor grant permission to generate media.

If `requiresHistoricalReview` is true, read the included historical notes and resolve their decisions before use. Old prose is not automatically parsed into events. A historical mapping without a structured submit also requires review. Preserve these notes; record any new decision as an explicit event.

## Storage and compatibility

The [manifest](../contracts.json) declares output and input support independently. The authoritative definitions are [job mappings](job-map-v1.json), [events](event-v1.json), and [derived views](view-v1.json).

The mapping remains headerless `<job_name> <prompt_id>`. Short IDs, repeated job names, CRLF, blank lines, and missing final newlines are supported. Existing bytes remain a prefix after append. Prompt IDs must be unique. Native Comfy job/prompt formats remain external and unchanged.

Structured log entries occupy a single line: `<!-- director-record {JSON} -->`. Only `director-event/v1` is accepted. Unknown or conflicting identities, malformed envelopes, inconsistent QC copies, unmapped identities, and unsafe link paths stop before append. Unknown authored event metadata stays nested in views. It cannot replace authoritative source attribution or computed state.

Ordinary screenplay, production notes, historical prose, and opaque media are exempt. There is no prose converter, bulk upgrade, historical rewrite, or native-format definition. Existing prose remains exact review context. Append operations add a separating newline when necessary but never alter prior bytes.

Cooperating commands lock the existing project directory. Read operations create nothing. Record operations validate all current and proposed records before opening destinations. They roll back their own appended tails on an I/O exception. A process or machine crash is not an atomic multi-file transaction; retain all files and obtain explicit recovery instructions if history is inconsistent. Do not edit or truncate historical records to make validation pass.

JSON mapping representations are unsupported, including current or unknown identity envelopes and JSON rows mixed with headerless rows. The reader checks representations before splitting headerless tokens. `resume`, `qc`, and `record` refuse these inputs without changing files, directories, or event input bytes. Keep genuine headerless mappings; do not relabel or convert a JSON envelope.

Before append, `record` reads the complete proposed mapping and both logs through the same validation boundary as `resume` and `qc`. It validates the exact bytes to be appended, including a separating newline when needed. No append destination opens and no directory is created before this check passes. A submit or resubmit whose tokens form a JSON mapping row is unrepresentable and refuses without changing the project tree or event input. Opaque tokens such as `{opaque}` remain supported when the complete row is valid headerless text.
