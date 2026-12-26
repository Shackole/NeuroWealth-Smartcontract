"""Emit only trusted table names and [snapshot, restored] count pairs."""
import json
from pathlib import Path
import sys


def read_counts(filename):
    counts = json.loads(Path(filename).read_text())
    if not isinstance(counts, dict) or not counts:
        sys.exit("Invalid count file")
    for value in counts.values():
        if value is not None and (type(value) is not int or value < 0):
            sys.exit("Invalid count value")
    return counts


expected, actual = map(read_counts, sys.argv[1:])
if expected.keys() != actual.keys():
    sys.exit("Snapshot table set differs from the maintained list")
print(json.dumps({key: [expected[key], value] for key, value in actual.items()}))
if None in actual.values() or actual != expected:
    sys.exit("Missing critical table or count mismatch")
