
import { publicClient }
    from "../blockchain/client";

import { CONFIG } from "./config";

export function ceilDiv(
    numerator: bigint,
    denominator: bigint
): bigint {

    if (
        numerator < 0n ||
        denominator <= 0n
    ) {
        throw new Error(
            "Invalid ceilDiv arguments"
        );
    }

    return (
        numerator + denominator - 1n
    ) / denominator;
}

export async function getBufferedGasPrice():
    Promise<bigint> {

    const gasPrice =
        await publicClient.getGasPrice();

    return ceilDiv(
        gasPrice *
        (
            10000n +
            CONFIG.gasPriceBufferBps
        ),
        10000n
    );
}

export function estimateGasWei(
    gasUnits: bigint,
    gasPrice: bigint
): bigint {

    return gasUnits * gasPrice;
}
