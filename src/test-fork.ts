
import "dotenv/config";

import {

    getAddress,

    formatUnits,

    parseUnits

} from "viem";

import {

    verifyLocalFork,

    verifyExecutor,

    forkClient

} from "./execution/fork-client";

import {

    calculateGasCost,

    calculateNetProfitUsd

} from "./execution/fork-gas";


async function main() {

    console.log(
        "================================"
    );

    console.log(
        "PHASE 6C - FORK INTEGRATION"
    );

    console.log(
        "================================"
    );

    const fork =
        await verifyLocalFork();

    console.table({

        Client: fork.client,

        ChainID: fork.chainId,

        Block: fork.blockNumber?.toString(),

        Timestamp: new Date(

            Number(fork.timestamp) * 1000

        ).toISOString()
    });

    const executorAddress =
        process.env.ATOMIC_EXECUTOR_ADDRESS;

    if (!executorAddress) {

        throw new Error(
            "Deploy local atomic executor first"
        );
    }

    const executor =
        await verifyExecutor(

            getAddress(executorAddress)
        );

    console.table(executor);

    const gasPrice =
        await forkClient.getGasPrice();

    console.log(

        "Local gas price:",

        formatUnits(gasPrice, 9),

        "gwei"
    );

    // Synthetic accounting test.
    // These values are not a live opportunity.

    const gas = calculateGasCost({

        gasUsed: 400000n,

        gasPriceWei: gasPrice,

        l1FeeWei: parseUnits("0.00001", 18),

        additionalFeeWei: 0n,

        ethPriceUsd: parseUnits("3000", 6)
    });

    const grossProfitUsd =
        parseUnits("20", 6);

    const netProfitUsd =
        calculateNetProfitUsd(

            grossProfitUsd,

            gas.totalCostUsd,

            parseUnits("0.25", 6),

            parseUnits("2", 6)
        );

    console.table({

        ExampleGrossProfitUSD:
            formatUnits(grossProfitUsd, 6),

        ExampleGasCostUSD:
            formatUnits(gas.totalCostUsd, 6),

        ExampleNetProfitUSD:
            formatUnits(netProfitUsd, 6),

        Mode: "Synthetic accounting test"
    });

    console.log(
        "Local fork connectivity passed."
    );

    console.log(
        "Executor configuration passed."
    );

    console.log(
        "No settlement transaction submitted."
    );
}

main().catch(error => {

    console.error(error);

    process.exitCode = 1;
});
