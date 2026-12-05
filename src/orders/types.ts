
import type { Address, Hex } from "viem";

export interface RawOrder {
    orderHash: Hex;
    encodedOrder: Hex;
    signature: Hex;
    chainId: number;
    orderStatus: string;
    type: string;
}

export interface NormalizedOrder {
    id: Hex;
    chainId: number;
    reactor: Address;
    swapper: Address;

    tokenIn: Address;
    tokenOut: Address;

    amountIn: bigint;
    requiredOutput: bigint;

    deadline: number;
    decayStartBlock: number;

    exclusiveFiller: Address;

    encodedOrder: Hex;
    signature: Hex;

    blockNumber: bigint;
    observedAt: number;
}

export interface OrderEvaluation {
    orderId: string;
    pair: string;
    dex: string;

    amountIn: string;
    requiredOutput: string;
    quotedOutput: string;

    grossSpread: string;
    riskBuffer: string;
    spreadAfterBuffer: string;

    candidate: boolean;
    blockNumber: string;

    evaluatedAt: string;
}
