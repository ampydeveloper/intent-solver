import type { Address } from "viem";

export interface VerifiedFactory {

    name: string;

    address: Address;

    blockNumber: bigint;

    approved: boolean;

    tickSpacings: number[];

    totalPools: bigint;

}

export interface DiscoveredPool {

    protocol: "Aerodrome Slipstream";

    factory: Address;

    address: Address;

    token0: Address;

    token1: Address;

    tickSpacing: number;

    liquidity: bigint;

    blockNumber: bigint;

    activeLiquidity: boolean;

    verified: boolean;

}

export interface DiscoveryError {

    factory: Address;

    tokenA?: Address;

    tokenB?: Address;

    tickSpacing?: number;

    reason: string;

}
