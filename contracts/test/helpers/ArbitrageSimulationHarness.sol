// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {SwapExecutor} from "../../src/SwapExecutor.sol";
import {ExecutionTypes} from "../../src/ExecutionTypes.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract ArbitrageSimulationHarness is SwapExecutor, ReentrancyGuard {
    address public immutable controller;

    event CycleSimulated(address indexed token, uint256 input, uint256 output);

    modifier onlyController() {
        require(msg.sender == controller, "Unauthorized");
        _;
    }

    constructor(address uniRouter, address aeroRouter, address aeroFactory)
        SwapExecutor(uniRouter, aeroRouter, aeroFactory)
    {
        controller = msg.sender;
    }

    function allowToken(address token) external onlyController {
        require(token.code.length > 0, "Invalid token");

        allowedTokens[token] = true;
    }

    function simulateCycle(ExecutionTypes.SwapHop[] calldata hops, uint256 amountIn, uint256 deadline)
        external
        onlyController
        nonReentrant
        returns (uint256 amountOut, int256 grossProfit)
    {
        require(block.chainid == 8453, "Wrong chain");
        require(hops.length >= 2, "Too few hops");
        require(hops.length <= 3, "Too many hops");
        require(amountIn > 0, "Invalid input");
        require(block.timestamp <= deadline, "Expired");

        address base = hops[0].tokenIn;

        require(hops[hops.length - 1].tokenOut == base, "Not circular");

        uint256 beforeBalance = IERC20(base).balanceOf(address(this));

        require(beforeBalance >= amountIn, "Insufficient capital");

        address currentToken = base;
        uint256 currentAmount = amountIn;

        for (uint256 i; i < hops.length; ++i) {
            require(hops[i].tokenIn == currentToken, "Disconnected route");

            if (i < hops.length - 1) {
                require(hops[i].tokenOut != base, "Premature cycle");
            }

            currentAmount = _executeSwap(hops[i], currentAmount, deadline);

            currentToken = hops[i].tokenOut;
        }

        uint256 afterBalance = IERC20(base).balanceOf(address(this));

        require(afterBalance == beforeBalance - amountIn + currentAmount, "Balance mismatch");

        require(
            currentAmount <= uint256(type(int256).max) && amountIn <= uint256(type(int256).max), "Accounting overflow"
        );

        amountOut = currentAmount;

        grossProfit = int256(amountOut) - int256(amountIn);

        emit CycleSimulated(base, amountIn, amountOut);
    }
}
