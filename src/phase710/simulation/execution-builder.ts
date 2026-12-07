import { TOKENS } from "../../tokens";
import { SIMULATION_CONFIG } from "./config";
import { evaluateCandidate } from "./eligibility";
import type { StoredOpportunity } from "./repository";

export interface SimulationHop {
    dex: number;
    tokenIn: string;
    tokenOut: string;
    fee: number;
    stable: boolean;
    minAmountOut: bigint;
}

function object(value: unknown): Record<string, unknown> {
    if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        throw new Error("Invalid object");
    }

    return value as Record<string, unknown>;
}

function units(value: unknown): bigint {
    if (
        typeof value !== "string" ||
        !/^[0-9]{1,78}$/.test(value)
    ) {
        throw new Error("Invalid token amount");
    }

    const amount = BigInt(value);

    if (amount >= 2n ** 256n) {
        throw new Error("Amount overflow");
    }

    return amount;
}

function tokenAddress(value: unknown): string {
    const token = object(value);

    if (typeof token.address !== "string") {
        throw new Error("Missing token address");
    }

    const address = token.address.toLowerCase();

    const registered = Object.values(TOKENS).find(
        t => t.address.toLowerCase() === address
    );

    if (!registered) {
        throw new Error("Unsupported token");
    }

    if (token.decimals !== registered.decimals) {
        throw new Error("Token decimals mismatch");
    }

    return registered.address;
}

export function buildHistoricalExecution(
    candidate: StoredOpportunity
) {
    const payload = object(candidate.payload);

    const input = units(payload.input);
    const output = units(payload.output);

    if (!Array.isArray(payload.legs)) {
        throw new Error("Missing route legs");
    }

    const eligibility = evaluateCandidate({
        input,
        output,
        hopCount: payload.legs.length,
        blockNumber: units(candidate.blockNumber),
        blockHash: candidate.blockHash
    });

    if (!eligibility.valid) {
        throw new Error(
            eligibility.reasons.join(", ")
        );
    }

    const base = TOKENS.USDC.address;

    let currentToken: string = base;
    let currentAmount = input;

    const visited = new Set<string>([
        base.toLowerCase()
    ]);

    const hops: SimulationHop[] = [];

    for (
        let i = 0;
        i < payload.legs.length;
        i++
    ) {
        const leg = object(payload.legs[i]);

        const tokenIn = tokenAddress(leg.from);
        const tokenOut = tokenAddress(leg.to);

        const amountIn = units(leg.amountIn);
        const amountOut = units(leg.amountOut);

        if (
            tokenIn.toLowerCase() !==
            currentToken.toLowerCase()
        ) {
            throw new Error("Disconnected route");
        }

        if (amountIn !== currentAmount) {
            throw new Error("Amount continuity mismatch");
        }

        if (
            tokenIn.toLowerCase() ===
            tokenOut.toLowerCase()
        ) {
            throw new Error("Identical tokens");
        }

        if (
            units(leg.blockNumber) !==
            units(candidate.blockNumber)
        ) {
            throw new Error("Quote block mismatch");
        }

        const last = i === payload.legs.length - 1;

        if (
            !last &&
            visited.has(tokenOut.toLowerCase())
        ) {
            throw new Error("Repeated route token");
        }

        if (
            last &&
            tokenOut.toLowerCase() !== base.toLowerCase()
        ) {
            throw new Error("Route is not circular");
        }

        let dex: number;
        let fee = 0;
        let stable = false;

        if (leg.dex === "Uniswap V3") {
            dex = 0;

            if (
                typeof leg.feeTier !== "number" ||
                ![100, 500, 3000, 10000].includes(
                    leg.feeTier
                )
            ) {
                throw new Error("Invalid fee tier");
            }

            fee = leg.feeTier;

        } else if (leg.dex === "Aerodrome") {
            dex = 1;

            if (typeof leg.stable !== "boolean") {
                throw new Error("Missing pool type");
            }

            stable = leg.stable;

        } else {
            throw new Error("Unsupported DEX");
        }

        const minAmountOut =
            amountOut *
            (10000n - SIMULATION_CONFIG.slippageBps) /
            10000n;

        if (minAmountOut <= 0n) {
            throw new Error("Invalid minimum output");
        }

        hops.push({
            dex,
            tokenIn,
            tokenOut,
            fee,
            stable,
            minAmountOut
        });

        visited.add(tokenOut.toLowerCase());

        currentToken = tokenOut;
        currentAmount = amountOut;
    }

    if (currentAmount !== output) {
        throw new Error("Final output mismatch");
    }

    return {
        opportunityId: candidate.id,
        blockNumber: units(candidate.blockNumber),
        blockHash: candidate.blockHash,
        input,
        expectedOutput: output,
        hops,
        eligibility
    };
}
