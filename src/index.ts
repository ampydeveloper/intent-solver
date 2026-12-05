
import { parseUnits, formatUnits } from "viem";
import { IntentSolver } from "./solver";
import type { Intent, QuoteProvider } from "./types";

const units = (value: string) =>
    parseUnits(value, 6);

const mockDEX = (
    name: string,
    output: string,
    gas: string,
    fees: string
): QuoteProvider => ({
    name,

    async getQuote() {
        return {
            dex: name,
            amountOut: units(output),
            gasCostInOutput: units(gas),
            extraFees: units(fees),
            expiresAt:
                Math.floor(Date.now() / 1000) + 30
        };
    }
});

async function main() {

    // Mock data only. Not a real signed order.
    const intent: Intent = {
        id: "TEST-001",
        chainId: 8453,
        tokenIn: "USDC",
        tokenOut: "USDT",
        amountIn: units("10000"),
        minAmountOut: units("9950"),
        deadline:
            Math.floor(Date.now() / 1000) + 60
    };

    const providers = [
        mockDEX("Uniswap", "9985", "2", "3"),
        mockDEX("Aerodrome", "9995", "2", "4"),
        mockDEX("DEX-C", "9970", "1", "3")
    ];

    const solver = new IntentSolver(
        providers,
        units("5"),
        10n
    );

    const solution = await solver.solve(intent);

    if (!solution) {
        console.log("No profitable route.");
        return;
    }

    console.log("=== SOLUTION FOUND ===");
    console.log("Order:", solution.orderId);
    console.log("DEX:", solution.dex);

    console.log(
        "Expected output:",
        formatUnits(solution.expectedOutput, 6)
    );

    console.log(
        "User output:",
        formatUnits(solution.userOutput, 6)
    );

    console.log(
        "Execution costs:",
        formatUnits(solution.totalCosts, 6)
    );

    console.log(
        "Risk buffer:",
        formatUnits(solution.riskBuffer, 6)
    );

    console.log(
        "Estimated profit:",
        formatUnits(solution.netProfit, 6)
    );

    console.log("Mode: SIMULATION ONLY");
}

main().catch(console.error);
