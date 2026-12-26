"""Update a successful backup beacon with up to seven compressed byte counts."""
import json
import os
from pathlib import Path
from statistics import median
import sys

previous, output, size = sys.argv[1:]
size = int(size)
history = []
try:
    old = json.loads(Path(previous).read_text())
    if isinstance(old, dict) and old.get("status") == "ok":
        values = old.get("compressed_bytes_history", [])
        if isinstance(values, list):
            history = [n for n in values if type(n) is int and n > 0][-7:]
except (OSError, ValueError):
    print("No readable previous backup beacon")

try:
    percent = int(os.environ.get("BACKUP_MIN_PERCENT", "50"))
    if not 1 <= percent <= 100:
        raise ValueError
except ValueError:
    print("::warning::Invalid BACKUP_MIN_PERCENT, using 50")
    percent = 50

message = f"Compressed backup {size} bytes. "
if len(history) < 3:
    message += f"Insufficient history ({len(history)}/3 successful backups)."
else:
    baseline = median(history)
    message += f"Median {baseline} bytes over {len(history)} backups. Minimum {percent}%."
    if size * 100 < baseline * percent:
        message = "::warning::Small backup retained. " + message
print(message)
if os.getenv("GITHUB_STEP_SUMMARY"):
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print(message.replace("::warning::", "**Warning** "), file=summary)

beacon = Path(output)
data = json.loads(beacon.read_text())
data["compressed_bytes"] = size
data["compressed_bytes_history"] = (history + [size])[-7:]
beacon.write_text(json.dumps(data, indent=2) + "\n")
