import json
import sys

from pathlib import Path
from decimal import Decimal
from collections import defaultdict

MODE = sys.argv[1] if len(sys.argv) > 1 else "pilot"

if MODE not in ("pilot", "full"):
    raise SystemExit("Invalid report mode")

UNIT = Decimal(1000000)

def usdc(value):
    if value is None:
        return None
    return str(Decimal(value) / UNIT)

for block in [66961043, 66959199]:

    files = sorted(
        Path("data/phase710d").glob(
            f"capital-{MODE}-{block}-*.json"
        )
    )

    if not files:
        print(f"Missing capital report: {block}")
        continue

    data = json.loads(files[-1].read_text())

    s = data["summary"]

    groups = defaultdict(list)

    for item in data["results"]:

        r = item["result"]

        groups[int(r["amountIn"])].append(r)

    capital_summary = []

    for amount, rows in sorted(groups.items()):

        quoted = [
            r for r in rows
            if r["status"] == "quoted"
        ]

        gross = [
            int(r["gross"])
            for r in quoted
        ]

        capital_summary.append({

            "capitalUSDC": usdc(amount),

            "evaluations": len(rows),

            "quoted": len(quoted),

            "qualityRejected": sum(
                r["status"] == "quality_rejected"
                for r in rows
            ),

            "noQuote": sum(
                r["status"] == "no_quote"
                for r in rows
            ),

            "positiveGross": sum(
                x > 0 for x in gross
            ),

            "bestGrossUSDC": usdc(
                max(gross) if gross else None
            )

        })

    print(json.dumps({

        "block": block,

        "file": str(files[-1]),

        "mode": MODE,

        "structuralRoutes":
            s["structuralRoutes"],

        "coarsePlanned":
            s["coarsePlanned"],

        "coarseCompleted":
            s["coarseCompleted"],

        "coarseComplete":
            s["coarseComplete"],

        "refinementCompleted":
            s["refinementCompleted"],

        "selectedRoutes":
            s["selectedRoutes"],

        "processed": s["processed"],

        "quoted": s["quoted"],

        "qualityRejected":
            s["qualityRejected"],

        "noQuote": s["noQuote"],

        "positiveGross":
            s["positiveGross"],

        "positiveBeforeFees":
            s["positiveBeforeFees"],

        "bestGrossUSDC":
            usdc(s["bestGross"]),

        "errors": s["errors"],

        "budget": s["budget"],

        "cache": s["cache"],

        "quoteFailures":
            s["quoteFailures"],

        "capitalSummary":
            capital_summary,

        "verifiedProfit": False

    }, indent=2))

    print("\nTOP CAPITAL EFFICIENCY RESULTS")

    for c in data["rankings"]["efficiency"][:10]:

        a = c["accounting"]

        print(json.dumps({

            "routeId": c["routeId"],

            "inputUSDC":
                usdc(a["input"]),

            "outputUSDC":
                usdc(a["output"]),

            "grossUSDC":
                usdc(a["gross"]),

            "grossPercent":
                str(
                    Decimal(a["gross"]) *
                    Decimal(100) /
                    Decimal(a["input"])
                ),

            "optimisticNetUSDC":
                usdc(a["optimisticNet"]),

            "verifiedProfit": False

        }))

    for error in data.get("errors", []):
        print(json.dumps(error, indent=2))
