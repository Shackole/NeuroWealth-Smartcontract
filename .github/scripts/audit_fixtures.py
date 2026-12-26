"""Run python3 .github/scripts/audit_fixtures.py from the repository root."""
from unittest.mock import patch
from subprocess import CompletedProcess
import json
from audit_result import scan

for level, code, expected in [("low", 0, 0), ("high", 1, 1), ("critical", 0, 2)]:
    counts = dict(info=0, low=0, moderate=0, high=0, critical=0, total=1)
    counts[level] = 1
    report = dict(auditReportVersion=2, metadata=dict(vulnerabilities=counts),
                  vulnerabilities={"fixture": {"severity": level}})
    with patch("subprocess.run", return_value=CompletedProcess([], code, json.dumps(report))):
        assert scan("npm")[-1] == expected

for kind in ("cargo", "npm"):
    for data in (b'', b'{"error":{"code":"503"}}', b'{}'):
        with patch("subprocess.run", return_value=CompletedProcess([], 1, data)):
            assert scan(kind)[1:] == ("unknown", 2)

for count in (0, 1):
    data = dict(vulnerabilities=dict(count=count, found=bool(count), list=[{}]*count))
    with patch("subprocess.run", return_value=CompletedProcess([], count, json.dumps(data))):
        assert scan("cargo") == ("available", f"{count} findings, {count} blocking", count)
