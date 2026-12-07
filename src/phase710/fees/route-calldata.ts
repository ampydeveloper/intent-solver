import {
    encodeFunctionData,
    getAddress,
    parseAbi,
    type Hex
} from "viem";

import type {
    ReplayPlan
} from "../simulation/replay-encoder";

import { TOKENS } from "../../tokens";

const ABI = parseAbi([
    "function simulateCycle((uint8 dex,address tokenIn,address tokenOut,uint24 fee,bool stable,uint256 minAmountOut)[] hops,uint256 amountIn,uint256 deadline) returns (uint256 amountOut,int256 grossProfit)"
]);

export function buildRouteCalldata(
    plan: ReplayPlan
): Hex {

    const input = BigInt(plan.input);
    const deadline = BigInt(plan.deadline);

    if (input <= 0n || input > 10000_000000n) {
        throw new Error("Invalid capital");
    }

    if (deadline <= 0n) {
        throw new Error("Invalid deadline");
    }

    if (
        plan.hops.length < 2 ||
        plan.hops.length > 3
    ) {
        throw new Error("Invalid hop count");
    }

    const base = getAddress(TOKENS.USDC.address);

    const allowed = new Set(
        Object.values(TOKENS).map(
            token => getAddress(token.address)
        )
    );

    const visited = new Set<string>([base]);

    let currentToken = base;

    const hops = plan.hops.map((hop, index) => {

        const tokenIn = getAddress(hop.tokenIn);
        const tokenOut = getAddress(hop.tokenOut);

        if (
            !allowed.has(tokenIn) ||
            !allowed.has(tokenOut)
        ) {
            throw new Error("Unsupported token");
        }

        if (
            tokenIn !== currentToken ||
            tokenIn === tokenOut
        ) {
            throw new Error("Invalid route continuity");
        }

        const last = index === plan.hops.length - 1;

        if (!last && visited.has(tokenOut)) {
            throw new Error("Repeated token");
        }

        if (last && tokenOut !== base) {
            throw new Error("Noncircular route");
        }

        if (hop.dex !== 0 && hop.dex !== 1) {
            throw new Error("Unsupported DEX");
        }

        if (
            hop.dex === 0 &&
            ![100, 500, 3000, 10000].includes(hop.fee)
        ) {
            throw new Error("Invalid Uniswap fee");
        }

        if (hop.dex === 1 && hop.fee !== 0) {
            throw new Error("Invalid Aerodrome fee");
        }

        if (typeof hop.stable !== "boolean") {
            throw new Error("Invalid pool type");
        }

        const minimum = BigInt(hop.minAmountOut);

        if (minimum <= 0n) {
            throw new Error("Invalid minimum output");
        }

        visited.add(tokenOut);
        currentToken = tokenOut;

        return {
            dex: hop.dex,
            tokenIn,
            tokenOut,
            fee: hop.fee,
            stable: hop.stable,
            minAmountOut: minimum
        };

    });

    return encodeFunctionData({
        abi: ABI,
        functionName: "simulateCycle",
        args: [
            hops,
            input,
            deadline
        ]
    });

}
