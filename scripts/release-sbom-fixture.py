"""Expand a synthetic published release without Docker, credentials or uploads."""
from collections import Counter
from fnmatch import fnmatch
from pathlib import Path

import yaml

sha = "a" * 40
expected = {
    ".": f"sbom-source-{sha}.cdx.json",
    f"neurowealth-agent:{sha}": f"sbom-agent-{sha}.cdx.json",
    f"neurowealth-monitoring:{sha}": f"sbom-monitoring-{sha}.cdx.json",
}
for lock in ["neurowealth-vault/Cargo.lock", *[
    f"{service}/package-lock.json"
    for service in ("agent", "frontend", "whatsapp", "packages/monitoring")
]]:
    assert Path(lock).is_file(), lock

generated, assets, archives = [], [], []
for path in Path(".github/workflows").glob("*.y*ml"):
    raw = path.read_text()
    if "sbom" not in raw.lower():
        continue
    workflow = yaml.load(raw.replace("${{ github.sha }}", sha)
                         .replace("${{ runner.temp }}", "/fixture"), Loader=yaml.BaseLoader)
    release = workflow.get("on", {}).get("release")
    if release is None or "published" not in release.get("types", ["published"]):
        continue
    for job in workflow["jobs"].values():
        for step in job.get("steps", []):
            action = step.get("uses", "").split("@")[0]
            inputs = step.get("with", {})
            if action == "anchore/sbom-action":
                target = inputs.get("image", inputs.get("path"))
                name = expected[target]
                assert inputs["format"] == "cyclonedx-json"
                assert inputs["output-file"] == f"/fixture/{name}"
                assert inputs["upload-artifact"] == "false"
                generated.append(name)
                if inputs["upload-release-assets"] == "true":
                    assets.append(inputs["artifact-name"])
            elif action == "actions/upload-artifact" and "sbom" in inputs["name"]:
                archives.append(inputs["path"])
            else:
                assert "sbom" not in step.get("run", "").lower(), path
                assert "sbom" not in inputs.get("files", "").lower(), path

assert Counter(generated) == Counter(assets) == Counter(expected.values())
assert len(archives) == 1
for name in sorted(generated):
    assert fnmatch(f"/fixture/{name}", archives[0])
    print(name, "generated=1 release=1 archive=1")
