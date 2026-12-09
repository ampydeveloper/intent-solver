import { getAddress, type Address }
    from "viem";

import {
    classifyQuoteFailure,
    type QuoteFailure
} from "./quote-failure";

export interface FailureCacheKey {
    protocol: string;
    factory?: Address;
    feeTier?: number;
    tickSpacing?: number;
    stable?: boolean;
    pool: Address;
    tokenIn: Address;
    tokenOut: Address;
    amountIn: bigint;
    blockNumber: bigint;
    blockHash: string;
}

export function buildFailureKey(
    input: FailureCacheKey
): string {

    if (
        input.amountIn <= 0n ||
        input.blockNumber <= 0n ||
        !/^0x[0-9a-fA-F]{64}$/.test(
            input.blockHash
        ) ||
        !input.protocol.trim()
    ) {
        throw new Error("Invalid failure cache key");
    }

    const tokenIn = getAddress(input.tokenIn);
    const tokenOut = getAddress(input.tokenOut);

    if (tokenIn === tokenOut) {
        throw new Error("Identical tokens");
    }

    return JSON.stringify([
        8453,
        input.protocol,
        input.factory
            ? getAddress(input.factory)
            : null,
        input.feeTier ?? null,
        input.tickSpacing ?? null,
        input.stable ?? null,
        getAddress(input.pool),
        tokenIn,
        tokenOut,
        input.amountIn.toString(),
        input.blockNumber.toString(),
        input.blockHash.toLowerCase()
    ]);
}

export class QuoteFailureCache {

    private readonly entries =
        new Map<string, QuoteFailure>();

    private hits = 0;

    constructor(
        private readonly maximumEntries = 10000
    ) {
        if (
            !Number.isSafeInteger(maximumEntries) ||
            maximumEntries < 1
        ) {
            throw new Error("Invalid cache limit");
        }
    }

    get(input: FailureCacheKey) {

        const value = this.entries.get(
            buildFailureKey(input)
        );

        if (value) {
            this.hits++;
            return { ...value };
        }

        return undefined;
    }

    remember(
        input: FailureCacheKey,
        error: unknown
    ) {

        const failure =
            classifyQuoteFailure(error);

        if (failure.cacheable) {

            const key = buildFailureKey(input);

            if (
                !this.entries.has(key) &&
                this.entries.size >=
                    this.maximumEntries
            ) {
                const oldest =
                    this.entries.keys().next().value;

                if (oldest !== undefined) {
                    this.entries.delete(oldest);
                }
            }

            this.entries.set(key, failure);
        }

        return { ...failure };
    }

    stats() {
        return {
            entries: this.entries.size,
            hits: this.hits
        };
    }

    clear() {
        this.entries.clear();
        this.hits = 0;
    }
}
