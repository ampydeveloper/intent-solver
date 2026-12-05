
import type { Token } from "../tokens";

export type DexName =
    | "Uniswap V3"
    | "Aerodrome";

export interface RouteHop {
    dex: DexName;
    tokenIn: Token;
    tokenOut: Token;
}

export interface QuotedHop extends RouteHop {
    amountIn: bigint;
    amountOut: bigint;

    feeTier?: number;
    stable?: boolean;
}

export interface Route {
    id: string;
    hops: RouteHop[];
}

export interface RouteQuote {
    route: Route;
    hops: QuotedHop[];

    amountIn: bigint;
    amountOut: bigint;

    blockNumber: bigint;
    gasUnits: bigint;

    quotedAt: number;
}

export interface RouteAllocation {
    quote: RouteQuote;
    percentage: number;
}

export interface ExecutionPlan {
    id: string;

    type: "direct" | "multi-hop" | "split";

    tokenIn: Token;
    tokenOut: Token;

    allocations: RouteAllocation[];

    amountIn: bigint;
    amountOut: bigint;

    gasUnits: bigint;
    blockNumber: bigint;
}

export interface ProfitEstimate {
    grossSpread: bigint;
    gasCost: bigint;
    extraFees: bigint;
    riskBuffer: bigint;
    netProfit: bigint;

    netProfitUsd: number;
    estimatedGasUsd: number;

    profitable: boolean;
}

export interface OptimizedResult {
    plan: ExecutionPlan;
    profit: ProfitEstimate;
}
