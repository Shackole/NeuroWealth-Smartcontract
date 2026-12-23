#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$RUNNER_TEMP/cdx-bin"
cd "$RUNNER_TEMP/cdx-bin"
curl -fsSL https://github.com/CycloneDX/cyclonedx-cli/releases/download/v0.33.1/cyclonedx-linux-x64 -o cyclonedx
echo 'bfc8b2538da86fe239bc53658bbb63c1c8c510a293c1e6891aa5bea5d3c58746  cyclonedx' | sha256sum -c -
chmod +x cyclonedx
echo "$RUNNER_TEMP/cdx-bin" >> "$GITHUB_PATH"
