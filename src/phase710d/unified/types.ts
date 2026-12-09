import type { Address } from "viem";

export interface HistoricalPool {

    protocol: "Uniswap V3" | "Aerodrome";

    address: Address;

    factory: Address;

    token0: Address;

    token1: Address;

    blockNumber: bigint;

    blockHash: string;

    feeTier?: number;

    stable?: boolean;

    liquidity?: bigint;

    reserve0?: bigint;

    reserve1?: bigint;

    sqrtPriceX96?: bigint;

    active: boolean;

    verified: boolean;

}

export function matchesTokenPair(

    token0: Address,

    token1: Address,

    tokenA: Address,

    tokenB: Address

): boolean {

    const a = tokenA.toLowerCase();

    const b = tokenB.toLowerCase();

    const x = token0.toLowerCase();

    const y = token1.toLowerCase();

    return a !== b && (

        (a === x && b === y) ||

        (a === y && b === x)

    );
}
