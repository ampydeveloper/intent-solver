// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

library MultiProtocolTypes {
    enum Protocol {
        UNISWAP_V3,
        AERODROME,
        SLIPSTREAM
    }

    struct Hop {
        Protocol protocol;

        address factory;
        address pool;

        address tokenIn;
        address tokenOut;

        uint24 fee;
        int24 tickSpacing;
        bool stable;

        uint256 expectedAmountIn;
        uint256 expectedAmountOut;
        uint256 minAmountOut;
    }

    struct Plan {
        uint256 chainId;
        uint256 blockNumber;
        bytes32 blockHash;

        address baseToken;

        uint256 amountIn;
        uint256 expectedAmountOut;
        uint256 deadline;

        Hop[] hops;
    }

    struct HopResult {
        address pool;

        uint256 actualAmountIn;
        uint256 actualAmountOut;

        bool fullInputConsumed;
    }

    struct ReplayResult {
        uint256 amountIn;
        uint256 amountOut;

        int256 grossProfit;

        uint256 measuredGas;

        bool fullInputConsumed;
        bool quoteMatched;

        HopResult[] hops;
    }
}
