# Release Software Inventories

`.github/workflows/release-sbom.yml` runs for a published GitHub release and
checks out the exact tagged commit. It generates CycloneDX JSON inventories
from the repository dependency manifests/lockfiles and from the built agent
and monitoring runtime images. The release asset and immutable workflow
artifact names include the release commit SHA. The workflow uses public package
registries and does not require registry credentials.

The Node service lockfiles are committed beside their manifests; Rust workspace
dependencies are captured by `neurowealth-vault/Cargo.lock`. When dependency
manifests change, regenerate and commit their lockfiles before publishing a
release. Never publish a release SBOM from an untagged or uncommitted working
tree.

See [`RELEASE_PROVENANCE.md`](RELEASE_PROVENANCE.md) for deployment artifact
hashes, revision references, and rollback limits.

## Ownership and fixture

The source scan replaces the separate Rust and Node XML scans. Its scope includes
the vault Cargo lockfile and npm lockfiles under agent, frontend, whatsapp and
packages/monitoring. The agent and monitoring image scans cover installed runtime
packages. Each Anchore step attaches its own SHA-qualified JSON release asset.
Only the final archive step uploads the three files as one 90-day Actions artifact.

With PyYAML installed, run `python3 scripts/release-sbom-fixture.py` from the
repository root. The fixture expands a synthetic published release with a
40-character SHA of repeated "a" characters. Expected output has one row each
for agent, monitoring and source with `generated=1 release=1 archive=1`.
This checks workflow configuration and lockfile presence offline. Actual package
discovery and delivery require a release run.
