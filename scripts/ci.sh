#!/usr/bin/env bash
# CI of the FML extensions for VS Code (VSCODE-F-3, VSCODE-F-4), run by the Jenkins job openflexo-vscode-3.0 at the root of the
# repository, on a Linux agent with a display (Xvnc). Locally: scripts/ci.sh (no publication without PUBLISH=true).
#
#   OPENFLEXO_VERSION  OpenFlexo version of the server and of the adapter bundles embedded, default 3.0-SNAPSHOT (Artifactory)
#   BUILD_NUMBER       set by Jenkins: the extensions get the version 3.0.<BUILD_NUMBER>; unset, package.json is kept as it is
#   PUBLISH=true       copies the .vsix, the adapter bundles and a SHA256SUMS to the download server
#   FORCE=true         accepts that the folder of the day already exists on the download server (it is overwritten)
#   DRY_RUN=true       with PUBLISH=true: prepares the folder to publish (build/publish/) and sends nothing
#   DOWNLOAD_TARGET    user@host of the download server, default jenkins@openflexo.org (the host of downloads.openflexo.org)
#   DOWNLOAD_ROOT      directory on that server, default ~/downloads/FML-VSCode
set -euo pipefail
cd "$(dirname "$0")/.."

OPENFLEXO_VERSION="${OPENFLEXO_VERSION:-3.0-SNAPSHOT}"
DOWNLOAD_TARGET="${DOWNLOAD_TARGET:-jenkins@openflexo.org}"
DOWNLOAD_ROOT="${DOWNLOAD_ROOT:-~/downloads/FML-VSCode}"

step() { echo; echo "=== $*"; }

step "Tools"
node --version
npm --version

step "Dependencies (npm ci)"
npm ci

step "Unit tests"
mkdir -p build/test-results/test
node --test --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=junit --test-reporter-destination=build/test-results/test/TEST-unit.xml test/*.test.js

step "Server and adapter bundles from Artifactory ($OPENFLEXO_VERSION)"
node scripts/prepare.js --version "$OPENFLEXO_VERSION"

step "All the adapters together on the server"
# A Java or a server that hangs must not block the job; the test itself gives up after 2 minutes
node test/adapters/run.js

if [ -n "${BUILD_NUMBER:-}" ]; then
  export VERSION="3.0.${BUILD_NUMBER}"
  step "Version $VERSION"
  # Set in the package.json of every extension for the build only, put back when the script ends (the repository keeps 3.0.0)
  manifests=(package.json adapters/*/package.json)
  mkdir -p build/version-backup
  for file in "${manifests[@]}"; do mkdir -p "build/version-backup/$(dirname "$file")"; cp "$file" "build/version-backup/$file"; done
  trap 'for file in "${manifests[@]}"; do cp "build/version-backup/$file" "$file"; done' EXIT
  # With node -e, the first argument is process.argv[1]
  node -e '
    const fs = require("fs");
    for (const file of process.argv.slice(1)) {
      const json = JSON.parse(fs.readFileSync(file, "utf8"));
      json.version = process.env.VERSION;
      fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
    }' "${manifests[@]}"
fi

step "Packaging"
rm -f ./*.vsix
# Pre-release while the embedded server is a snapshot of OpenFlexo (VSCODE-F-4): the flag goes away with the snapshot
prerelease=()
if node -p 'require("./server/fml-lsp/fml-lsp.json").openflexoVersion' | grep -q -- '-SNAPSHOT$'; then
  prerelease=(--pre-release)
  echo "Packaged as pre-release (the server is a snapshot)"
fi
npx vsce package ${prerelease[@]+"${prerelease[@]}"}
node scripts/package-adapters.js ${prerelease[@]+"${prerelease[@]}"}
ls -l ./*.vsix

step "End-to-end test"
# A VS Code that hangs under Xvnc must not block the job (its builds do not run concurrently): 15 minutes at most
if command -v timeout > /dev/null; then
  timeout --kill-after=30 900 node test/e2e/run.js
else
  node test/e2e/run.js
fi

if [ "${PUBLISH:-false}" = "true" ]; then
  step "Publication to $DOWNLOAD_TARGET:$DOWNLOAD_ROOT"
  remote_version="$(node -p 'require("./server/fml-lsp/fml-lsp.json").openflexoVersion')"
  date_dir="$(date +%Y-%m-%d)"
  stage="build/publish/$date_dir"
  rm -rf build/publish
  mkdir -p "$stage"
  # The .vsix, and the adapter bundles exactly as Artifactory has them (kept by prepare.js), for the editors other than VS Code
  cp ./*.vsix build/lsp-bundles/*.zip "$stage/"
  # Written outside the folder, then moved in, so that SHA256SUMS does not list itself
  ( cd "$stage" && { sha256sum -- * 2>/dev/null || shasum -a 256 -- * ; } > ../SHA256SUMS ) && mv build/publish/SHA256SUMS "$stage/"
  dest="$DOWNLOAD_ROOT/$remote_version"
  if [ "${DRY_RUN:-false}" = "true" ]; then
    echo "Dry run: nothing sent. Would copy $stage to $DOWNLOAD_TARGET:$dest/$date_dir:"
    ls -l "$stage"
    exit 0
  fi
  ssh_opts="-o BatchMode=yes -o StrictHostKeyChecking=accept-new"
  if ssh $ssh_opts "$DOWNLOAD_TARGET" "test -e $dest/$date_dir"; then
    [ "${FORCE:-false}" = "true" ] || { echo "$dest/$date_dir already exists on the server (FORCE=true to overwrite)"; exit 1; }
    # Replaced, not merged: the .vsix of an earlier build of the day (another version) must not stay next to SHA256SUMS
    ssh $ssh_opts "$DOWNLOAD_TARGET" "rm -rf $dest/$date_dir"
  fi
  ssh $ssh_opts "$DOWNLOAD_TARGET" "mkdir -p $dest"
  scp $ssh_opts -r "$stage" "$DOWNLOAD_TARGET:$dest/"
  echo "Published in $DOWNLOAD_TARGET:$dest/$date_dir"
fi
