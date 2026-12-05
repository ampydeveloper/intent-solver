
import "dotenv/config";

import {

    getAddress,

    formatEther

} from "viem";

import {

    settlementClient

} from "./execution/settlement-simulator";

import {

    SETTLEMENT_ABI

} from "./execution/settlement-builder";


async function main() {

    console.log(
        "================================"
    );

    console.log(
        "PHASE 6B - SETTLEMENT CHECK"
    );

    console.log(
        "Mode: SIMULATION ONLY"
    );

    console.log(
        "================================"
    );

    const chainId =
        await settlementClient.getChainId();

    const block =
        await settlementClient.getBlock();

    console.log("Chain ID:", chainId);

    console.log(
        "Block:",
        block.number?.toString()
    );

    console.log(
        "Block time:",
        new Date(
            Number(block.timestamp) * 1000
        ).toISOString()
    );

    if (chainId !== 8453) {

        throw new Error(
            "Expected Base chain ID 8453"
        );
    }

    const executorAddress =
        process.env.ATOMIC_EXECUTOR_ADDRESS;

    if (!executorAddress) {

        console.log(
            "Atomic executor not configured."
        );

        console.log(
            "Local RPC connection successful."
        );

        console.log(
            "Deploy the verified executor before settlement simulation."
        );

        return;
    }

    const executor =
        getAddress(executorAddress);

    const code =
        await settlementClient.getCode({

            address: executor
        });

    if (!code || code === "0x") {

        throw new Error(
            "No contract at executor address"
        );
    }

    const owner =
        await settlementClient.readContract({

            address: executor,

            abi: SETTLEMENT_ABI,

            functionName: "owner"
        });

    const reactor =
        await settlementClient.readContract({

            address: executor,

            abi: SETTLEMENT_ABI,

            functionName: "REACTOR"
        });

    const balance =
        await settlementClient.getBalance({

            address: owner
        });

    console.table({

        Executor: executor,

        Owner: owner,

        Reactor: reactor,

        OwnerETH: formatEther(balance),

        ChainID: chainId,

        Mode: "Simulation"
    });

    console.log(
        "Executor connectivity verified."
    );

    console.log(
        "No signed order was submitted."
    );
}

main().catch(error => {

    console.error(error);

    process.exitCode = 1;
});
