// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

library ExecutionTypes {
    enum Dex {

        UNISWAP_V3,

        AERODROME
    }

    struct SwapHop {


        Dex dex;

        address tokenIn;

        address tokenOut;

        uint24 fee;

        bool stable;

        uint256 minAmountOut;
    }

    struct Route {


        uint256 amountIn;

        SwapHop[] hops;
    }

    struct ExecutionPlan {


        address tokenIn;

        address tokenOut;

        uint256 amountIn;

        uint256 minAmountOut;

        uint256 deadline;

        Route[] routes;
    }
}
