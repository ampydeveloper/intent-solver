
import "dotenv/config";

import {
    createPublicClient,
    http,
    getAddress,
    parseAbi,
    type Address
} from "viem";

import { base } from "viem/chains";

const LOCAL_RPC =
    "http://127.0.0.1:8545";

export const forkClient =
    createPublicClient({

        chain: base,

        transport: http(LOCAL_RPC, {

            timeout: 30000,

            retryCount: 1
        })
    });

export const FORK_EXECUTOR_ABI =
    parseAbi([

        "function owner() view returns (address)",

        "function REACTOR() view returns (address)",

        "function allowedTokens(address) view returns (bool)",

        "function settlementState() view returns (uint8)",

        "function UNISWAP_ROUTER() view returns (address)",

        "function AERODROME_ROUTER() view returns (address)"
    ]);

export async function verifyLocalFork() {

    const response = await fetch(
        LOCAL_RPC,
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                jsonrpc: "2.0",

                id: 1,

                method: "web3_clientVersion",

                params: []
            }),

            signal: AbortSignal.timeout(10000)
        }
    );

    if (!response.ok) {

        throw new Error(
            "Local RPC request failed"
        );
    }

    const data = await response.json() as {

        result?: string;
    };

    if (
        !data.result ||
        !data.result.toLowerCase().includes("anvil")
    ) {

        throw new Error(
            "Expected local Anvil node"
        );
    }

    const chainId =
        await forkClient.getChainId();

    if (chainId !== 8453) {

        throw new Error(
            "Incorrect chain ID"
        );
    }

    if (
        process.env.ENABLE_AUTO_EXECUTION === "true"
    ) {

        throw new Error(
            "Automatic execution must remain disabled"
        );
    }

    const block =
        await forkClient.getBlock();

    return {

        client: data.result,

        chainId,

        blockNumber: block.number,

        timestamp: block.timestamp
    };
}


export async function verifyExecutor(
    executor: Address
) {

    await verifyLocalFork();

    const code =
        await forkClient.getCode({

            address: executor
        });

    if (!code || code === "0x") {

        throw new Error(
            "Executor contract not found"
        );
    }

    const [

        owner,

        reactor,

        state,

        uniswapRouter,

        aerodromeRouter

    ] = await Promise.all([

        forkClient.readContract({

            address: executor,

            abi: FORK_EXECUTOR_ABI,

            functionName: "owner"
        }),

        forkClient.readContract({

            address: executor,

            abi: FORK_EXECUTOR_ABI,

            functionName: "REACTOR"
        }),

        forkClient.readContract({

            address: executor,

            abi: FORK_EXECUTOR_ABI,

            functionName: "settlementState"
        }),

        forkClient.readContract({

            address: executor,

            abi: FORK_EXECUTOR_ABI,

            functionName: "UNISWAP_ROUTER"
        }),

        forkClient.readContract({

            address: executor,

            abi: FORK_EXECUTOR_ABI,

            functionName: "AERODROME_ROUTER"
        })
    ]);

    const expectedReactor =
        getAddress(
            "0x000000008a8330B5d1F43A62Bf4C673A49f27ba0"
        );

    if (
        getAddress(reactor) !==
        expectedReactor
    ) {

        throw new Error(
            "Unexpected reactor"
        );
    }

    if (state !== 0) {

        throw new Error(
            "Executor is not idle"
        );
    }

    return {

        executor,

        owner,

        reactor,

        state,

        uniswapRouter,

        aerodromeRouter
    };
}
