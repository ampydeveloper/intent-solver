
import type {
    Address,
    Hex
} from "viem";

export enum Dex {

    UNISWAP_V3 = 0,

    AERODROME = 1
}

export interface SwapHop {

    dex: Dex;

    tokenIn: Address;

    tokenOut: Address;

    fee: number;

    stable: boolean;

    minAmountOut: bigint;
}

export interface ExecutionRoute {

    amountIn: bigint;

    hops: SwapHop[];
}

export interface ExecutionPlan {

    tokenIn: Address;

    tokenOut: Address;

    amountIn: bigint;

    minAmountOut: bigint;

    deadline: bigint;

    routes: ExecutionRoute[];
}

export interface PreparedTransaction {

    to: Address;

    data: Hex;

    value: bigint;
}

export interface SimulationResult {

    success: boolean;

    gasEstimate?: bigint;

    amountOut?: bigint;

    error?: string;
}
