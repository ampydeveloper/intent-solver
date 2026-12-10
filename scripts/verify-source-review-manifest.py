#!/usr/bin/env python3

import json
import hashlib
import sys

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

MANIFEST = (
    ROOT /
    "research/security/source-review/source-manifest.json"
)

if not MANIFEST.is_file():
    sys.exit("Missing source manifest")

data = json.loads(
    MANIFEST.read_text(encoding="utf-8")
)

errors = []

sources = data["sources"]
tests = data["tests"]

if len(sources) != data["source_count"]:
    errors.append("Source count mismatch")

if len(tests) != data["test_file_count"]:
    errors.append("Test count mismatch")

if sum(
    item["warning_count"]
    for item in sources
) != data["warning_count"]:
    errors.append("Warning count mismatch")

seen = set()

for item in sources + tests:

    name = item["path"]

    if name in seen:
        errors.append(f"Duplicate file: {name}")

    seen.add(name)

    path = (ROOT / name).resolve()

    if not path.is_relative_to(ROOT):
        errors.append(f"Invalid path: {name}")
        continue

    if not path.is_file():
        errors.append(f"Missing file: {name}")
        continue

    actual = hashlib.sha256(
        path.read_bytes()
    ).hexdigest()

    if actual != item["sha256"]:
        errors.append(f"Hash mismatch: {name}")

register = (
    ROOT / "research/security/solidity-warning-review.csv"
)

if not register.is_file():
    errors.append("Missing warning register")
else:
    actual = hashlib.sha256(
        register.read_bytes()
    ).hexdigest()

    if actual != data["register_sha256"]:
        errors.append("Warning register hash mismatch")

if data.get("simulation_only") is not True:
    errors.append("Invalid simulation policy")

if data.get("production_ready") is not False:
    errors.append("Invalid readiness declaration")

print("===== MANIFEST INTEGRITY =====")
print("Source files:", len(sources))
print("Test files:", len(tests))
print("Total files:", len(sources) + len(tests))
print("Errors:", len(errors))

if errors:
    for error in errors:
        print("FAIL:", error)

    sys.exit(1)

print("PASS: All recorded file hashes match")
print("Production readiness: NOT ESTABLISHED")
