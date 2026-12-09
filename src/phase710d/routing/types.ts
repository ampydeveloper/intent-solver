import type { Address } from "viem";

export type Protocol =
    | "Uniswap V3"
    | "Aerodrome"
    | "Aerodrome Slipstream";

export interface PoolEdge {

    id: string;

    protocol: Protocol;

    pool: Address;

    factory: Address;

    tokenIn: Address;

    tokenOut: Address;

    tickSpacing?: number;

    feeTier?: number;

    stable?: boolean;

    blockNumber: bigint;

    blockHash: string;

}

export interface CircularRoute {

    id: string;

    baseToken: Address;

    edges: PoolEdge[];

    blockNumber: bigint;

    blockHash: string;

}

export interface RouteQuote {

    amountIn: bigint;

    amountOut: bigint;

    blockNumber: bigint;

    blockHash: string;

    qualityPassed: boolean;

    reasons?: string[];

    deviationBps?: bigint;

    gasEstimate?: bigint;

    fullInputConsumptionVerified?: boolean;

    verifiedProfit?: boolean;

}

export type HistoricalQuoteProvider = (

    edge: PoolEdge,

    amountIn: bigint

) => Promise<RouteQuote | null>;
