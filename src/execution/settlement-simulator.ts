
import "dotenv/config";

import {

    createPublicClient,

    http,

    decodeFunctionResult,

    getAddress,

    type Address

} from "viem";

import { base } from "viem/chains";

import {

    SETTLEMENT_ABI

} from "./settlement-builder";

import type {

    SettlementTransaction,

    SettlementSimulation

} from "./settlement-types";


const rpcUrl =

    process.env.LOCAL_RPC_URL ||

    "http://127.0.0.1:8545";

const parsedUrl = new URL(rpcUrl);

if (

    parsedUrl.hostname !== "127.0.0.1" &&

    parsedUrl.hostname !== "localhost"

) {

    throw new Error(
        "Settlement simulation requires local RPC"
    );
}

if (
    process.env.ENABLE_AUTO_EXECUTION === "true"
) {

    throw new Error(
        "Automatic execution is disabled"
    );
}


export const settlementClient =

    createPublicClient({

        chain: base,

        transport: http(rpcUrl, {

            timeout: 30000,

            retryCount: 1
        })
    });


export async function simulateSettlement(

    transaction: SettlementTransaction,

    account: Address,

    expectedReactor: Address

): Promise<SettlementSimulation> {

    try {

        const chainId =
            await settlementClient.getChainId();

        if (chainId !== 8453) {

            throw new Error(
                "Incorrect simulation chain"
            );
        }

        const blockNumber =
            await settlementClient.getBlockNumber();

        const code =
            await settlementClient.getCode({

                address: transaction.to,

                blockNumber
            });

        if (!code || code === "0x") {

            throw new Error(
                "Atomic executor not deployed"
            );
        }

        const owner =
            await settlementClient.readContract({

                address: transaction.to,

                abi: SETTLEMENT_ABI,

                functionName: "owner",

                blockNumber
            });

        if (
            getAddress(owner) !==
            getAddress(account)
        ) {

            throw new Error(
                "Simulation account is not owner"
            );
        }

        const reactor =
            await settlementClient.readContract({

                address: transaction.to,

                abi: SETTLEMENT_ABI,

                functionName: "REACTOR",

                blockNumber
            });

        if (
            getAddress(reactor) !==
            getAddress(expectedReactor)
        ) {

            throw new Error(
                "Executor reactor mismatch"
            );
        }

        const result =
            await settlementClient.call({

                account,

                to: transaction.to,

                data: transaction.data,

                value: transaction.value,

                blockNumber
            });

        if (!result.data) {

            throw new Error(
                "Missing settlement result"
            );
        }

        const profit =
            decodeFunctionResult({

                abi: SETTLEMENT_ABI,

                functionName: "settleIntent",

                data: result.data
            });

        const gasEstimate =
            await settlementClient.estimateGas({

                account,

                to: transaction.to,

                data: transaction.data,

                value: transaction.value
            });

        return {

            success: true,

            profit,

            gasEstimate,

            blockNumber,

            mode: "simulation"
        };

    } catch (error) {

        return {

            success: false,

            error:
                error instanceof Error

                    ? error.message

                    : String(error),

            mode: "simulation"
        };
    }
}
