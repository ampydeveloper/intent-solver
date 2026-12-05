// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {SwapExecutor} from "./SwapExecutor.sol";

import {ExecutionTypes} from "./ExecutionTypes.sol";

import {ProfitGuard} from "./ProfitGuard.sol";

contract RouteExecutor is

    Ownable,
    ReentrancyGuard,
    SwapExecutor
{
    using SafeERC20 for IERC20;

    uint256 public constant MAX_HOPS = 3;

    uint256 public constant MAX_ROUTES = 4;

    event RouteCompleted(address indexed tokenIn, address indexed tokenOut, uint256 amountIn, uint256 amountOut);

    constructor(address uniswapRouter, address aerodromeRouter, address aerodromeFactory)
        Ownable(msg.sender)
        SwapExecutor(uniswapRouter, aerodromeRouter, aerodromeFactory)
    {}

    function setAllowedToken(address token, bool allowed) external nonReentrant onlyOwner {
        require(token.code.length > 0, "Invalid token");

        allowedTokens[token] = allowed;
    }

    function _validatePlan(ExecutionTypes.ExecutionPlan memory plan) internal view {
        require(block.timestamp <= plan.deadline, "Execution expired");

        require(plan.tokenIn != plan.tokenOut, "Identical tokens");

        require(allowedTokens[plan.tokenIn] && allowedTokens[plan.tokenOut], "Token not allowed");

        require(plan.amountIn > 0 && plan.minAmountOut > 0, "Invalid plan amounts");

        require(plan.routes.length > 0 && plan.routes.length <= MAX_ROUTES, "Invalid route count");

        uint256 totalAllocated = 0;

        for (uint256 i; i < plan.routes.length; ++i) {
            ExecutionTypes.Route memory route = plan.routes[i];

            require(route.amountIn > 0, "Empty allocation");

            require(route.hops.length > 0 && route.hops.length <= MAX_HOPS, "Invalid hop count");

            address currentToken = plan.tokenIn;

            for (uint256 j; j < route.hops.length; ++j) {
                ExecutionTypes.SwapHop memory hop = route.hops[j];

                require(hop.tokenIn == currentToken, "Disconnected route");

                require(allowedTokens[hop.tokenOut], "Token not allowed");

                require(hop.minAmountOut > 0, "Missing slippage protection");

                // Reject repeated tokens.
                require(hop.tokenOut != plan.tokenIn, "Repeated input token");

                for (uint256 k; k < j; ++k) {
                    require(hop.tokenOut != route.hops[k].tokenOut, "Repeated route token");
                }

                currentToken = hop.tokenOut;
            }

            require(currentToken == plan.tokenOut, "Invalid output token");

            totalAllocated += route.amountIn;
        }

        require(totalAllocated == plan.amountIn, "Allocation mismatch");
    }

    function _executePlan(ExecutionTypes.ExecutionPlan memory plan) internal returns (uint256 totalOutput) {
        _validatePlan(plan);

        uint256 inputBefore = IERC20(plan.tokenIn).balanceOf(address(this));

        uint256 outputBefore = IERC20(plan.tokenOut).balanceOf(address(this));

        require(inputBefore >= plan.amountIn, "Insufficient plan input");

        for (uint256 i; i < plan.routes.length; ++i) {
            ExecutionTypes.Route memory route = plan.routes[i];

            uint256 currentAmount = route.amountIn;

            for (uint256 j; j < route.hops.length; ++j) {
                currentAmount = _executeSwap(route.hops[j], currentAmount, plan.deadline);
            }

            totalOutput += currentAmount;
        }

        uint256 inputAfter = IERC20(plan.tokenIn).balanceOf(address(this));

        uint256 outputAfter = IERC20(plan.tokenOut).balanceOf(address(this));

        require(inputAfter == inputBefore - plan.amountIn, "Unexpected plan input");

        require(outputAfter >= outputBefore && outputAfter - outputBefore == totalOutput, "Unexpected plan output");

        ProfitGuard.verifyOutput(totalOutput, plan.minAmountOut);

        emit RouteCompleted(plan.tokenIn, plan.tokenOut, plan.amountIn, totalOutput);
    }

    // Owner-funded route execution.
    // This does not establish trading profit.
    function executeRoute(ExecutionTypes.ExecutionPlan calldata plan)
        external
        nonReentrant
        onlyOwner
        returns (uint256 amountOut)
    {
        _validatePlan(plan);

        IERC20 inputToken = IERC20(plan.tokenIn);

        uint256 beforeBalance = inputToken.balanceOf(address(this));

        inputToken.safeTransferFrom(msg.sender, address(this), plan.amountIn);

        require(inputToken.balanceOf(address(this)) == beforeBalance + plan.amountIn, "Unsupported input token");

        amountOut = _executePlan(plan);

        IERC20(plan.tokenOut).safeTransfer(msg.sender, amountOut);
    }

    function withdrawToken(address token, uint256 amount) external nonReentrant onlyOwner {
        require(token != address(0), "Invalid token");

        IERC20(token).safeTransfer(owner(), amount);
    }
}
