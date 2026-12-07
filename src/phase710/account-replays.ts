import "dotenv/config";

import { readFile } from "node:fs/promises";

import { publicClient } from "../blockchain/client";
import { TOKENS } from "../tokens";

import {
    getUniswapQuote
} from "../dex/uniswap";

import {
    getAerodromeQuote
} from "../dex/aerodrome";

import {
    assertHistoricalSimulation,
    SIMULATION_CONFIG
} from "./simulation/config";

import {
    calculateHistoricalGas
} from "./simulation/gas-calculator";

import {
    saveAccountedReplay
} from "./simulation/result-repository";

interface ReplayRecord {
    opportunityId: string;
    block: string;
    blockHash: string;
    status: string;
    input: string;
    expectedOutput: string;
    actualOutput: string;
    gross: string;
    callGas: string;
    quoteMatched: boolean;
}

async function historicalEthPrice(
    blockNumber: bigint
): Promise<bigint> {

    const quotes = await Promise.all([
        getUniswapQuote(
            TOKENS.WETH,
            TOKENS.USDC,
            10n ** 18n,
            blockNumber
        ),

        getAerodromeQuote(
            TOKENS.WETH,
            TOKENS.USDC,
            10n ** 18n,
            blockNumber
        )
    ]);

    const prices = quotes
        .filter(q =>
            q !== null &&
            q.amountOut > 0n &&
            q.blockNumber === blockNumber
        )
        .map(q => q!.amountOut);

    if (prices.length !== 2) {
        throw new Error(
            "Insufficient historical price references"
        );
    }

    const low = prices[0] < prices[1]
        ? prices[0]
        : prices[1];

    const high = prices[0] > prices[1]
        ? prices[0]
        : prices[1];

    if (
        (high - low) * 10000n >
        low * 300n
    ) {
        throw new Error(
            "Historical ETH price disagreement"
        );
    }

    // Conservative indicative price for gas conversion.
    return high;
}

async function main() {
    assertHistoricalSimulation();

    const filename = process.argv[2];

    if (!filename) {
        throw new Error(
            "Usage: account-replays.ts <replayed-json>"
        );
    }

    if (
        await publicClient.getChainId() !== 8453
    ) {
        throw new Error("Wrong blockchain");
    }

    const records = JSON.parse(
        await readFile(filename, "utf8")
    ) as ReplayRecord[];

    if (
        !Array.isArray(records) ||
        records.length > 100
    ) {
        throw new Error("Invalid replay batch");
    }

    const priceCache = new Map<string, bigint>();

    let inserted = 0;
    let duplicates = 0;
    let skipped = 0;
    let failed = 0;

    for (const r of records) {

        if (r.status !== "simulated") {
            skipped++;
            continue;
        }

        try {
            if (
                typeof r.opportunityId !== "string" ||
                !/^[0-9]{1,19}$/.test(r.opportunityId)
            ) {
                throw new Error("Invalid opportunity ID");
            }

            const blockNumber = BigInt(r.block);

            const block = await publicClient.getBlock({
                blockNumber
            });

            if (
                block.hash?.toLowerCase() !==
                r.blockHash.toLowerCase()
            ) {
                throw new Error("Block hash mismatch");
            }

            if (block.baseFeePerGas === null) {
                throw new Error("Missing historical base fee");
            }

            const input = BigInt(r.input);
            const output = BigInt(r.actualOutput);
            const gross = BigInt(r.gross);
            const callGas = BigInt(r.callGas);

            if (
                input <= 0n ||
                input > SIMULATION_CONFIG.maximumCapital ||
                output <= 0n ||
                gross !== output - input
            ) {
                throw new Error("Invalid replay balances");
            }

            let ethPrice = priceCache.get(r.blockHash);

            if (ethPrice === undefined) {
                ethPrice = await historicalEthPrice(
                    blockNumber
                );

                priceCache.set(r.blockHash, ethPrice);
            }

            const gas = calculateHistoricalGas({
                callGas,

                // Research assumptions, not measured fees.
                transactionOverheadGas: 50000n,
                priorityFeePerGas: 1000000n,

                baseFeePerGas: block.baseFeePerGas,

                l1FeeWei: null,
                operatorFeeWei: null,

                ethPriceUsdc: ethPrice
            });

            const risk = (
                input * SIMULATION_CONFIG.riskBps +
                9999n
            ) / 10000n;

            const partialNet =
                gross - risk - gas.l2CostUsdc;

            const confirmedBlock =
                await publicClient.getBlock({
                    blockNumber
                });

            if (
                confirmedBlock.hash?.toLowerCase() !==
                r.blockHash.toLowerCase()
            ) {
                throw new Error("Historical block changed");
            }

            const saved = await saveAccountedReplay({
                opportunityId: r.opportunityId,
                blockNumber,
                blockHash: r.blockHash,

                input,
                output,
                gross,
                risk,

                callGas,
                estimatedTxGas: gas.estimatedGasUsed,
                baseFee: block.baseFeePerGas,
                ethPrice,

                estimatedL2Cost: gas.l2CostUsdc,

                quoteMatched:
                    output === BigInt(r.expectedOutput),

                payload: {
                    replay: r,
                    gas,
                    partialNet,
                    complete: false,
                    verifiedProfit: false,
                    priceSource:
                        "Historical DEX indicative quote",
                    reason:
                        "L1 and operator fees unverified"
                }
            });

            if (saved === "inserted") {
                inserted++;
            } else {
                duplicates++;
            }

            console.log({
                opportunityId: r.opportunityId,
                gross: gross.toString(),
                estimatedL2Cost:
                    gas.l2CostUsdc.toString(),
                risk: risk.toString(),
                partialNet: partialNet.toString(),
                completeNet: null,
                saved
            });

        } catch (error) {
            failed++;

            console.error({
                opportunityId: r.opportunityId,
                reason: error instanceof Error
                    ? error.message
                    : String(error)
            });
        }
    }

    console.log({
        records: records.length,
        inserted,
        duplicates,
        skipped,
        failed,
        verifiedProfit: 0
    });

    if (failed > 0) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
