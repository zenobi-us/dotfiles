---
name: publishing-with-release-please-and-moonrepo-on-github-actions
description: Coordinates Release Please policy, Moon project selection, source-derived publish metadata, and SHA-pinned GitHub Actions publication. Use when standardizing monorepo release.yml/publish.yml workflows across main and release/* branches without passing computed versions or GitHub release tags between workflows.
---
# Publishing with Release Please and Moonrepo on GitHub Actions

## Delivered metadata boundary

The executable reference assets in `references/pkgs-tools-deployment` define delivered metadata behavior. The [workflow plan](references/release-publish-channel-and-metadata-plan.md) is a proposal, not a description of implemented workflows. Its Moon-ID tag prefixes and `component` field are not delivered. Preserve the executable source-path tag policy when adopting these assets.

Read `contracts.json` for produced and accepted identifiers. Resolve declarations through the public `skill-contracts` validator. Read `references/publish-metadata-v1.json` and `references/publish-metadata-legacy-v1.json` for field meanings and compatibility.

- **Current output:** `resolve-publish-metadata <target> <latest|next> <main|release/*> <positive-run-attempt>` emits `schemaVersion: publish-metadata/v1` and seven source-derived fields.
- **Historical input:** The same seven-field unversioned executable shape is accepted read-only. Missing or conflicting reserved identities and unknown explicit identities fail. There are no upgrades.
- **Extension fields:** Readers ignore unknown non-identity properties. Readers do not rewrite saved JSON. Metadata fields take precedence over environment version overrides.
- **Native formats:** Channel is a native `latest` or `next` scalar, not a separate owned record. GitHub Actions output files, dispatch payloads, Release Please files and Moon query output retain their native formats.

Example output:

```json
{
  "schemaVersion": "publish-metadata/v1",
  "target": "demo",
  "source": "pkg",
  "current_version": "1.2.3",
  "stable_tag": "pkg-v1.2.3",
  "commit_distance": 1,
  "version": "1.3.0-next.1.2",
  "release_tag": "pkg-v1.3.0-next.1.2"
}
```

## Source-derived policy

The resolver selects exactly one publishable Moon target. It reads the Moon source directory and then `package.json`, or Cargo metadata for `Cargo.toml`. It rejects unsupported sources and malformed semantic versions.

The tag prefix is `<source-without-leading-./>-v`. Root source uses `v`. The resolver selects the highest version-sorted reachable stable tag with this prefix. It excludes prerelease tags. Distance is the first-parent commit count since that tag, or the first-parent HEAD history count when no stable tag exists.

- **latest:** Keep the checked-out source version.
- **next on main:** Increment minor, reset patch, and append `-next.<distance>.<run-attempt>`.
- **next on release/*:** Increment patch and append the same suffix.

Use `github.run_attempt`, not `github.run_number`. This adoption does not change release channel, tag, version, or deployment policy.

## Consume before publication

After the workflow verifies and checks out the immutable source, save resolver output to a temporary JSON file. Use an absolute path when Moon changes the working directory. Export that path as native `PUBLISH_METADATA`. Validate all metadata before creating a release or starting publication:

```bash
resolve-publish-metadata "$PUBLISH_TARGET" "$PUBLISH_CHANNEL" "$SOURCE_BRANCH" "$RUN_ATTEMPT" > "$PUBLISH_METADATA"
export-publish-metadata "$PUBLISH_METADATA" "$PUBLISH_TARGET" "$PUBLISH_CHANNEL" >> "$GITHUB_ENV"
```

`export-publish-metadata` emits native `PUBLISH_TARGET`, `PUBLISH_CHANNEL`, `PUBLISH_VERSION`, and `PUBLISH_RELEASE_TAG` lines. It rejects a different target, unsupported channel, inconsistent version/channel/distance, malformed data, and unsafe multiline values before emitting any lines. It does not grant publication authority or verify source reachability. Keep the verified SHA in native `PUBLISH_REF`; never take it from an extension field.

`npm-publish` requires `PUBLISH_METADATA`, `PUBLISH_TARGET`, and `PUBLISH_CHANNEL`. It repeats preflight before any package write or npm call. It checks the authored package version against `current_version`. For `next`, it changes only the package version in the isolated publication checkout. It uses metadata `version`, not a conflicting `PUBLISH_VERSION`. Unknown package properties remain present. For `latest`, it leaves package bytes unchanged. Run it only in a disposable publication checkout with explicit publication authority.

`deploy-github-pages` does not consume this metadata. Its deployment arguments and authority checks stay unchanged.

## Workflow authority

`release.yml` owns branch eligibility, normal versus hotfix Release Please configuration, affected target selection, and channel selection. `releases_created=true` selects `latest`; otherwise select `next`. `prs_created` is reporting only. Dispatch target, channel, immutable source SHA, and source branch. Do not dispatch computed versions or release tags.

`publish.yml` owns trigger normalization, trusted actor checks, source reachability, exact SHA checkout, metadata resolution, GitHub release checks, and Moon publication. Require `main` or `release/*`. For `next`, create or find a prerelease at `PUBLISH_REF`; after a failed concurrent create, check whether the release exists. For `latest`, require the existing Release Please stable release. Run `moon run "${PUBLISH_TARGET}:publish" --force` only after validation. Use `cancel-in-progress: false`.

Release branch roots and hotfix merge-backs to main publish nothing. Later release-branch commits use hotfix policy. Use associated PR head branches for squash/merge ownership, with ancestry as fallback. Release Please must receive the explicit release target branch.

Keep the target-only affected-project matrix sorted. Discover publishable projects through Moon, not package-name guesses. Keep Release Please package keys as source paths. Preserve manifest versions during synchronization. Keep native `npm publish --tag "$PUBLISH_CHANNEL"` syntax.

## Verification

Run `references/pkgs-tools-deployment/resolve-publish-metadata.test` for isolated Git/Moon/package checks. Run `references/pkgs-tools-deployment/publish-metadata.bats` with Bats for current and historical consumption, refused-write byte preservation, and unsafe input checks. These fixtures deny real publication and use no production credentials.

When installing the reference assets in another repository, exercise its actual workflow preflight and Moon tasks with isolated fixtures before enabling publication credentials. The workflow plan remains a separate adoption proposal. It does not prove that workflows exist in this skill.
