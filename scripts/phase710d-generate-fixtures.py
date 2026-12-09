import json
import os
import re
from pathlib import Path

BLOCK = 66961043

BLOCK_HASH = (
    "0xa8287c9895da0cde05faa4855329c4d641"
    "4e5bbbfe633be7fd2c5b5829ebefa1"
)

USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
WETH = "0x4200000000000000000000000000000000000006"
AERO = "0x940181a94A35A4569E4529A3CDfB74e38FD98631"

TOKENS = {
    USDC.lower(),
    WETH.lower(),
    AERO.lower()
}

FACTORIES = {
    "Uniswap V3": {
        "0x33128a8fC17869897dcE68Ed026d694621f6FDfD".lower()
    },
    "Aerodrome": {
        "0x420DD381b31aEf6683db6B902084cB0FFECe40Da".lower()
    },
    "Aerodrome Slipstream": {
        "0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A".lower(),
        "0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a".lower(),
        "0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef".lower()
    }
}

PROTOCOLS = {
    "Uniswap V3": "UNISWAP_V3",
    "Aerodrome": "AERODROME",
    "Aerodrome Slipstream": "SLIPSTREAM"
}

NAMES = {
    ("Aerodrome", "Aerodrome Slipstream"):
        "aerodromeToSlipstream",

    ("Aerodrome", "Uniswap V3"):
        "aerodromeToUniswap",

    ("Aerodrome Slipstream", "Aerodrome"):
        "slipstreamToAerodrome",

    ("Aerodrome Slipstream", "Uniswap V3", "Aerodrome"):
        "slipstreamUniswapAerodrome",

    ("Uniswap V3", "Aerodrome"):
        "uniswapToAerodrome",

    ("Uniswap V3", "Aerodrome", "Aerodrome Slipstream"):
        "uniswapAerodromeSlipstream",

    ("Uniswap V3", "Aerodrome Slipstream"):
        "uniswapToSlipstream"
}

SOURCE = Path(
    f"data/phase710d/extended-candidates-{BLOCK}.json"
)

