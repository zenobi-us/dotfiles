#!/usr/bin/env bats
# Runs the real preflight and npm wrapper with disposable packages and a network-free npm.
setup() {
  export HOME="$BATS_TEST_TMPDIR/home"
  mkdir -p "$HOME" "$BATS_TEST_TMPDIR/bin" "$BATS_TEST_TMPDIR/pkg"
  unset GH_TOKEN GITHUB_TOKEN NODE_AUTH_TOKEN NPM_TOKEN
  export PUBLISH_TARGET=demo PUBLISH_CHANNEL=next
  export PUBLISH_METADATA="$BATS_TEST_TMPDIR/metadata.json"
  export CALLS="$BATS_TEST_TMPDIR/calls"
  scripts="$BATS_TEST_DIRNAME"
  export PATH="$BATS_TEST_TMPDIR/bin:$PATH"
  cat > "$BATS_TEST_TMPDIR/bin/npm" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
[[ "$*" == "publish --access public --tag next" || "$*" == "publish --access public --tag latest" ]] || exit 90
printf '%s\n' "$*" >> "$CALLS"
EOF
  chmod +x "$BATS_TEST_TMPDIR/bin/npm"
  # Captured seven-field historical resolver shape; no component or channel envelope.
  cat > "$PUBLISH_METADATA" <<'EOF'
{"target":"demo","source":"pkg","current_version":"1.2.3","stable_tag":"pkg-v1.2.3","commit_distance":1,"version":"1.3.0-next.1.2","release_tag":"pkg-v1.3.0-next.1.2","authored":{"keep":true}}
EOF
  printf '%s\n' '{"name":"demo","version":"1.2.3","authored":{"keep":true}}' > "$BATS_TEST_TMPDIR/pkg/package.json"
  cd "$BATS_TEST_TMPDIR/pkg"
}

current() {
  jq '. + {schemaVersion:"publish-metadata/v1"}' "$PUBLISH_METADATA" > "$BATS_TEST_TMPDIR/current"
  mv "$BATS_TEST_TMPDIR/current" "$PUBLISH_METADATA"
}

refused_unchanged() {
  cp package.json "$BATS_TEST_TMPDIR/package.before"
  cp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/metadata.before"
  run "$scripts/npm-publish"
  [ "$status" -ne 0 ]
  cmp package.json "$BATS_TEST_TMPDIR/package.before"
  cmp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/metadata.before"
  [ ! -e "$CALLS" ]
}

@test "current metadata publishes source-derived next version and preserves authored fields" {
  current
  export PUBLISH_VERSION=99.99.99
  cp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/metadata.before"
  run "$scripts/npm-publish"
  [ "$status" -eq 0 ]
  jq -e '.version == "1.3.0-next.1.2" and .authored.keep == true' package.json
  [ "$(cat "$CALLS")" = 'publish --access public --tag next' ]
  cmp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/metadata.before"
}

@test "historical metadata is consumed without rewriting saved bytes" {
  cp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/metadata.before"
  run "$scripts/export-publish-metadata" "$PUBLISH_METADATA" demo next
  [ "$status" -eq 0 ]
  [ "$output" = $'PUBLISH_TARGET=demo\nPUBLISH_CHANNEL=next\nPUBLISH_VERSION=1.3.0-next.1.2\nPUBLISH_RELEASE_TAG=pkg-v1.3.0-next.1.2' ]
  run "$scripts/npm-publish"
  [ "$status" -eq 0 ]
  jq -e '.version == "1.3.0-next.1.2"' package.json
  cmp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/metadata.before"
}

@test "latest consumption leaves authored package bytes unchanged" {
  jq '.version = .current_version | .release_tag = "pkg-v1.2.3"' "$PUBLISH_METADATA" > "$BATS_TEST_TMPDIR/latest"
  mv "$BATS_TEST_TMPDIR/latest" "$PUBLISH_METADATA"
  current
  export PUBLISH_CHANNEL=latest
  cp package.json "$BATS_TEST_TMPDIR/package.before"
  run "$scripts/npm-publish"
  [ "$status" -eq 0 ]
  cmp package.json "$BATS_TEST_TMPDIR/package.before"
  [ "$(cat "$CALLS")" = 'publish --access public --tag latest' ]
}

@test "unknown and conflicting explicit identities never fall back to legacy" {
  for patch in '{"schemaVersion":"publish-metadata/v99"}' '{"schemaVersion":null}' '{"schema":null}' '{"schema_version":"publish-metadata/v1"}' '{"schemaVersion":"publish-metadata/v1","contract":"other/v1"}'; do
    jq --argjson patch "$patch" '. + $patch' "$PUBLISH_METADATA" > "$BATS_TEST_TMPDIR/invalid"
    mv "$BATS_TEST_TMPDIR/invalid" "$PUBLISH_METADATA"
    refused_unchanged
  done
}

@test "unsafe output text emits no native environment lines and cannot publish" {
  jq '.target = "demo\nGH_TOKEN=unsafe"' "$PUBLISH_METADATA" > "$BATS_TEST_TMPDIR/invalid"
  mv "$BATS_TEST_TMPDIR/invalid" "$PUBLISH_METADATA"
  run bash -c '"$1/export-publish-metadata" "$PUBLISH_METADATA" demo next > "$2"' _ "$scripts" "$BATS_TEST_TMPDIR/native"
  [ "$status" -ne 0 ]
  [ ! -s "$BATS_TEST_TMPDIR/native" ]
  refused_unchanged
}

@test "malformed records and unsupported interpretations refuse before package writes" {
  cp "$PUBLISH_METADATA" "$BATS_TEST_TMPDIR/original"
  for filter in 'del(.stable_tag)' '.commit_distance = -1' '.version = "1.3.0-next.01.2"' '.release_tag = "demo-v1.3.0-next.1.2"' '.version = "1.3.0-next.2.2" | .release_tag = "pkg-v1.3.0-next.2.2"' '.target = "other"' '.current_version = "2.0.0"'; do
    jq "$filter" "$BATS_TEST_TMPDIR/original" > "$PUBLISH_METADATA"
    refused_unchanged
  done
  jq '.stable_tag += "\n"' "$BATS_TEST_TMPDIR/original" > "$PUBLISH_METADATA"
  refused_unchanged
  printf '{invalid' > "$PUBLISH_METADATA"
  refused_unchanged
  cat "$BATS_TEST_TMPDIR/original" "$BATS_TEST_TMPDIR/original" > "$PUBLISH_METADATA"
  refused_unchanged
}

@test "unsupported channel and missing metadata do not publish" {
  export PUBLISH_CHANNEL=beta
  refused_unchanged
  unset PUBLISH_METADATA
  run "$scripts/npm-publish"
  [ "$status" -ne 0 ]
  [ ! -e "$CALLS" ]
}
