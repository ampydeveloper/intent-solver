import {

    parseAbi,

    getAddress,

    type Address

} from "viem";

import {
    publicClient
} from "../../blockchain/client";

import {
    withRpcRetry
} from "./rpc-retry";

const POOL_STATE_ABI = parseAbi([

    "function slot0() view returns (uint160 sqrtPriceX96,int24 tick,uint16 observationIndex,uint16 observationCardinality,uint16 observationCardinalityNext,bool unlocked)",

    "function liquidity() view returns (uint128)",

    "function fee() view returns (uint24)",

    "function tickSpacing() view returns (int24)",

    "function factory() view returns (address)"

]);

export async function readPoolState(

    address: Address,

    blockNumber: bigint

) {

    if (blockNumber <= 0n) {
        throw new Error("Invalid historical block");
    }

    address = getAddress(address);

    const [

        slot0,

        liquidity,

        fee,

        tickSpacing,

        factory

    ] = await withRpcRetry(() => Promise.all([

        publicClient.readContract({

            address,

            abi: POOL_STATE_ABI,

            functionName: "slot0",

            blockNumber

        }),

        publicClient.readContract({

            address,

            abi: POOL_STATE_ABI,

            functionName: "liquidity",

            blockNumber

        }),

        publicClient.readContract({

            address,

            abi: POOL_STATE_ABI,

            functionName: "fee",

            blockNumber

        }),

        publicClient.readContract({

            address,

            abi: POOL_STATE_ABI,

            functionName: "tickSpacing",

            blockNumber

        }),

        publicClient.readContract({

            address,

            abi: POOL_STATE_ABI,

            functionName: "factory",

            blockNumber

        })

    ]));

    const [
        sqrtPriceX96,
        tick,
        observationIndex,
        observationCardinality,
        observationCardinalityNext,
        unlocked
    ] = slot0;

    if (sqrtPriceX96 <= 0n) {
        throw new Error("Uninitialized pool");
    }

    if (fee < 0 || fee >= 1000000) {
        throw new Error("Invalid pool fee");
    }

    if (tick < -887272 || tick > 887272) {
        throw new Error("Invalid pool tick");
    }

    if (tickSpacing <= 0) {
        throw new Error("Invalid tick spacing");
    }

    return {

        address,

        factory: getAddress(factory),

        blockNumber,

        sqrtPriceX96,

        tick,

        tickSpacing,

        liquidity,

        fee,

        feeBps: fee / 100,

        observationIndex,

        observationCardinality,

        observationCardinalityNext,

        unlocked,

        active: liquidity > 0n

    };
}
