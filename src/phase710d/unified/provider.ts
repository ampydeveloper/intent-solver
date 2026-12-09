import { verifyBaseChain } from "../slipstream/chain-reader";
import { readHistoricalBlock } from "../slipstream/block-reader";
import { getAddress } from "viem";

import { publicClient } from "../../blockchain/client";

import { assertHistoricalSimulation }
    from "../../phase710/simulation/config";

import { createSlipstreamProvider }
    from "../routing/slipstream-provider";

import type {
    HistoricalQuoteProvider
} from "../routing/types";

import { withRpcRetry }
    from "../slipstream/rpc-retry";

import { UNIFIED_CONFIG } from "./config";

import { UNI_QUOTER_ABI } from "./quote-abi";

import { quoteUniswapPool }
    from "./uniswap-provider";

import { quoteAerodromePool }
    from "./aerodrome-provider";

import { validateQuoteRequest }
    from "./quote-validation";

type SlipstreamPools =
    Parameters<typeof createSlipstreamProvider>[0];

export async function createUnifiedProvider(
    pools: SlipstreamPools,
    blockNumber: bigint,
    blockHash: string
): Promise<HistoricalQuoteProvider> {

    assertHistoricalSimulation();

    if (await verifyBaseChain() !== 8453) {
        throw new Error("Wrong chain");
    }

    const block = await readHistoricalBlock(blockNumber);

    if (block.hash !== blockHash) {
        throw new Error("Historical hash mismatch");
    }

    const factory = await withRpcRetry(() =>
        publicClient.readContract({
            address: UNIFIED_CONFIG.uniswap.quoter,
            abi: UNI_QUOTER_ABI,
            functionName: "factory",
            blockNumber
        })
    );

    if (
        getAddress(factory) !==
        UNIFIED_CONFIG.uniswap.factory
    ) {
        throw new Error("Uniswap Quoter factory mismatch");
    }

    const slipstream = await createSlipstreamProvider(
        pools,
        blockNumber,
        blockHash
    );

    return async (edge, amountIn) => {

        validateQuoteRequest(
            edge,
            amountIn,
            blockNumber,
            blockHash
        );

        switch (edge.protocol) {

            case "Uniswap V3":
                return quoteUniswapPool(edge, amountIn);

            case "Aerodrome":
                return quoteAerodromePool(edge, amountIn);

            case "Aerodrome Slipstream":
                return slipstream(edge, amountIn);

            default:
                throw new Error("Unsupported protocol");
        }
    };
}
