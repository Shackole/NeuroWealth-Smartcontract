"""Report LCOV line hits on the new side of a zero-context Git diff."""
import ast
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path


def additions(diff):
    changed = defaultdict(set)
    path = None
    for line in diff.splitlines():
        if line.startswith("diff --git "):
            path = None
        elif path is None and line.startswith("+++ "):
            name = line[4:].rstrip("\t")
            if name.startswith('"'):
                name = ast.literal_eval(name)
            path = name.removeprefix("b/")
        elif path and line.startswith("@@ "):
            match = re.match(r"@@ -[0-9,]+ \+(\d+)(?:,(\d+))? @@", line)
            start, count = match.groups()
            changed[path].update(range(int(start), int(start) + int(count or 1)))
    return changed


def measure(workspace, report, changed):
    hits = {}
    if not report.is_file():
        return hits
    lines = set()
    with report.open(encoding="utf-8") as source:
        for record in source:
            if record.startswith("SF:"):
                file = Path(record[3:].rstrip("\r\n"))
                if not file.is_absolute() and workspace not in file.parents:
                    file = workspace / file
                lines = set()
                try:
                    file = file.resolve().relative_to(Path.cwd())
                except ValueError:
                    continue
                if workspace in file.parents:
                    lines = changed.get(str(file), set())
            elif lines and record.startswith("DA:"):
                number, count, *_ = record[3:].split(",")
                key = (file, int(number))
                if key[1] in lines:
                    hits[key] = hits.get(key, False) or int(count) > 0
    return hits


workspace, report, base = sys.argv[1:]
# Compare the checked-out PR merge tree to its base so line numbers match LCOV.
diff = subprocess.check_output([
    "git", "-c", "core.quotePath=false", "diff", "--find-renames",
    "--no-color", "--no-ext-diff", "--unified=0", base, "HEAD", "--",
], encoding="utf-8", errors="replace")
hits = measure(Path(workspace), Path(report), additions(diff))
print("## Changed-line coverage\n")
print("| Workspace | Covered / executable additions | Coverage |")
print("| --- | ---: | ---: |")
if hits:
    covered = sum(hits.values())
    print(f"| {workspace} | {covered} / {len(hits)} | {covered / len(hits):.1%} |")
else:
    reason = "no measurable additions" if Path(report).is_file() else "missing LCOV report"
    print(f"| {workspace} | — | Unavailable ({reason}) |")
