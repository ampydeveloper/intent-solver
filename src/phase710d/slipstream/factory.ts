import { verifyBaseChain } from "./chain-reader";
import {
    getAddress,
    type Address
} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import {
    SLIPSTREAM_CONFIG
} from "./config";

import {
    FACTORY_REGISTRY_ABI,
    CL_FACTORY_ABI
} from "./abi";

import type {
    VerifiedFactory
} from "./types";

export function validateTickSpacings(
    values: readonly number[]
): number[] {

    if (
        values.length === 0 ||
        values.length >
            SLIPSTREAM_CONFIG.maximumTickSpacings
    ) {
        throw new Error("Invalid tick spacing count");
    }

    for (const value of values) {

        if (
            !Number.isInteger(value) ||
            value <= 0 ||
            value >
                SLIPSTREAM_CONFIG.maximumTickSpacing
        ) {
            throw new Error("Invalid tick spacing");
        }
    }

    return [...new Set(values)].sort(
        (a, b) => a - b
    );
}

export async function getRegisteredFactories(
    blockNumber: bigint
): Promise<Address[]> {

    const factories = await publicClient.readContract({

        address: SLIPSTREAM_CONFIG.registry,

        abi: FACTORY_REGISTRY_ABI,

        functionName: "poolFactories",

        blockNumber

    });

    return [...new Set(
        factories.map(address => getAddress(address))
    )];
}

export async function verifyFactory(

    name: string,

    address: Address,

    blockNumber: bigint

): Promise<VerifiedFactory> {

    if (blockNumber <= 0n) {
        throw new Error("Invalid historical block");
    }

    if (
        await verifyBaseChain() !==
            SLIPSTREAM_CONFIG.chainId
    ) {
        throw new Error("Wrong blockchain");
    }

    const code = await publicClient.getBytecode({

        address,

        blockNumber

    });

    if (!code || code === "0x") {
        throw new Error("Factory has no bytecode");
    }

    const [
        approved,
        tickSpacings,
        totalPools
    ] = await Promise.all([

        publicClient.readContract({

            address: SLIPSTREAM_CONFIG.registry,

            abi: FACTORY_REGISTRY_ABI,

            functionName: "isPoolFactoryApproved",

            args: [address],

            blockNumber

        }),

        publicClient.readContract({

            address,

            abi: CL_FACTORY_ABI,

            functionName: "tickSpacings",

            blockNumber

        }),

        publicClient.readContract({

            address,

            abi: CL_FACTORY_ABI,

            functionName: "allPoolsLength",

            blockNumber

        })

    ]);

    return {

        name,

        address: getAddress(address),

        blockNumber,

        approved,

        tickSpacings:
            validateTickSpacings(tickSpacings),

        totalPools

    };
}
