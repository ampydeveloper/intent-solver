import {

    getAddress,

    zeroAddress,

    type Address

} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import type {
    Token
} from "../../tokens";

import {
    CL_FACTORY_ABI,
    CL_POOL_ABI
} from "./abi";

import {
    SLIPSTREAM_CONFIG
} from "./config";

import type {

    VerifiedFactory,

    DiscoveredPool,

    DiscoveryError

} from "./types";

import {
    withRpcRetry,
    safeError
} from "./rpc-retry";

export function tokenPairs(
    tokens: readonly Token[]
): [Token, Token][] {

    if (
        tokens.length < 2 ||
        tokens.length >
            SLIPSTREAM_CONFIG.maximumTokens
    ) {
        throw new Error("Invalid token count");
    }

    const addresses = tokens.map(
        token => getAddress(token.address)
    );

    if (addresses.includes(zeroAddress)) {
        throw new Error("Zero token address");
    }

    if (
        new Set(addresses).size !==
            addresses.length
    ) {
        throw new Error("Duplicate tokens");
    }

    const pairs: [Token, Token][] = [];

    for (let i = 0; i < tokens.length; i++) {

        for (
            let j = i + 1;
            j < tokens.length;
            j++
        ) {

            pairs.push([
                tokens[i],
                tokens[j]
            ]);

        }
    }

    return pairs;
}

export async function discoverPool(

    factory: VerifiedFactory,

    tokenA: Address,

    tokenB: Address,

    tickSpacing: number

): Promise<DiscoveredPool | null> {

    const blockNumber = factory.blockNumber;

    const a = getAddress(tokenA);

    const b = getAddress(tokenB);

    if (a === b) {
        throw new Error("Identical tokens");
    }

    if (!factory.tickSpacings.includes(tickSpacing)) {
        throw new Error("Unsupported tick spacing");
    }

    const address = await publicClient.readContract({

        address: factory.address,

        abi: CL_FACTORY_ABI,

        functionName: "getPool",

        args: [
            a,
            b,
            tickSpacing
        ],

        blockNumber

    });

    if (address === zeroAddress) {
        return null;
    }

    const code = await publicClient.getBytecode({

        address,

        blockNumber

    });

    if (!code || code === "0x") {
        throw new Error("Pool bytecode missing");
    }

    const [
        token0,
        token1,
        actualTickSpacing,
        liquidity,
        actualFactory
    ] = await Promise.all([

        publicClient.readContract({

            address,
            abi: CL_POOL_ABI,
            functionName: "token0",
            blockNumber

        }),

        publicClient.readContract({

            address,
            abi: CL_POOL_ABI,
            functionName: "token1",
            blockNumber

        }),

        publicClient.readContract({

            address,
            abi: CL_POOL_ABI,
            functionName: "tickSpacing",
            blockNumber

        }),

        publicClient.readContract({

            address,
            abi: CL_POOL_ABI,
            functionName: "liquidity",
            blockNumber

        }),

        publicClient.readContract({

            address,
            abi: CL_POOL_ABI,
            functionName: "factory",
            blockNumber

        })

    ]);

    const expectedTokens = [a, b]
        .map(value => value.toLowerCase())
        .sort();

    const actualTokens = [token0, token1]
        .map(value => value.toLowerCase())
        .sort();

    if (
        expectedTokens[0] !== actualTokens[0] ||
        expectedTokens[1] !== actualTokens[1]
    ) {
        throw new Error("Pool token mismatch");
    }

    if (actualTickSpacing !== tickSpacing) {
        throw new Error("Pool tick spacing mismatch");
    }

    if (
        getAddress(actualFactory) !==
            getAddress(factory.address)
    ) {
        throw new Error("Pool factory mismatch");
    }

    return {

        protocol: "Aerodrome Slipstream",

        factory: factory.address,

        address: getAddress(address),

        token0: getAddress(token0),

        token1: getAddress(token1),

        tickSpacing,

        liquidity,

        blockNumber,

        activeLiquidity: liquidity > 0n,

        verified: true

    };
}

export async function discoverFactoryPools(

    factory: VerifiedFactory,

    tokens: readonly Token[]

) {

    const pools: DiscoveredPool[] = [];

    const errors: DiscoveryError[] = [];

    let missing = 0;

    let checked = 0;

    for (const [a, b] of tokenPairs(tokens)) {

        for (const spacing of factory.tickSpacings) {

            checked++;

            try {

                    const pool = await withRpcRetry(

                    () => discoverPool(

                        factory,

                        a.address,

                        b.address,

                        spacing

                    ),

                    {
                        attempts: 3,
                        initialDelayMs: 500,
                        maximumDelayMs: 5000
                    }

                );

                if (pool) {
                    pools.push(pool);
                } else {
                    missing++;
                }

            } catch (error) {

                errors.push({

                    factory: factory.address,

                    tokenA: a.address,

                    tokenB: b.address,

                    tickSpacing: spacing,

                    reason: safeError(error)

                });
            }
        }
    }

    return {

        checked,

        missing,

        pools,

        errors

    };
}
