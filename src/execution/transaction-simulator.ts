
import {

    createPublicClient,

    http,

    decodeFunctionResult,

    type Address

} from "viem";

import { base } from "viem/chains";

import {

    EXECUTION_CONFIG

} from "./config";

import {

    EXECUTOR_ABI

} from "./execution-builder";

import type {

    PreparedTransaction,

    SimulationResult

} from "./types";

const url = new URL(

    EXECUTION_CONFIG.localRpcUrl
);

if (

    url.hostname !== "127.0.0.1" &&

    url.hostname !== "localhost"

) {

    throw new Error(

        "Phase 6 simulator requires local RPC"
    );
}

export const simulationClient =

    createPublicClient({

        chain: base,

        transport: http(

            EXECUTION_CONFIG.localRpcUrl,

            {

                timeout: 30000,

                retryCount: 1
            }
        )
    });

export async function simulateTransaction(

    transaction: PreparedTransaction,

    account: Address

): Promise<SimulationResult> {

    try {

        const chainId =
            await simulationClient.getChainId();

        if (chainId !== 8453) {

            throw new Error(
                "Unexpected simulation chain"
            );
        }

        const bytecode =
            await simulationClient.getCode({

                address: transaction.to
            });

        if (!bytecode || bytecode === "0x") {

            throw new Error(
                "Executor contract not deployed"
            );
        }

        const blockNumber =
            await simulationClient
                .getBlockNumber();

        const result =
            await simulationClient.call({

                account,

                to: transaction.to,

                data: transaction.data,

                value: transaction.value,

                blockNumber
            });

        if (!result.data) {

            throw new Error(
                "Missing simulation return data"
            );
        }

        const amountOut =
            decodeFunctionResult({

                abi: EXECUTOR_ABI,

                functionName: "executeRoute",

                data: result.data
            });

        const gasEstimate =
            await simulationClient.estimateGas({

                account,

                to: transaction.to,

                data: transaction.data,

                value: transaction.value
            });

        return {

            success: true,

            gasEstimate,

            amountOut
        };

    } catch (error) {

        return {

            success: false,

            error:
                error instanceof Error

                    ? error.message

                    : String(error)
        };
    }
}
