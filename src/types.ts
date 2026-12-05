
export interface Intent {
    id: string;
    chainId: number;
    tokenIn: string;
    tokenOut: string;
    amountIn: bigint;
    minAmountOut: bigint;
    deadline: number;
}

export interface Quote {
    dex: string;
    amountOut: bigint;
    gasCostInOutput: bigint;
    extraFees: bigint;
    expiresAt: number;
}

export interface Solution {
    orderId: string;
    dex: string;
    expectedOutput: bigint;
    userOutput: bigint;
    totalCosts: bigint;
    riskBuffer: bigint;
    netProfit: bigint;
    profitable: boolean;
}

export interface QuoteProvider {
    name: string;
    getQuote(intent: Intent): Promise<Quote>;
}
