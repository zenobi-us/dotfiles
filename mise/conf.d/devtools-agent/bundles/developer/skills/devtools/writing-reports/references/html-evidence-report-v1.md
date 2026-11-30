# HTML evidence report v1

Owner: `writing-reports`. Contract: `html-evidence-report/v1`.

## Identity and readers

A report is a portable directory with `index.html`, four versioned assets,
local screenshots, and local companion files. It is independently consumed by
browsers, reviewers and `scripts/validate-report.ts`. The generator creates
an unfinished template, not proof that its example checks passed.

New HTML declares exactly one `<meta name="schemaVersion" content="html-evidence-report/v1">`
in its head. This is HTML metadata, not YAML frontmatter or a JSON prefix.
The identifier does not version prose, images, evidence records or theme releases.

The validator rejects unknown, empty, missing-content and duplicate explicit
metadata. It never falls back to historical detection after an explicit identifier.
HTML attribute order, case and quoting do not change version selection.
Decode HTML character references once, using HTML attribute rules, before
metadata, report-root identity, resource-policy and URL decisions. Decimal,
hexadecimal and named references have their browser meanings. Encoded explicit
metadata cannot become historical input. Misplaced metadata also rejects.
Validation reads the original bytes without rewriting encoded attributes.

## Structure and portable files

Keep one `.report` root. Use the vocabulary in [Markup](markup.md).
Link these files once, in this order:

1. `assets/theme/v1/tokens.css`
2. `assets/theme/v1/base.css`
3. `assets/report/v1/report.css`
4. `assets/lightbox/v1/lightbox.js`

Preserve the bytes of these immutable assets. Keep screenshots in `shots/`
and companion files in `files/`. Local links must resolve to files within
the directory, including after URL decoding and symlink resolution. Absolute
paths, traversal, symlinked files, remote resources and `<base>` are not portable. External
HTTP(S) citations in anchors are allowed; they are not packaged evidence.

Resolve local URL pathnames once after HTML attribute decoding: strip the
query and fragment, then percent-decode the pathname. Use that same resolved
file for portability, screenshot existence and real image dimensions. Preserve
authored URLs, including encoded filenames; never decode a pathname twice.

Give each screenshot its real width and height, `figure__image` class and
alternative text. Give figures captions. Summary cells link to existing section
IDs. Include `id="notdone"` and state each coverage gap and its risk.
Remove template placeholders. Do not add inline CSS, script bodies or raw colours
outside code examples. The validator retains the existing template checks.

Report text and opaque images do not need separate identifiers. Companion formats
remain owned by their producers. Do not add report metadata to those files.

Only `href` and `src` carry resource URLs in the supported markup. The validator
rejects `srcset`, `imagesrcset`, `poster`, `data`, `srcdoc`, `background`,
`ping`, `action`, `formaction`, and `xlink:href`, even when their URLs are local.
Embedded documents (`object`, `embed`, `iframe`, `frame`, `applet`) and meta
refresh are unsupported. Use one packaged screenshot through `img[src]`; do not
add alternate browser-selected resources. External HTTP(S) anchor citations
remain allowed. These rules also apply to the historical reader.

## Historical input and safety

The explicitly supported historical format is the unversioned v1-asset template.
With no schemaVersion meta element, the validator detects it by one `.report`
root, the four exact ordered asset links, and the same completed-report checks.
It validates without adding metadata, changing authored text or touching assets.
This is a historical reader, not a second produced contract or an upgrade path.

There are no declared conversions and no mutation command. Validation is read-only.
Unsupported conversion options reject before writes. The generator refuses an
existing destination. Do not rewrite published reports to add identifiers.
If a future mutation needs conversion, declare its procedure through the shared
`skill-contracts` safe-upgrade owner before adding that mutation.

## Browser evidence boundary

`report-cli.ts evidence` delegates to `collect-evidence` and
`collect-feedback`. Their v1 and v2 readers retain their own definitions,
record identities and immutable assets. JSON export uses `collect-evidence/v2`;
its HTML is the collector's export, not `html-evidence-report/v1`.
Use the collector validator for that export, not the template report validator.
The manifest references those owners rather than redefining their contracts.

