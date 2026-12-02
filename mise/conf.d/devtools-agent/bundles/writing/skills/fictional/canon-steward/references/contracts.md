# Canon record contracts

## Consumer boundary

The canon-steward source template supplies source ID, canon layer, title, publisher,
location, access date and cited claims. Its conflict template supplies competing
claims, project handling, status and story consequence. The extraction workflow
also consumes era, uncertainty and affected facets. Character, faction and world
skills read these source records before adding licensed facts. Continuity review
uses the citations and canon notes; it must not choose an answer without evidence.

| Boundary | Input | Output | Definition and validator | Compatibility |
|---|---|---|---|---|
| Source record | v1 and v2 | v2 only | canon-source-record-v1.schema.json or canon-source-record-v2.schema.json; scripts/records.ts | Unversioned old source template is v1, read-only |
| Reconciliation | v1 and v2 | v2 only | canon-reconciliation-v1.schema.json or canon-reconciliation-v2.schema.json; scripts/records.ts | Unversioned old reconciliation template is v1, read-only |
| Canon layers and claim citations | Within source records | Within source records | Source definition plus semantic checks | No independent duplicate contract |
| Conflict rule and status | Within reconciliation | Within reconciliation | Reconciliation definition plus semantic checks | No independent duplicate contract |

The schemas validate the projection `{"metadata": frontmatter, "body": remaining Markdown}`.
The Markdown envelope and semantic checks in scripts/records.ts are also normative.
All declarations resolve through contracts.json and the public skill-contracts validator.
Produces and accepts are independent. Historical acceptance declares no upgrade.

## Current records

New source records use canon-source-record/v2. New reconciliation notes use
canon-reconciliation/v2. Their YAML frontmatter contains schemaVersion.
Read the examples under examples/ before authoring a record.

Source metadata retains attribution. Supply url or file, not an invented locator.
Each claim has id, text, canon, kind, locator, uncertainty, era and used_by.
Use null for an unavailable locator or era. A missing locator requires an uncertainty
note. Use null uncertainty only when no uncertainty is known. Unverified claims
require a note. These checks do not prove that an assertion or citation is true.

kind separates source-claim, interpretation and original-addition. Source claims
retain their record's canon label. Original additions retain original. An
interpretation never becomes a source claim merely because its evidence is official.
The six canon layer meanings remain in SKILL.md. Claim IDs are local to a source;
a citation is the pair source and claim. used_by records affected facet or story IDs.

A reconciliation retains at least two distinct cited claims. status is resolved,
provisional or unresolved. An unresolved conflict has null selected and handling.
A resolved conflict identifies selected from its retained claims. A resolved or
provisional project handling requires nonempty evidence and handling. Evidence names
the project context, ADR or stronger source locator that supports the choice.
The checker verifies structure and citation resolution, not the truth of that evidence.
It never ranks canon layers, invents evidence or changes project context.
consequence states what stories must do. Body text is commentary, not conflict policy.

Unknown metadata and authored body text remain permitted. They are not interpreted
as additional canon policy. Conflict reports project only declared claim fields;
resolved citation pairs and source attribution cannot be replaced by claim extensions.
The obsolete schema identity field is unsupported, including alongside schemaVersion.
Readers, legacy detection and the shared mutation adapter reject it without writes.
Ordinary prose, facets owned by other skills, licensed
books, URLs and opaque source files have no new identity and are not converted.

## Historical readers and mutation

The exact old source frontmatter plus Scope, Summary and Used claims headings is
read as canon-source-record/v1. The old Canon Reconciliation heading plus Conflict,
Current handling, Status and Consequence sections with one status bullet is read as
canon-reconciliation/v1. See historical-source.md and historical-conflict.md.
An absent schemaVersion requires exactly one detector match. Unknown or malformed
explicit versions never use legacy detection. Explicit v1 labels are not a supported
historical wire format. Old prose claims cannot be extracted losslessly into v2 fields.
No upgrade edges exist. Do not relabel an old note or parse a claim by punctuation.

Read historical records without writes. After human review, author a separate current
record if needed. Keep the original and its attribution. The tool refuses historical
creation, append-note and conversion. Published immutable records and paths inside
events, receipts, artifacts, snapshots or evidence also reject mutation.

append-note is the only owning in-place operation. It appends authorised free-form
commentary to a current mutable record through the shared safe-upgrade writer.
It retains the original bytes as an exact prefix, including YAML comments, unknown
fields, ordering, attribution, uncertainties, interpretations and conflicting claims.
It cannot replace claims, change status or resolve a conflict. For those changes,
author and validate a separate current record after the project authorises the decision.
Do not bypass the owner with a rewrite of historical evidence.

## Commands

Resolve the installed canon-steward directory as CANON_STEWARD_ROOT. All script
paths below are relative to that directory, not the repository. Use its absolute
entrypoint from any working directory. The mise shebang supplies Bun.
Record and request paths resolve from the caller's working directory.

```sh
"$CANON_STEWARD_ROOT/scripts/router.ts" read source.md
"$CANON_STEWARD_ROOT/scripts/router.ts" create reviewed-draft.md docs/sources/new-source.md
"$CANON_STEWARD_ROOT/scripts/router.ts" check-conflict conflict.md source.md other-source.md
"$CANON_STEWARD_ROOT/scripts/router.ts" append-note source.md request.json
```

create validates a current draft and uses exclusive creation. It does not overwrite
an existing record or grant permission to copy source text. The parent directory must
exist. append-note requires exactly {"note":"Authorised commentary."} in request.json.
check-conflict reads supplied records only. It never fetches a URL or follows a path
from a record. Missing claims, duplicate source IDs and historical claims stop the check.
Unresolved is a valid result, not proof that the conflict has been solved.

The command prints ephemeral JSON for inspection. It is not a persistent report
contract. Source records and reconciliation notes are the produced artifacts.
Use the shared public safe-upgrade or bulk-upgrade with file:scripts/owner.ts for
explicit conversion inspection. No historical path is declared. A current record
is a no-op; historical, unknown and immutable records reject without byte changes.
A mixed bulk request reports partial persistence accurately.

## Verification and change note

This cutover adds explicit current frontmatter, cited claim resolution and an
append-only commentary operation. It retains both owning historical templates as
read-only inputs. It does not introduce facet formats or resurrect retired skills.
Run scripts/records.test.ts with mise exec -- bun test. Exercise the owning read,
create, check-conflict and append-note commands on isolated copies of examples/.
Resolve every produced and accepted identifier with the public shared validator.
Compare bytes after read-only operations, rejected conversion and immutable mutation.
