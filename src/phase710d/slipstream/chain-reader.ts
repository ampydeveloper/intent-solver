import { publicClient }
    from "../../blockchain/client";

import { withRpcRetry }
    from "./rpc-retry";

export async function verifyBaseChain() {

    const chainId = await withRpcRetry(
        () => publicClient.getChainId(),
        {
            attempts: 5,
            initialDelayMs: 1500,
            maximumDelayMs: 15000
        }
    );

    if (chainId !== 8453) {
        throw new Error(
            `Unexpected chain ID: ${chainId}`
        );
    }

    return chainId;
}