OUTPUT = Path(
    "contracts/test/helpers/multiprotocol/"
    "ExtendedHistoricalFixtures.sol"
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def address(value):
    require(
        isinstance(value, str)
        and re.fullmatch(r"0x[0-9a-fA-F]{40}", value)
        and int(value, 16) != 0,
        f"Invalid address: {value}"
    )
    return value


def units(value):
    require(
        isinstance(value, str)
        and re.fullmatch(r"[0-9]+", value),
        f"Invalid integer units: {value}"
    )

    number = int(value)

    require(
        0 < number < 2**255,
        "Amount outside supported range"
    )

    return number


def solidity_address(value):
    return f"address(bytes20(hex\"{address(value)[2:].lower()}\"))"


require(
    os.environ.get("EXECUTION_MODE") == "simulation",
    "Simulation mode required"
)

require(
    os.environ.get("ENABLE_AUTO_EXECUTION") == "false",
    "Auto execution must be disabled"
)

require(
    os.environ.get("ENABLE_FLASH_LOANS") == "false",
    "Flash loans must be disabled"
)

data = json.loads(SOURCE.read_text())

require(
    data.get("simulationOnly") is True,
    "Invalid simulation flag"
)

require(
    data.get("broadcastAllowed") is False,
    "Broadcasting must be disabled"
)

require(
    data.get("verifiedProfit") is False,
    "Unexpected verified profit flag"
)

require(
    int(data["blockNumber"]) == BLOCK,
    "Incorrect historical block"
)

require(
    len(data["selected"]) == len(NAMES),
    "Expected exactly seven candidates"
)

lines = [
    "// SPDX-License-Identifier: MIT",
    "pragma solidity ^0.8.28;",
    "",
    'import {MultiProtocolTypes as T} from "./MultiProtocolTypes.sol";',
    "",
    "library ExtendedHistoricalFixtures {",
    f"    uint256 internal constant BLOCK_NUMBER = {BLOCK};",
    f"    bytes32 internal constant BLOCK_HASH = {BLOCK_HASH};",
    ""
]

seen_routes = set()
total_hops = 0

for entry in data["selected"]:

    protocols = tuple(entry["protocols"])

    require(protocols in NAMES, "Unsupported route")
    require(protocols not in seen_routes, "Duplicate route")

    seen_routes.add(protocols)

    name = NAMES[protocols]
    result = entry["result"]
    legs = result["legs"]

    require(
        result["status"] == "quoted",
        "Candidate must have quoted status"
    )

    require(
        len(legs) == len(protocols)
        and len(legs) in (2, 3),
        "Invalid hop count"
    )

    amount_in = units(result["amountIn"])
    amount_out = units(result["amountOut"])

    require(amount_in == 1_000_000, "Expected 1 USDC")

    require(
        int(result["gross"]) == amount_out - amount_in,
        "Incorrect gross accounting"
    )

    lines.extend([
        f"    function {name}(uint256 deadline)",
        "        internal pure returns (T.Plan memory plan)",
        "    {",
        "        plan.chainId = 8453;",
        "        plan.blockNumber = BLOCK_NUMBER;",
        "        plan.blockHash = BLOCK_HASH;",
        f"        plan.baseToken = {solidity_address(USDC)};",
        f"        plan.amountIn = {amount_in};",
        f"        plan.expectedAmountOut = {amount_out};",
        "        plan.deadline = deadline;",
        f"        plan.hops = new T.Hop[]({len(legs)});",
        ""
    ])

    previous_token = USDC.lower()
    previous_amount = amount_in

    seen_pools = set()
    seen_tokens = {USDC.lower()}

    for i, leg in enumerate(legs):

        edge = leg["edge"]
        protocol = edge["protocol"]

        require(
            protocol == protocols[i],
            "Protocol sequence mismatch"
        )

        factory = address(edge["factory"])
        pool = address(edge["pool"])

        token_in = address(edge["tokenIn"])
        token_out = address(edge["tokenOut"])

        hop_in = units(leg["amountIn"])
        hop_out = units(leg["amountOut"])

        require(
            factory.lower() in FACTORIES[protocol],
            "Unsupported factory"
        )

        require(
            token_in.lower() in TOKENS
            and token_out.lower() in TOKENS,
            "Unsupported token"
        )

        require(
            token_in.lower() != token_out.lower(),
            "Identical input and output token"
        )

        require(
            int(edge["blockNumber"]) == BLOCK,
            "Hop block mismatch"
        )

        require(
            edge["blockHash"].lower() == BLOCK_HASH.lower(),
            "Hop block hash mismatch"
        )

        require(
            token_in.lower() == previous_token,
            "Disconnected token path"
        )

        require(
            hop_in == previous_amount,
            "Disconnected amount path"
        )

        require(
            pool.lower() not in seen_pools,
            "Repeated pool"
        )

        seen_pools.add(pool.lower())

        if i < len(legs) - 1:
            require(
                token_out.lower() not in seen_tokens,
                "Repeated intermediate token"
            )
            seen_tokens.add(token_out.lower())
        else:
            require(
                token_out.lower() == USDC.lower(),
                "Non-circular route"
            )

        fee = 0
        spacing = 0
        stable = False

        if protocol == "Uniswap V3":
            fee = edge["feeTier"]
            require(
                type(fee) is int
                and fee in (100, 500, 3000, 10000),
                "Invalid Uniswap fee"
            )

        elif protocol == "Aerodrome Slipstream":
            spacing = edge["tickSpacing"]
            require(
                type(spacing) is int
                and 0 < spacing <= 16383,
                "Invalid tick spacing"
            )

        elif protocol == "Aerodrome":
            stable = edge["stable"]
            require(
                type(stable) is bool,
                "Invalid stable flag"
            )

        # Exact quote matching is intentional for pinned replay.
        min_out = hop_out

        lines.extend([
            f"        plan.hops[{i}] = T.Hop({{",
            f"            protocol: T.Protocol.{PROTOCOLS[protocol]},",
            f"            factory: {solidity_address(factory)},",
            f"            pool: {solidity_address(pool)},",
            f"            tokenIn: {solidity_address(token_in)},",
            f"            tokenOut: {solidity_address(token_out)},",
            f"            fee: {fee},",
            f"            tickSpacing: {spacing},",
            f"            stable: {str(stable).lower()},",
            f"            expectedAmountIn: {hop_in},",
            f"            expectedAmountOut: {hop_out},",
            f"            minAmountOut: {min_out}",
            "        });",
            ""
        ])

        previous_token = token_out.lower()
        previous_amount = hop_out
        total_hops += 1

    require(
        previous_amount == amount_out,
        "Final output mismatch"
    )

    lines.extend(["    }", ""])

    print(
        "VALIDATED:",
        name,
        "hops:", len(legs),
        "gross:", result["gross"]
    )

require(seen_routes == set(NAMES), "Missing route combination")

lines.append("}")

OUTPUT.parent.mkdir(parents=True, exist_ok=True)

temporary = OUTPUT.with_suffix(".sol.tmp")

temporary.write_text("\n".join(lines) + "\n")
temporary.replace(OUTPUT)

print()
print("VALIDATED ROUTES:", len(seen_routes))
print("VALIDATED HOPS:", total_hops)
print("SIMULATION ONLY: true")
print("BROADCAST ALLOWED: false")
print("SAVED:", OUTPUT)
