import {
    parseAbi,
    type Hex
} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import { FEE_CONFIG } from "./config";

const GAS_ORACLE_ABI = parseAbi([

    "function getL1Fee(bytes) view returns (uint256)",

    "function getOperatorFee(uint256) view returns (uint256)"

]);

export async function verifyGasOracle(
    blockNumber: bigint
): Promise<void> {

    if (
        await publicClient.getChainId() !==
        FEE_CONFIG.chainId
    ) {
        throw new Error("Wrong blockchain");
    }

    const code = await publicClient.getBytecode({

        address: FEE_CONFIG.gasPriceOracle,

        blockNumber

    });

    if (!code || code === "0x") {
        throw new Error(
            "Historical gas oracle unavailable"
        );
    }
}

export async function estimateL1Fee(

    envelope: Hex,

    blockNumber: bigint

): Promise<bigint | null> {

    try {

        return await publicClient.readContract({

            address: FEE_CONFIG.gasPriceOracle,

            abi: GAS_ORACLE_ABI,

            functionName: "getL1Fee",

            args: [envelope],

            blockNumber

        });

    } catch {

        return null;

    }
}

export async function estimateOperatorFee(

    estimatedGasUsed: bigint,

    blockNumber: bigint

): Promise<bigint | null> {

    try {

        return await publicClient.readContract({

            address: FEE_CONFIG.gasPriceOracle,

            abi: GAS_ORACLE_ABI,

            functionName: "getOperatorFee",

            args: [estimatedGasUsed],

            blockNumber

        });

    } catch {

        return null;

    }
}
