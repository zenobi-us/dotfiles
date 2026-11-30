---
schemaVersion: collect-evidence/v2
kind: contract
---
# Common evidence contract

Every first-party JSON file and JSONL record uses schemaVersion collect-evidence/v2 and a kind. Owned Markdown has the same schemaVersion in frontmatter. Preserve tool-native bytes under native/.

| Kind | Authoritative content |
|---|---|
| run | Stable run ID, sealed status, actual collection interval, driver provenance, ordered cases and file inventory hashes. |
| plan | The authored typed Plan in data. Consumers do not execute the preserved plan.ts. |
| case | Stable case ID, purpose, preconditions, ordered steps, expectations, observations, assets, errors and limits. |
| asset | Stable capture ID, case and step references, increasing sequence, descriptive media path, actual SHA-256, dimensions, media type, capture time and driver provenance. |
| event | Ordered observations, assertionResult, captureStatus and registered asset references. |
| error | Explicit assertion, capture, blocked or operation failure. |

## Layout

A run has run.json, plan.ts, plan.json and index.md. Each cases/<id>/ directory has case.json, index.md, events.jsonl and media/. Asset and error records are embedded in case.json. Preserve native scripts, workflows, logs, original screenshots and recordings under native/.

Images use actual PNG bytes. WebM recordings have scope case and a sourcePath for the preserved native file. Duration, viewport and capture time can be null when the source did not record them. Do not substitute file modification time or import time. Asset hashes identify the exact source bytes.

## Results

Capture status is captured, failed or not-requested. Assertion results are passed, failed, not-run or not-applicable. Only an executed expect with assertionPassed true establishes a passing assertion. A captured image, process exit or successful cleanup is not an assertion.

PASS requires completed steps, executed passing assertions and image evidence. FAIL records an actual failure. BLOCKED identifies an unmet prerequisite or safety stop. PARTIAL records missing proof or human work. WARN remains an observation capability; it does not turn an assertion into a pass.

## Validation and immutability
A successful native screenshot result must retain its expected media reference. If that file is missing, collection stops before finalization with exit code 2. The incomplete staging directory and unchanged native run logs remain available for diagnosis. No sealed run is published.

Finalization builds privately, validates records and source assets, seals files and publishes without replacing another identity. Publication reserves the destination name with an exclusive mkdir, then renames the sealed tree from a staging folder in the same parent onto that empty reservation. An existing name stops publication; a rename never copies and never replaces a non-empty run.

Consumers reject unsupported schemas, missing or changed media, invalid PNG or WebM data, bad references and order, symlinks, writable sealed files and incomplete finalization. A rejected run is not rewritten or resealed. Validation and reporting are read-only.

Retries use new run IDs. Captures within a step increase their sequence without replacing earlier media. Titles can change without changing case IDs. Do not migrate earlier archives automatically. Explicit historical reuse preserves original bytes and provenance and must not claim to show the current application.

## Native terminal surface

The common run surface is web for Surf/Playwright, tui for the Linux native terminal driver, and gui for Linux X11 capture. Native assets use driver tui and captureMethod grim-native. Terminal metadata binds session, socket, pane, PTY, runtime directory, Wayland display, Cage PID, foot PID, columns, rows, font, lineHeight and released owned cleanup to the captured PNG. Event and asset metadata must agree. Image dimensions and SHA-256 come from actual media bytes, not the character grid.

The same Plan/Test/Step model records the approved terminal command and directory. approval.terminal must match that scope exactly. Every input requires expected current screen content and an approved stable step ID. Native expect steps check image dimensions, RGB probes and at least two distinct text line positions. A matching buffer alone cannot prove the visible frame. Read tui.md for the playbook and current native verification blocker.

Case notes and reports retain native limitations and application-side-effect warnings. Native video is explicitly unavailable. Preserve native termscope JSONL, stderr and frame images without schema injection or reconstruction.

## Native GUI surface

GUI assets use captureMethod x11-imagemagick-import. Their gui identity records the approved local X11 display, exact window ID or root, title, borrowed ownership and preserved cleanup. Both plan.gui and approval.gui must match. GUI collection rejects all automated input. Image expectations contain actual dimensions and RGB probes. GUI permission failures seal blocked cases without media. Native video is unavailable. See [the GUI playbook](gui.md).

## Historical reports

`report <selected-run> --historical` labels a read-only HTML or JSON report as historical. It does not modify `run.json` or claim that the run represents current application state. Known capture dates and null dates remain unchanged. Feedback imports use their own explicit `--historical` selection and retain the original sealed snapshot.

## Contract versions and ownership

`contracts.json` declares `collect-evidence/v2` production and independent `collect-evidence/v1` acceptance. The v2 discriminated family uses `schemaVersion: collect-evidence/v2` plus `kind`. It owns authored plans, workspace and compilation metadata, sealed runs, case acceptance records, asset metadata, ordered events, errors, driver maps, command results and generated manual comments. Plan, run and case fields retain the structures above. Workspace and compilation records use kind `event`; workspace fields bind repository, workflow, runId and destination, while compilation fields bind driver and planHash. Command success and failure use kind `event` or `error`, command, success and command-specific fields; errors add code and message. A typed authored plan has the version and kind directly; a persisted plan envelope has them beside `data`.

Historical v1 uses `schema: collect-evidence/v1`. Its authoritative retained definition is [evidence-v1.md](evidence-v1.md). Readers preserve returned historical headers and validate all original hashes without executing archived plan.ts. Explicit unknown identifiers, mixed identity fields and unversioned sealed record envelopes fail. Only historical plan data and native driver observations can omit a header; their enclosing registered records identify their interpretation.

No upgrade path is declared. Sealed runs, captured assets and original native files are immutable. Historical authored workspaces cannot render, compile or run in place. Initialize a new identity and author a current approved plan. Read-only validate, verdicts, report and comment commands never migrate stored bytes. Native PNG, WebM, logs and third-party outputs receive no version injection. Local finalization publishes only to the resolved evidence store; external sharing needs separate access approval. Evidence is not a worktree receipt or proof of implementation completion.

The collector owns capture and acceptance meaning. `writing-reports` retains presentation ownership and consumes the validated records; this manifest does not claim report-generation contracts.

Current compiled.json metadata must not contain schema, even when schemaVersion, kind and planHash match. Both run and run --dry-run reject mixed identities with exit code 2 before driver startup or staging and destination writes. Recompile current authored plans; do not rewrite sealed historical records.


## Optional full-page capture

Current v2 plans accept optional boolean `fullPage`. Omitted or false retains
viewport-only screenshots. True requires `driver: playwright` and captures the
complete scrollable document in each requested PNG. Non-boolean values and true
with another driver are rejected before execution. This additive field does
not convert historical plans or evidence. Capture viewport metadata remains the
actual browser viewport; image width and height remain the original PNG dimensions.
Internal scroll containers are not expanded or stitched automatically.
