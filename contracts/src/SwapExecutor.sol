// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {ExecutionTypes} from "./ExecutionTypes.sol";

import {IUniswapRouter} from "./interfaces/IUniswapRouter.sol";

import {IAerodromeRouter} from "./interfaces/IAerodromeRouter.sol";

abstract contract SwapExecutor {
    using SafeERC20 for IERC20;

    // Approved protocol addresses
    address public immutable UNISWAP_ROUTER;

    address public immutable AERODROME_ROUTER;

    address public immutable AERODROME_FACTORY;

    // Approved trading tokens
    mapping(address => bool) public allowedTokens;

    // Events
    event SwapExecuted(
        ExecutionTypes.Dex dex, address indexed tokenIn, address indexed tokenOut, uint256 amountIn, uint256 amountOut
    );

    // Constructor
    constructor(address uniswapRouter, address aerodromeRouter, address aerodromeFactory) {
        // Explicit zero-address validation
        require(uniswapRouter != address(0), "Zero Uniswap router");

        require(aerodromeRouter != address(0), "Zero Aerodrome router");

        require(aerodromeFactory != address(0), "Zero Aerodrome factory");

        // Verify contract bytecode exists
        require(uniswapRouter.code.length > 0, "Invalid Uniswap router");

        require(aerodromeRouter.code.length > 0, "Invalid Aerodrome router");

        require(aerodromeFactory.code.length > 0, "Invalid Aerodrome factory");

        UNISWAP_ROUTER = uniswapRouter;

        AERODROME_ROUTER = aerodromeRouter;

        AERODROME_FACTORY = aerodromeFactory;
    }

    // Execute a single swap hop
    function _executeSwap(ExecutionTypes.SwapHop memory hop, uint256 amountIn, uint256 deadline)
        internal
        returns (uint256 amountOut)
    {
        // Validate execution deadline
        require(block.timestamp <= deadline, "Execution expired");

        // Validate token addresses
        require(hop.tokenIn != address(0) && hop.tokenOut != address(0), "Zero token address");

        // Validate approved tokens
        require(allowedTokens[hop.tokenIn] && allowedTokens[hop.tokenOut], "Token not allowed");

        require(hop.tokenIn != hop.tokenOut, "Identical tokens");

        // Validate amounts and slippage protection
        require(amountIn > 0 && hop.minAmountOut > 0, "Invalid swap amounts");

        IERC20 inputToken = IERC20(hop.tokenIn);

        IERC20 outputToken = IERC20(hop.tokenOut);

        // Snapshot balances before execution
        uint256 inputBefore = inputToken.balanceOf(address(this));

        uint256 outputBefore = outputToken.balanceOf(address(this));

        require(inputBefore >= amountIn, "Insufficient input");

        address router;

        uint256 reportedOutput;

        // ========================================
        // UNISWAP V3 EXECUTION
        // ========================================

        if (hop.dex == ExecutionTypes.Dex.UNISWAP_V3) {
            router = UNISWAP_ROUTER;

            // Validate supported fee tiers
            require(hop.fee == 100 || hop.fee == 500 || hop.fee == 3000 || hop.fee == 10000, "Unsupported fee tier");

            // Approve only the required input
            inputToken.forceApprove(router, amountIn);

            // Execute swap and capture return value
            reportedOutput = IUniswapRouter(router)
                .exactInputSingle(
                    IUniswapRouter.ExactInputSingleParams({
                        tokenIn: hop.tokenIn,
                        tokenOut: hop.tokenOut,
                        fee: hop.fee,
                        recipient: address(this),
                        amountIn: amountIn,
                        amountOutMinimum: hop.minAmountOut,
                        sqrtPriceLimitX96: 0
                    })
                );

            // ========================================
            // AERODROME EXECUTION
            // ========================================
        } else if (hop.dex == ExecutionTypes.Dex.AERODROME) {
            router = AERODROME_ROUTER;

            // Approve only the required input
            inputToken.forceApprove(router, amountIn);

            // Build single-hop Aerodrome route
            IAerodromeRouter.Route[] memory routes = new IAerodromeRouter.Route[](1);

            routes[0] = IAerodromeRouter.Route({
                from: hop.tokenIn, to: hop.tokenOut, stable: hop.stable, factory: AERODROME_FACTORY
            });

            // Execute swap and capture return values
            uint256[] memory amounts = IAerodromeRouter(router)
                .swapExactTokensForTokens(amountIn, hop.minAmountOut, routes, address(this), deadline);

            // Validate router response
            require(amounts.length == 2, "Invalid router response");

            require(amounts[0] == amountIn, "Router input mismatch");

            reportedOutput = amounts[1];
        } else {
            revert("Unsupported DEX");
        }

        // ========================================
        // ALLOWANCE CLEANUP
        // ========================================

        // Remove remaining router allowance
        inputToken.forceApprove(router, 0);

        // ========================================
        // POST-SWAP BALANCE VALIDATION
        // ========================================

        uint256 inputAfter = inputToken.balanceOf(address(this));

        uint256 outputAfter = outputToken.balanceOf(address(this));

        // Ensure exact input amount was consumed
        require(inputAfter <= inputBefore && inputBefore - inputAfter == amountIn, "Unexpected input spent");

        // Protect existing output token balance
        require(outputAfter >= outputBefore, "Output balance decreased");

        // Calculate actual received output
        amountOut = outputAfter - outputBefore;

        // Compare router response with actual balance
        require(reportedOutput == amountOut, "Router output mismatch");

        // Enforce minimum output
        require(amountOut >= hop.minAmountOut, "Insufficient swap output");

        // ========================================
        // EXECUTION EVENT
        // ========================================

        emit SwapExecuted(hop.dex, hop.tokenIn, hop.tokenOut, amountIn, amountOut);

        return amountOut;
    }
}
