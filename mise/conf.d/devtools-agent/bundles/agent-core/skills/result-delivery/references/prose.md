# Deliver prose through an artifact handoff

Use this route when an operation produces prose, not a domain record. Code-review axis reports are one example.

`result-prose/v1` is a generic carrier owned by result-delivery. It contains only `schemaVersion` and `text`. The text remains opaque, unversioned prose. The carrier adds no review verdict, source authority, findings schema, or domain meaning. Its [definition](contracts/prose-v1.json) and `assertProseResult` validate the carrier.

## Child operation

1. Resolve the installed result-delivery directory as `RESULT_DELIVERY_SKILL_ROOT`. Script paths are relative to that directory. Run its absolute script from the caller working directory.
2. Ask the verified launcher for `--result-schema result-prose/v1` and a separate approved target for each prose report. Keep a formal worktree phase target as `worktree-receipt/v4`.
3. Write the complete report as UTF-8 prose. Include any source identity and scope that the caller requires as prose.
4. Deliver the report once through the assigned context:

```sh
"$RESULT_DELIVERY_SKILL_ROOT/scripts/router.ts" emit-prose --input /absolute/report.md
```

The command uses the explicit `--context` or inherited `RESULT_DELIVERY_CONTEXT`. It validates the carrier and publishes through the existing result-delivery/v2 envelope. `--format human` cannot replace required artifact delivery. Empty or whitespace-only reports, invalid UTF-8, and an incompatible assigned schema fail before publication.

Without a required artifact context, human output shows the prose with safe terminal characters. Machine output returns the carrier. Stored text retains its exact Unicode and line breaks.

## Code-review axes

Keep each Standards and Spec report as prose in its own assigned carrier. Resolve `result-prose/v1` at result-delivery, not code-review. Use the selection produced by code-review for both verified child launches. The caller must assess each report against its exact frozen source and keep both axes separate. Code-review owns no structured report-body record; its empty domain manifest remains unchanged. The formal worktree reviewer still publishes its separate worktree-receipt/v4 result.

## Parent acceptance

Use the existing `read` and `ack` commands with the saved context and verified hash. The library `readDeliveredResult` also validates this owned carrier. Read `result.text`; assess the report claims, exact source, required scope and operation outcome separately. Transport acceptance is not domain success. Close only owned resources through the launcher contract.

An API producer can use `createProseResult(text)` before `deliverResult`. An API consumer can use `assertProseResult(result)` to narrow a parsed value. Both functions live in `scripts/delivery.ts`.

## Compatibility

Existing v1 and v2 transport records keep their original meaning and bytes. This adds no transport conversion, prose-body schema, or review-record identity. Do not relabel retained ad-hoc axis payloads or resolve them as code-review contracts. New prose handoffs use this declared carrier; domain operations keep their own result contracts.


