
import { TOKENS } from "./tokens";
import type { Token } from "./tokens";

export interface TradingPair {
    tokenIn: Token;
    tokenOut: Token;
    amount: string;
}

export const PAIRS: TradingPair[] = [
    {
        tokenIn: TOKENS.USDC,
        tokenOut: TOKENS.WETH,
        amount: "1000"
    },
    {
        tokenIn: TOKENS.WETH,
        tokenOut: TOKENS.USDC,
        amount: "0.3"
    },
    {
        tokenIn: TOKENS.USDC,
        tokenOut: TOKENS.AERO,
        amount: "1000"
    },
    {
        tokenIn: TOKENS.AERO,
        tokenOut: TOKENS.USDC,
        amount: "1000"
    }
];
