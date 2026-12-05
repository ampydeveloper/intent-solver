// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IUniswapQuoterV2 {
    struct QuoteExactInputSingleParams {


        address tokenIn;
        address tokenOut;

        uint256 amountIn;

        uint24 fee;

        uint160 sqrtPriceLimitX96;
    }

    function quoteExactInputSingle(QuoteExactInputSingleParams calldata params)
        external
        returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate);
}

interface IUniswapV3Factory {
    function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool);
}

interface IAerodromeQuoteRouter {
    struct Route {


        address from;
        address to;

        bool stable;

        address factory;
    }

    function getAmountsOut(uint256 amountIn, Route[] calldata routes) external view returns (uint256[] memory amounts);
}

interface IReactorMetadata {
    function permit2() external view returns (address);
}

interface IERC20MetadataFork {
    function decimals() external view returns (uint8);

    function symbol() external view returns (string memory);
}
