"""Compare independent generator runs, leaving the normal output for drift checks."""
import difflib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def canonical(spec):
    # JSON object order is incidental. Arrays encode ABI order.
    return json.dumps(spec, sort_keys=True, indent=2).splitlines(keepends=True)


def generate(directory):
    src = Path("neurowealth-vault/contracts/vault/src")
    (directory / src).mkdir(parents=True)
    for filename in ("lib.rs", "topics.rs"):
        shutil.copyfile(ROOT / src / filename, directory / src / filename)
    subprocess.run([sys.executable, ROOT / "scripts/generate-spec.py"],
                   cwd=directory, check=True)
    return directory / "contract-spec.json"


def main():
    params = [{"name": "owner"}, {"name": "amount"}]
    fixture = canonical({"name": "deposit", "params": params})
    if fixture != canonical({"params": params, "name": "deposit"}):
        sys.exit("Object key ordering affected spec comparison")
    if fixture == canonical({"params": params[::-1], "name": "deposit"}):
        sys.exit("Spec comparison missed reordered parameters")

    with tempfile.TemporaryDirectory() as tmp:
        outputs = [generate(Path(tmp) / name) for name in ("first", "second")]
        first, second = [canonical(json.loads(path.read_text())) for path in outputs]
        if first != second:
            sys.stderr.writelines(difflib.unified_diff(first, second, "first", "second"))
            sys.exit("Contract spec generation was not reproducible")
        shutil.copyfile(outputs[0], ROOT / "contract-spec.json")
    print("Independent specs match and parameter order is significant")


if __name__ == "__main__":
    main()
