
import type { Address } from "viem";
import type { Token } from "../tokens";

export interface FlashLoanReserve {

    token: Token;

    pool: Address;

    aToken: Address;

    availableLiquidity: bigint;

    premiumBps: bigint;

    flashLoanEnabled: boolean;

    active: boolean;

    paused: boolean;

    blockNumber: bigint;
}

export interface FlashLoanQuote {

    token: Token;

    principal: bigint;

    premiumBps: bigint;

    premium: bigint;

    repayment: bigint;

    availableLiquidity: bigint;

    blockNumber: bigint;
}

export interface FundingResult {

    strategy:
        | "callback-funded"
        | "flash-loan";

    loan: FlashLoanQuote | null;

    originalProfitUsd: number;

    fundingFeeUsd: number;

    additionalGasUsd: number;

    estimatedNetProfitUsd: number;

    candidate: boolean;

    requiresSettlementSimulation: boolean;

    reason: string;
}

export interface LoanSizeResult {

    amount: bigint;

    premium: bigint;

    repayment: bigint;

    estimatedNetProfit: bigint;

    candidate: boolean;
}
