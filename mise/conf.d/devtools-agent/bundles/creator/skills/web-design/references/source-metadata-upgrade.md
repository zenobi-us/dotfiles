# Upgrade design source metadata

The only declared edge is `design-source-metadata/v1` to `design-source-metadata/v2`, with procedure `file:references/source-metadata-upgrade.md` and trusted adapter `file:scripts/source-metadata.ts`.

The adapter validates the explicit numeric source. It replaces only the top-level numeric identity token with the current string identity. All other UTF-8 bytes remain unchanged. This wire cutover preserves every source location, association, capture time, checksum, array position, unknown property, and bundled asset. It never refreshes sources, computes replacement provenance, restamps time, or writes assets.

The shared operation resolves declarations, validates source and destination, compares the complete identity-normalized authored bytes, acquires locks, and persists the validated result. Owner hooks are pure. Content with `immutable: true` and paths inside `events`, `receipts`, `snapshots`, or `artifacts` require read-only historical access. Unsupported operations, unknown identities, invalid content, and unsupported paths preserve source bytes.

Resolve `SKILL_CONTRACTS_ROOT` and `WEB_DESIGN_ROOT` to their installed skill directories. Invoke absolute entrypoints from any cwd. Artifact and selection-list paths below are explicit absolute paths. Conversion requires separate user authority; reading and installation never run it.

```sh
"$SKILL_CONTRACTS_ROOT/scripts/router.ts" safe-upgrade --skill "$WEB_DESIGN_ROOT" --owner file:scripts/source-metadata.ts --artifact /absolute/sources.json --operation upgrade
"$SKILL_CONTRACTS_ROOT/scripts/router.ts" bulk-upgrade --skill "$WEB_DESIGN_ROOT" --owner file:scripts/source-metadata.ts --artifacts /absolute/selected-catalogs.json
"$WEB_DESIGN_ROOT/scripts/sources.ts" validate /absolute/sources.json
```

The bulk selection is a JSON array of distinct paths. Each item commits independently. Report failed and partial outcomes honestly. Current valid input is a byte-preserving no-op. Conversion validates metadata; actual consumption separately verifies bundled integrity. A checksum failure never authorizes catalog or asset repair.

