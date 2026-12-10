#!/usr/bin/env python3

import csv
import re
import sys
import json

from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent.parent

SOURCE = ROOT / "logs/phase710d29f8e-build.log"
OUTPUT = ROOT / "research/security"

OUTPUT.mkdir(parents=True, exist_ok=True)

if not SOURCE.is_file():
    sys.exit("Missing compiler evidence log")

text = SOURCE.read_text(
    encoding="utf-8",
    errors="replace"
)

text = re.sub(
    r"\x1b\[[0-?]*[ -/]*[@-~]",
    "",
    text
)

pattern = re.compile(
    r"warning\[([^\]]+)\]:\s*([^\n]+)"
)

matches = list(pattern.finditer(text))

if not matches:
    sys.exit("No recognized lint warnings; inspect log manually")

findings = []

for index, match in enumerate(matches, 1):

    end = (
        matches[index].start()
        if index < len(matches)
        else len(text)
    )

    section = text[match.end():end]

    location_match = re.search(
        r"╭▸\s*([^\n]+)",
        section
    )

    location = (
        location_match.group(1).strip()
        if location_match
        else "UNKNOWN"
    )

    findings.append({
        "id": f"SW-{index:03d}",
        "category": match.group(1),
        "description": match.group(2).strip(),
        "location": location,
        "status": "REVIEW_REQUIRED",
        "review_notes": "",
        "evidence": ""
    })

counts = Counter(
    item["category"]
    for item in findings
)

summary = {
    "total_warnings": len(findings),
    "categories": dict(counts),
    "reviewed": 0,
    "pending": len(findings),
    "production_ready": False
}

csv_path = OUTPUT / "solidity-warning-review.csv"

if csv_path.exists():
    sys.exit(
        "Review register already exists; "
        "preserve existing review notes"
    )

with csv_path.open(
    "w",
    newline="",
    encoding="utf-8"
) as file:

    writer = csv.DictWriter(
        file,
        fieldnames=list(findings[0].keys())
    )

    writer.writeheader()
    writer.writerows(findings)

(OUTPUT / "solidity-warning-summary.json").write_text(
    json.dumps(summary, indent=2) + "\n",
    encoding="utf-8"
)

print("===== SOLIDITY WARNING REVIEW =====")

for category, count in counts.most_common():
    print(f"{category:35} {count}")

print("-" * 50)
print("Total warnings:", len(findings))
print("Pending review:", len(findings))
print("Register:", csv_path)
print("Production readiness: NOT ESTABLISHED")
