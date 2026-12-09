import json
from pathlib import Path

BLOCK = 66961043

ROOT = Path("data/phase710d")

FILES = sorted(
    ROOT.glob(f"capital-full-{BLOCK}-*.json"),
    key=lambda p: p.stat().st_mtime,
    reverse=True
)

if not FILES:
    raise SystemExit("Historical capital report not found")

source = FILES[0]

data = json.loads(source.read_text())

print("SOURCE:", source)

targets = {
    ("Uniswap V3", "Aerodrome Slipstream"),
    ("Aerodrome", "Aerodrome Slipstream"),
    ("Aerodrome Slipstream", "Aerodrome"),
    ("Uniswap V3", "Aerodrome"),
    ("Aerodrome", "Uniswap V3"),
    ("Uniswap V3", "Aerodrome", "Aerodrome Slipstream"),
    ("Aerodrome Slipstream", "Uniswap V3", "Aerodrome"),
}

groups = {}

for entry in data.get("results", []):

    result = entry.get("result", entry)

    if result.get("status") != "quoted":
        continue

    legs = result.get("legs", [])

    protocols = tuple(
        leg.get("edge", {}).get("protocol")
        for leg in legs
    )

    if protocols not in targets:
        continue

    if result.get("gross") is None:
        continue

    if int(result["amountIn"]) <= 0:
        continue

    groups.setdefault(protocols, []).append(result)

selected = []

for target in sorted(targets):

    candidates = groups.get(target, [])

    print()
    print("ROUTE:", " -> ".join(target))
    print("AVAILABLE:", len(candidates))

    if not candidates:
        print("STATUS: NO_QUOTED_CANDIDATE")
        continue

    candidates.sort(
        key=lambda r: (
            int(r["amountIn"]),
            -int(r["gross"])
        )
    )

    best = candidates[0]

    selected.append({
        "protocols": list(target),
        "result": best
    })

    print("INPUT:", best["amountIn"])
    print("OUTPUT:", best["amountOut"])
    print("GROSS:", best["gross"])

    for index, leg in enumerate(best["legs"], 1):

        edge = leg["edge"]

        print(f"HOP {index}")
        print("  PROTOCOL:", edge.get("protocol"))
        print("  FACTORY:", edge.get("factory"))
        print("  POOL:", edge.get("pool"))
        print("  TOKEN IN:", edge.get("tokenIn"))
        print("  TOKEN OUT:", edge.get("tokenOut"))
        print("  FEE:", edge.get("feeTier"))
        print("  TICK SPACING:", edge.get("tickSpacing"))
        print("  STABLE:", edge.get("stable"))
        print("  AMOUNT IN:", leg.get("amountIn"))
        print("  AMOUNT OUT:", leg.get("amountOut"))

output = ROOT / f"extended-candidates-{BLOCK}.json"

payload = {
    "source": str(source),
    "blockNumber": str(BLOCK),
    "simulationOnly": True,
    "verifiedProfit": False,
    "broadcastAllowed": False,
    "selected": selected
}

output.write_text(
    json.dumps(payload, indent=2)
)

print()
print("SELECTED ROUTES:", len(selected))
print("SAVED:", output)
