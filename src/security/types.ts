
import type { Address, Hex } from "viem";

export interface RiskDecision {

    allowed: boolean;

    reasons: string[];
}

export interface OrderRiskInput {

    orderId: Hex;

    chainId: number;

    tokenIn: Address;

    tokenOut: Address;

    amountIn: bigint;

    requiredOutput: bigint;

    orderValueUsd: bigint;

    deadline: number;

    exclusiveFiller: Address;

    exclusiveUntilBlock: bigint;

    currentBlock: bigint;

    executor: Address;

    outputRecipients: number;

    nativeOutput: boolean;
}

export interface ExecutionRiskInput {

    quoteBlock: bigint;

    currentBlock: bigint;

    quotedAt: number;

    deadline: number;

    amountIn: bigint;

    expectedOutput: bigint;

    requiredOutput: bigint;

    minimumOutput: bigint;

    gasEstimate: bigint;

    gasCostUsd: bigint;

    netProfitUsd: bigint;

    routeCount: number;

    hopCounts: number[];

    slippageBps: number;

    simulationSuccessful: boolean;

    balanceVerified: boolean;

    nonceUnused: boolean;

    simulationBlock: bigint;
}

export type CircuitState =
    | "CLOSED"
    | "OPEN"
    | "HALF_OPEN";

export interface CircuitStatus {

    state: CircuitState;

    consecutiveFailures: number;

    dailyLossUsd: bigint;

    openedAt: number | null;

    reason: string | null;
}
