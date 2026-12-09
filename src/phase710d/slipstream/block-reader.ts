import { publicClient }
    from "../../blockchain/client";

import { withRpcRetry }
    from "./rpc-retry";

export async function readHistoricalBlock(
    blockNumber: bigint
) {
    if (blockNumber <= 0n) {
        throw new Error("Invalid historical block");
    }

    const block = await withRpcRetry(
        () => publicClient.getBlock({
            blockNumber
        }),
        {
            attempts: 5,
            initialDelayMs: 1500,
            maximumDelayMs: 15000
        }
    );

    if (
        !block.hash ||
        block.number !== blockNumber
    ) {
        throw new Error("Invalid historical block response");
    }

    return block;
}
