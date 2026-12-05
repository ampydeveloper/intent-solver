
import type {
    Address,
    Hex
} from "viem";

import type {
    ExecutionPlan
} from "./types";

export interface SignedIntent {

    order: Hex;

    sig: Hex;
}

export interface SettlementRequest {

    signedOrder: SignedIntent;

    plan: ExecutionPlan;

    expectedOrderHash: Hex;

    // Minimum profit in output token
    // base units, not USD.
    minimumProfit: bigint;
}

export interface SettlementTransaction {

    to: Address;

    data: Hex;

    value: bigint;
}

export interface SettlementSimulation {

    success: boolean;

    profit?: bigint;

    gasEstimate?: bigint;

    blockNumber?: bigint;

    error?: string;

    mode: "simulation";
}
