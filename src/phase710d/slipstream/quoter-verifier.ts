import { verifyBaseChain } from "./chain-reader";
import {
    getAddress
} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import {
    CL_QUOTER_ABI
} from "./quoter-abi";

import {
    withRpcRetry
} from "./rpc-retry";

import type {
    QuoterDeployment
} from "./quoter-config";

export async function verifyQuoter(

    deployment: QuoterDeployment,

    blockNumber: bigint

) {

    if (blockNumber <= 0n) {
        throw new Error("Invalid historical block");
    }

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong blockchain");
    }

    const code = await withRpcRetry(() =>

        publicClient.getBytecode({

            address: deployment.quoter,

            blockNumber

        })

    );

    if (!code || code === "0x") {
        throw new Error("Quoter bytecode missing");
    }

    const factory = await withRpcRetry(() =>

        publicClient.readContract({

            address: deployment.quoter,

            abi: CL_QUOTER_ABI,

            functionName: "factory",

            blockNumber

        })

    );

    if (
        getAddress(factory) !==
        getAddress(deployment.factory)
    ) {
        throw new Error("Quoter factory mismatch");
    }

    return {

        ...deployment,

        blockNumber,

        verified: true as const

    };
}
