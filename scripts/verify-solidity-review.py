#!/usr/bin/env python3

import csv
import json
import sys

from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent.parent

REGISTER = (
    ROOT / "research/security/solidity-warning-review.csv"
)

ALLOWED_STATUSES = {
    "REVIEW_REQUIRED",
    "CONFIRMED_ISSUE",
    "FALSE_POSITIVE",
    "INTENTIONAL_WITH_JUSTIFICATION",
    "REMEDIATED_PENDING_TEST",
    "REMEDIATED_VERIFIED"
}

CLOSED_STATUSES = {
    "FALSE_POSITIVE",
    "INTENTIONAL_WITH_JUSTIFICATION",
    "REMEDIATED_VERIFIED"
}

PRIORITIES = {
    "reentrancy-no-eth": "HIGH",
    "incorrect-strict-equality": "HIGH",
    "reentrancy-events": "HIGH",
    "calls-loop": "MEDIUM",
    "block-timestamp": "MEDIUM",
    "require-revert-in-loop": "MEDIUM"
}

if not REGISTER.is_file():
    sys.exit("Missing warning review register")

with REGISTER.open(encoding="utf-8") as file:
    rows = list(csv.DictReader(file))

if not rows:
    sys.exit("Empty warning register")

errors = []
seen = set()
statuses = Counter()
priorities = Counter()
contracts = Counter()

for row in rows:

    finding_id = row.get("id", "").strip()
    category = row.get("category", "").strip()
    location = row.get("location", "").strip()
    status = row.get("status", "").strip()
    notes = row.get("review_notes", "").strip()
    evidence = row.get("evidence", "").strip()

    if not finding_id or finding_id in seen:
        errors.append(
            f"Missing or duplicate ID: {finding_id}"
        )

    seen.add(finding_id)

    if status not in ALLOWED_STATUSES:
        errors.append(
            f"{finding_id}: Invalid status"
        )

    if not location or location == "UNKNOWN":
        errors.append(
            f"{finding_id}: Missing source location"
        )

    if status != "REVIEW_REQUIRED":
        if not notes:
            errors.append(
                f"{finding_id}: Missing review notes"
            )

    if status in CLOSED_STATUSES:
        if not evidence:
            errors.append(
                f"{finding_id}: Missing review evidence"
            )

    statuses[status] += 1

    priorities[
        PRIORITIES.get(category, "UNCLASSIFIED")
    ] += 1

    contract = Path(
        location.split(":")[0]
    ).name

    contracts[contract] += 1

closed = sum(
    statuses[status]
    for status in CLOSED_STATUSES
)

remaining = len(rows) - closed

summary = {
    "total": len(rows),
    "closed": closed,
    "remaining": remaining,
    "statuses": dict(statuses),
    "priorities": dict(priorities),
    "contracts": dict(contracts),
    "validation_errors": errors,
    "review_complete": remaining == 0 and not errors,
    "production_ready": False
}

print("===== SOLIDITY REVIEW STATUS =====")
print("Total findings:", len(rows))
print("Closed findings:", closed)
print("Remaining findings:", remaining)

print("\n===== BY STATUS =====")

for name, count in statuses.items():
    print(f"{name:35} {count}")

print("\n===== BY PRIORITY =====")

for name, count in priorities.items():
    print(f"{name:35} {count}")

print("\n===== BY CONTRACT =====")

for name, count in contracts.most_common():
    print(f"{name:35} {count}")

target = (
    ROOT / "research/security/solidity-review-progress.json"
)

target.write_text(
    json.dumps(summary, indent=2) + "\n",
    encoding="utf-8"
)

if errors:
    print("\n===== VALIDATION ERRORS =====")

    for error in errors:
        print(error)

    sys.exit(1)

print("\nPASS: Review register structure valid")

if remaining:
    print("REVIEW INCOMPLETE")
else:
    print("All recorded findings have dispositions")

print("Production readiness: NOT ESTABLISHED")

if "--require-complete" in sys.argv and remaining:
    sys.exit(2)
