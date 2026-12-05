
import "dotenv/config";

import {
    getAddress,
    type Address
} from "viem";

function readInteger(

    name: string,

    fallback: number,

    minimum: number,

    maximum: number

): number {

    const value = Number(
        process.env[name] ?? fallback
    );

    if (

        !Number.isSafeInteger(value) ||

        value < minimum ||

        value > maximum

    ) {

        throw new Error(
            `Invalid configuration: ${name}`
        );
    }

    return value;
}

function optionalAddress(

    name: string

): Address | undefined {

    const value = process.env[name];

    return value
        ? getAddress(value)
        : undefined;
}

export const EXECUTION_CONFIG = {

    localRpcUrl:
        process.env.LOCAL_RPC_URL ||
        "http://127.0.0.1:8545",

    routeExecutor:
        optionalAddress(
            "ROUTE_EXECUTOR_ADDRESS"
        ),

    maxHops: readInteger(

        "MAX_EXECUTION_HOPS",

        3,

        1,

        3
    ),

    maxRoutes: readInteger(

        "MAX_SPLIT_ROUTES",

        4,

        1,

        4
    ),

    slippageBps: BigInt(

        readInteger(

            "EXECUTION_SLIPPAGE_BPS",

            30,

            1,

            500
        )
    ),

    deadlineSeconds: readInteger(

        "EXECUTION_DEADLINE_SECONDS",

        60,

        1,

        300
    )
};

if (
    process.env.ENABLE_AUTO_EXECUTION === "true"
) {

    throw new Error(

        "Automatic execution is disabled in Phase 6"
    );
}
