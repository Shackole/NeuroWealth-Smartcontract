"""Measure end-to-end Loki write to search latency without logging payloads."""
import json
import os
import subprocess
import sys
import time
import uuid
from urllib.parse import urlencode


def request(path, remaining, body=None):
    command = ["curl", "--silent", "--fail", "--max-time", str(min(10, remaining)),
               "--header", "Authorization: Bearer " + os.environ["LOKI_TOKEN"]]
    if body:
        command += ["--header", "Content-Type: application/json", "--data", json.dumps(body)]
    command.append(os.environ["LOKI_URL"].rstrip("/") + "/loki/api/v1/" + path)
    raw = subprocess.run(command, timeout=remaining, capture_output=True, check=True).stdout
    if body is None:
        response = json.loads(raw)
        if response["status"] != "success" or response["data"]["resultType"] != "streams":
            raise ValueError
        return response["data"]["result"]


def measure(limit=120):
    marker = "nw-probe-" + uuid.uuid4().hex
    stamp = str(time.time_ns())
    start = time.monotonic()
    deadline = start + limit
    payload = {"streams": [{"stream": {"job": "nw-probe"}, "values": [[stamp, marker]]}]}
    try:
        request("push", limit, payload)
        while (remaining := deadline - time.monotonic()) > 0:
            query = urlencode({"query": '{job="nw-probe"} |= "' + marker + '"',
                               "start": stamp, "end": str(time.time_ns())})
            streams = request("query_range?" + query, remaining)
            found = any(line == marker for stream in streams for _, line in stream["values"])
            now = time.monotonic()
            if now >= deadline:
                break
            if found:
                return 0, f"Marker searchable after {now - start:.2f}s"
            time.sleep(min(5, deadline - now))
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return 2, "Transport or Loki API failure"
    return 1, f"Ingestion timeout after {limit}s"


if __name__ == "__main__":
    if not os.getenv("LOKI_URL", "").startswith("https://") or not os.getenv("LOKI_TOKEN"):
        sys.exit("Configure HTTPS LOKI_URL and LOKI_TOKEN")
    code, message = measure()
    print(message)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
            print(message, file=summary)
    sys.exit(code)
