"""Compare checked-in and generated contract function entries."""
import json
import re
import sys


def functions(path):
    with open(path, encoding="utf-8") as source:
        return {entry["name"]: entry for entry in json.load(source)["functions"]}


before, after = map(functions, sys.argv[1:])
print("## Contract function changes\n")
for label, names in [
    ("Added", after.keys() - before.keys()),
    ("Removed", before.keys() - after.keys()),
    ("Modified", {name for name in before.keys() & after.keys()
                  if before[name] != after[name]}),
]:
    rendered = [f"`{re.sub('[^a-zA-Z0-9_]', '?', name)}`" for name in sorted(names)]
    print(f"- **{label}** ({len(names)}) " + (", ".join(rendered) or "None"))
