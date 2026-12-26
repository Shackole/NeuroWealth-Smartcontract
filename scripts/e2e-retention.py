"""Inspect interrupted e2e-devnet runs in a dedicated fixture directory."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import time


def candidates(root, now):
    cutoff = now - 7 * 86400
    if not root.exists():
        return []
    return sorted(
        path.name for path in root.iterdir()
        if re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}", path.name)
        and not path.is_symlink() and path.is_dir()
        and path.stat().st_mtime <= cutoff
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("preview", "execute"))
    parser.add_argument("--now", type=int, default=int(time.time()), help="Unix seconds")
    args = parser.parse_args()
    cache = Path(os.getenv("XDG_CACHE_HOME") or Path.home() / ".cache")
    root = Path(os.getenv("E2E_FIXTURE_ROOT") or cache / "neurowealth/e2e-fixtures")
    if not root.is_absolute() or root.is_symlink() or root.resolve() == Path("/"):
        parser.error("Expected a dedicated absolute fixture directory")

    selected = candidates(root, args.now)
    summary = f"Fixture {args.mode} — eligible={len(selected)} (age at least 7 days)"
    print(summary)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as report:
            print(summary, file=report)
    for run_id in selected:
        print(f"candidate={run_id}")
    if args.mode == "execute":
        cleanup = Path(__file__).with_name("e2e-devnet.sh")
        for run_id in selected:
            subprocess.run(
                [cleanup, "--cleanup", run_id], check=True,
                env={**os.environ, "E2E_FIXTURE_ROOT": str(root)},
                stdout=subprocess.DEVNULL,
            )


if __name__ == "__main__":
    main()
