// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {MultiProtocolTypes} from "./MultiProtocolTypes.sol";

import {HistoricalPoolVerifier} from "./HistoricalPoolVerifier.sol";

import {SlipstreamRouterRegistry} from "./SlipstreamRouterRegistry.sol";

import {ISlipstreamRouter} from "./ISlipstreamRouter.sol";

library SlipstreamExecutionAdapter {
    using SafeERC20 for IERC20;

    function execute(MultiProtocolTypes.Hop memory hop, uint256 amountIn, uint256 deadline)
        internal
        returns (uint256 amountOut)
    {
        require(block.chainid == 8453, "Wrong chain");

        require(hop.protocol == MultiProtocolTypes.Protocol.SLIPSTREAM, "Wrong protocol");

        require(block.timestamp <= deadline, "Execution expired");

        require(amountIn > 0 && amountIn <= uint256(type(int256).max), "Invalid input amount");

        require(amountIn == hop.expectedAmountIn, "Quoted input mismatch");

        HistoricalPoolVerifier.verify(hop);

        address router = SlipstreamRouterRegistry.verifiedRouter(hop.factory);

        IERC20 inputToken = IERC20(hop.tokenIn);

        IERC20 outputToken = IERC20(hop.tokenOut);

        uint256 inputBefore = inputToken.balanceOf(address(this));

        uint256 outputBefore = outputToken.balanceOf(address(this));

        require(inputBefore >= amountIn, "Insufficient input balance");

        require(inputToken.allowance(address(this), router) == 0, "Unexpected existing allowance");

        inputToken.forceApprove(router, amountIn);

        uint256 reportedOutput = ISlipstreamRouter(router)
            .exactInputSingle(
                ISlipstreamRouter.SlipstreamExactInputSingleParams({
                    tokenIn: hop.tokenIn,
                    tokenOut: hop.tokenOut,
                    tickSpacing: hop.tickSpacing,
                    recipient: address(this),
                    deadline: deadline,
                    amountIn: amountIn,
                    amountOutMinimum: hop.minAmountOut,
                    sqrtPriceLimitX96: 0
                })
            );

        inputToken.forceApprove(router, 0);

        uint256 inputAfter = inputToken.balanceOf(address(this));

        uint256 outputAfter = outputToken.balanceOf(address(this));

        require(inputAfter <= inputBefore, "Input balance increased");

        require(inputBefore - inputAfter == amountIn, "Incomplete input consumption");

        require(outputAfter >= outputBefore, "Output balance decreased");

        amountOut = outputAfter - outputBefore;

        require(amountOut == reportedOutput, "Router output mismatch");

        require(amountOut >= hop.minAmountOut, "Insufficient output");

        require(inputToken.allowance(address(this), router) == 0, "Allowance cleanup failed");
    }
}
