
import type { Address } from "viem";

export interface Token {
    symbol: string;
    address: Address;
    decimals: number;
}

export const TOKENS = {
    WETH: {
        symbol: "WETH",
        address: "0x4200000000000000000000000000000000000006",
        decimals: 18
    },
    USDC: {
        symbol: "USDC",
        address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
        decimals: 6
    },
    AERO: {
        symbol: "AERO",
        address: "0x940181a94a35a4569e4529a3cdfb74e38fd98631",
        decimals: 18
    }
} satisfies Record<string, Token>;
