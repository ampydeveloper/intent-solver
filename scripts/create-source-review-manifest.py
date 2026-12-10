#!/usr/bin/env python3

import csv
import json
import hashlib
import subprocess

from pathlib import Path
from collections import Counter
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent.parent

REGISTER = (
    ROOT / "research/security/solidity-warning-review.csv"
)

OUTPUT = (
    ROOT / "research/security/source-review"
)

OUTPUT.mkdir(parents=True, exist_ok=True)


def git(*args):
    return subprocess.check_output(
        ["git", *args],
        cwd=ROOT,
        text=True
    ).strip()


def file_hash(path):
    return hashlib.sha256(
        path.read_bytes()
    ).hexdigest()


def inventory(prefix, suffix):
    files = git(
        "ls-files",
        "--",
        prefix
    ).splitlines()

    result = []

    for name in sorted(files):

        if not name.endswith(suffix):
            continue

        path = ROOT / name

        if not path.is_file():
            raise RuntimeError(
                f"Missing tracked file: {name}"
            )

        result.append({
            "path": name,
            "sha256": file_hash(path),
            "lines": len(
                path.read_bytes().splitlines()
            )
        })

    return result


def main():

    if not REGISTER.is_file():
        raise RuntimeError(
            "Missing warning review register"
        )

    with REGISTER.open(
        encoding="utf-8"
    ) as file:
        rows = list(csv.DictReader(file))

    if len(rows) != 47:
        raise RuntimeError(
            "Unexpected warning count"
        )

    sources = inventory(
        "contracts/src",
        ".sol"
    )

    tests = inventory(
        "contracts/test",
        ".t.sol"
    )

    source_paths = {
        item["path"]
        for item in sources
    }

    warnings = Counter()

    for row in rows:

        name = row["location"].split(":")[0].strip()

        if name.startswith("src/"):
            name = "contracts/" + name

        if name not in source_paths:
            raise RuntimeError(
                f"Unresolved source location: {name}"
            )

        warnings[name] += 1

    for item in sources:

        item["warning_count"] = warnings[
            item["path"]
        ]

        item["review_status"] = (
            "REVIEW_REQUIRED"
            if item["warning_count"]
            else "NO_RECORDED_WARNING"
        )

    manifest = {
        "phase": "7A.10D.29F.9B.4",
        "created_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "commit": git("rev-parse", "HEAD"),
        "branch": git("branch", "--show-current"),
        "working_tree": git("status", "--short"),
        "simulation_only": True,
        "production_ready": False,
        "source_count": len(sources),
        "test_file_count": len(tests),
        "warning_count": len(rows),
        "warning_contract_count": len(warnings),
        "register_sha256": file_hash(REGISTER),
        "sources": sources,
        "tests": tests
    }

    target = OUTPUT / "source-manifest.json"

    target.write_text(
        json.dumps(manifest, indent=2) + "\n",
        encoding="utf-8"
    )

    print("===== SOURCE REVIEW MANIFEST =====")
    print("Commit:", manifest["commit"])
    print("Branch:", manifest["branch"])
    print("Source files:", len(sources))
    print("Test files:", len(tests))
    print("Warning contracts:", len(warnings))
    print("Total warnings:", len(rows))

    print("\n===== WARNING COVERAGE =====")

    for name, count in warnings.most_common():
        print(f"{name:45} {count}")

    print("\nManifest:", target)
    print("PASS: Source inventory generated")
    print("Individual review: REQUIRED")
    print("Production readiness: NOT ESTABLISHED")


if __name__ == "__main__":
    main()
