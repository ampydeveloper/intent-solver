// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ExecutionTypes} from "./ExecutionTypes.sol";

import {IUniswapXReactor} from "./interfaces/IUniswapXReactor.sol";

library IntentExecutor {
    function validateResolvedOrder(
        IUniswapXReactor.ResolvedOrder memory order,
        ExecutionTypes.ExecutionPlan memory plan,
        address expectedReactor,
        bytes32 expectedOrderHash
    ) internal view returns (uint256 requiredOutput) {
        require(expectedReactor != address(0), "Invalid reactor");

        require(order.info.reactor == expectedReactor, "Unexpected reactor");

        require(order.hash == expectedOrderHash, "Unexpected order hash");

        require(order.info.swapper != address(0), "Invalid swapper");

        require(block.timestamp <= order.info.deadline, "Order expired");

        require(order.input.token == plan.tokenIn, "Input token mismatch");

        require(order.input.amount == plan.amountIn, "Input amount mismatch");

        require(order.input.amount <= order.input.maxAmount, "Input exceeds maximum");

        require(order.outputs.length > 0, "Missing outputs");

        for (uint256 i; i < order.outputs.length; ++i) {
            require(order.outputs[i].token == plan.tokenOut, "Unsupported output token");

            require(order.outputs[i].recipient != address(0), "Invalid recipient");

            requiredOutput += order.outputs[i].amount;
        }

        require(requiredOutput > 0, "Invalid required output");

        require(plan.minAmountOut >= requiredOutput, "Insufficient settlement minimum");
    }
}
