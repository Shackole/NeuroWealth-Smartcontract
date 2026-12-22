"""Keep scanner diagnostics private and publish only bounded classifications."""
import json
import os
import subprocess
import sys


def classify(kind, code, report):
    if not isinstance(report, dict) or "error" in report:
        return "unavailable", "unknown", 2
    if kind == "npm":
        counts = report["metadata"]["vulnerabilities"]
        levels = [counts[key] for key in ("info", "low", "moderate", "high", "critical")]
        if (report["auditReportVersion"] != 2
                or not isinstance(report["vulnerabilities"], dict)
                or any(type(n) is not int or n < 0 for n in levels)
                or counts["total"] != sum(levels)
                or len(report["vulnerabilities"]) != sum(levels)):
            return "unverified", "unknown", 2
        blocked = sum(levels[-2:])
        total = sum(levels)
    else:
        findings = report["vulnerabilities"]
        total = findings["count"]
        if (type(total) is not int or not isinstance(findings["list"], list)
                or total != len(findings["list"]) or findings["found"] is not bool(total)):
            return "unverified", "unknown", 2
        blocked = total  # Preserve cargo-audit's default deny policy.
    policy = f"{total} findings, {blocked} blocking"
    if code != int(bool(blocked)):
        return "scanner exit mismatch", policy, 2
    return "available", policy, code


def scan(kind):
    command = (["npm", "audit", "--json", "--audit-level=high"] if kind == "npm"
               else ["cargo", "audit", "--json"])
    try:
        result = subprocess.run(command, capture_output=True, timeout=300)
        report = json.loads(result.stdout)
    except (OSError, subprocess.TimeoutExpired):
        return "scanner unavailable", "unknown", 2
    except ValueError:
        return "feed or scanner unavailable", "unknown", 2
    try:
        return classify(kind, result.returncode, report)
    except (KeyError, TypeError):
        return "unverified", "unknown", 2


if __name__ == "__main__":
    scanner = sys.argv[1]
    feed, policy, status = scan(scanner)
    line = f"{scanner} — Feed: {feed} | Policy: {policy} | Exit: {status}"
    print(line)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
            print(line, file=summary)
    sys.exit(status)
