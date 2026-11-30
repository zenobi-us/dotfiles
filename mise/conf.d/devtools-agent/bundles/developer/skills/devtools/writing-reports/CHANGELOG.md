# Changelog

## Unreleased

- Fix ST3 and SP3: reuse the validated local file for screenshot existence and dimensions. Strip query/fragment before one pathname decode. Preserve encoded current and historical report URLs and complete package bytes.

- Fix ST2 and SP2: decode HTML attribute references before metadata, report-root identity and resource URL checks. Reject encoded refresh and invalid explicit versions without historical fallback. Preserve encoded local files, HTTP(S) citations and all package bytes. Use the full `entities@6.0.1` HTML attribute decoder.

- Fix ST1 and SP1: reject unsupported browser resource selection and embedded documents. Keep portable `href`/`src` files and external HTTP(S) anchor citations. Cover remote, missing and escaping alternate resources through public commands without writes.

- Fix evidence argument errors at the Crust router boundary. Missing arguments and invalid flags now exit 2. With --json, they emit one collect-evidence/v1 error record with success false and code 2. Other report commands retain their existing error behavior.
- Add public-command regressions for missing arguments, unknown flags, invalid boolean values, plain errors, help and existing report commands.


- Classify malformed or unsupported saved annotations as invalid input (exit 2) in feedback reports. Preserve operation failures and the single collect-evidence/v1 error envelope. Cover both cases through public commands from /tmp.


## 2026-11-30

- Declare `html-evidence-report/v1` independently from evidence export contracts.
- Generate HTML metadata and validate explicit versions before reading content.
- Keep a read-only reader for the unversioned v1-asset template.
- Reject broken, escaping and reordered portable links without changing bytes.
- Preserve immutable v1 assets. No report conversion is declared.

