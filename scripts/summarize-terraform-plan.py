#!/usr/bin/env python3
import json
import sys


def main() -> int:
    try:
        plan = json.load(sys.stdin)
    except json.JSONDecodeError as error:
        print(f"Invalid Terraform plan JSON: {error}", file=sys.stderr)
        return 1

    counts = {"create": 0, "update": 0, "delete": 0, "replacement": 0}
    for resource in plan.get("resource_changes") or []:
        actions = resource.get("change", {}).get("actions")
        if actions in (["no-op"], ["read"]):
            continue
        if actions == ["create"]:
            counts["create"] += 1
        elif actions == ["update"]:
            counts["update"] += 1
        elif actions == ["delete"]:
            counts["delete"] += 1
        elif actions in (["delete", "create"], ["create", "delete"]):
            counts["replacement"] += 1
        else:
            address = resource.get("address", "<unknown>")
            print(f"Unsupported Terraform actions for {address}: {actions}", file=sys.stderr)
            return 1

    total = sum(counts.values())
    print("## Terraform Plan Summary")
    print()
    print("| Action | Resources |")
    print("| --- | ---: |")
    print(f"| Create | {counts['create']} |")
    print(f"| Update | {counts['update']} |")
    print(f"| Delete | {counts['delete']} |")
    print(f"| Replacement | {counts['replacement']} |")
    print(f"| Total changes | {total} |")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
