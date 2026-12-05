// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {RouteExecutor} from "./RouteExecutor.sol";

import {ExecutionTypes} from "./ExecutionTypes.sol";

import {IntentExecutor} from "./IntentExecutor.sol";

import {ProfitGuard} from "./ProfitGuard.sol";

import {IUniswapXReactor, IUniswapXCallback} from "./interfaces/IUniswapXReactor.sol";

contract AtomicIntentExecutor is RouteExecutor, IUniswapXCallback {
    using SafeERC20 for IERC20;

    address public immutable REACTOR;

    enum SettlementState {
        IDLE,
        WAITING_CALLBACK,
        EXECUTING_CALLBACK,
        CALLBACK_COMPLETE
    }

    SettlementState public settlementState;

    struct SettlementContext {
        bytes32 orderHash;
        bytes32 callbackHash;

        address tokenIn;
        address tokenOut;

        uint256 inputBalanceBefore;
        uint256 outputBalanceBefore;

        uint256 minimumProfit;
        uint256 requiredOutput;
        uint256 generatedOutput;
    }

    SettlementContext private context;

    event SettlementCompleted(
        bytes32 indexed orderHash,
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 generatedOutput,
        uint256 requiredOutput,
        uint256 profit
    );

    constructor(address reactor, address uniswapRouter, address aerodromeRouter, address aerodromeFactory)
        RouteExecutor(uniswapRouter, aerodromeRouter, aerodromeFactory)
    {
        require(reactor != address(0), "Zero reactor");

        require(reactor.code.length > 0, "Invalid reactor");

        REACTOR = reactor;

        settlementState = SettlementState.IDLE;
    }

    // ========================================
    // INITIATE SETTLEMENT
    // ========================================

    function settleIntent(
        IUniswapXReactor.SignedOrder calldata signedOrder,
        ExecutionTypes.ExecutionPlan calldata plan,
        bytes32 expectedOrderHash,
        uint256 minimumProfit
    ) external nonReentrant onlyOwner returns (uint256 profit) {
        require(settlementState == SettlementState.IDLE, "Settlement already active");

        require(expectedOrderHash != bytes32(0), "Invalid order hash");

        require(signedOrder.order.length > 0, "Empty order");

        require(signedOrder.sig.length > 0, "Empty signature");

        require(minimumProfit > 0, "Invalid minimum profit");

        _validatePlan(plan);

        bytes memory callbackData = abi.encode(plan);

        context.orderHash = expectedOrderHash;

        context.callbackHash = keccak256(callbackData);

        context.tokenIn = plan.tokenIn;

        context.tokenOut = plan.tokenOut;

        context.minimumProfit = minimumProfit;

        context.inputBalanceBefore = IERC20(plan.tokenIn).balanceOf(address(this));

        context.outputBalanceBefore = IERC20(plan.tokenOut).balanceOf(address(this));

        // Ensure no previous reactor allowance.
        IERC20(plan.tokenOut).forceApprove(REACTOR, 0);

        settlementState = SettlementState.WAITING_CALLBACK;

        // The trusted reactor validates the
        // signed order and transfers its input.
        IUniswapXReactor(REACTOR).executeWithCallback(signedOrder, callbackData);

        require(settlementState == SettlementState.CALLBACK_COMPLETE, "Callback not completed");

        // Remove remaining reactor allowance.
        IERC20(plan.tokenOut).forceApprove(REACTOR, 0);

        uint256 inputBalanceAfter = IERC20(plan.tokenIn).balanceOf(address(this));

        require(inputBalanceAfter == context.inputBalanceBefore, "Existing input balance changed");

        uint256 outputBalanceAfter = IERC20(plan.tokenOut).balanceOf(address(this));

        uint256 expectedFinalBalance = context.outputBalanceBefore + context.generatedOutput - context.requiredOutput;

        require(outputBalanceAfter == expectedFinalBalance, "Settlement balance mismatch");

        profit = ProfitGuard.verifyProfit(context.outputBalanceBefore, outputBalanceAfter, context.minimumProfit);

        emit SettlementCompleted(
            context.orderHash,
            context.tokenIn,
            context.tokenOut,
            context.generatedOutput,
            context.requiredOutput,
            profit
        );

        delete context;

        settlementState = SettlementState.IDLE;
    }

    // ========================================
    // AUTHENTICATED REACTOR CALLBACK
    // ========================================

    function reactorCallback(IUniswapXReactor.ResolvedOrder[] calldata resolvedOrders, bytes calldata callbackData)
        external
        override
    {
        require(msg.sender == REACTOR, "Unauthorized reactor");

        require(settlementState == SettlementState.WAITING_CALLBACK, "Unexpected callback");

        require(resolvedOrders.length == 1, "Unsupported order count");

        require(keccak256(callbackData) == context.callbackHash, "Callback data mismatch");

        // Consume callback permission before
        // making any external swap calls.
        settlementState = SettlementState.EXECUTING_CALLBACK;

        ExecutionTypes.ExecutionPlan memory plan = abi.decode(callbackData, (ExecutionTypes.ExecutionPlan));

        IUniswapXReactor.ResolvedOrder memory order = resolvedOrders[0];

        uint256 requiredOutput = IntentExecutor.validateResolvedOrder(order, plan, REACTOR, context.orderHash);

        require(plan.tokenIn == context.tokenIn && plan.tokenOut == context.tokenOut, "Unexpected plan tokens");

        // Prevent settlement outputs from
        // returning to this executor and being
        // incorrectly counted as trading profit.
        for (uint256 i = 0; i < order.outputs.length; ++i) {
            require(order.outputs[i].recipient != address(this), "Unsupported output recipient");
        }

        uint256 inputBalance = IERC20(plan.tokenIn).balanceOf(address(this));

        require(inputBalance == context.inputBalanceBefore + plan.amountIn, "Incorrect received input");

        require(
            IERC20(plan.tokenOut).balanceOf(address(this)) == context.outputBalanceBefore, "Unexpected starting output"
        );

        // Execute the approved route.
        uint256 generatedOutput = _executePlan(plan);

        require(generatedOutput >= requiredOutput + context.minimumProfit, "Insufficient settlement profit");

        require(
            IERC20(plan.tokenIn).balanceOf(address(this)) == context.inputBalanceBefore, "Input balance not preserved"
        );

        require(
            IERC20(plan.tokenOut).balanceOf(address(this)) == context.outputBalanceBefore + generatedOutput,
            "Unexpected generated output"
        );

        context.requiredOutput = requiredOutput;

        context.generatedOutput = generatedOutput;

        // Approve only the exact total needed
        // for customer and protocol settlement.
        IERC20(plan.tokenOut).forceApprove(REACTOR, requiredOutput);

        settlementState = SettlementState.CALLBACK_COMPLETE;
    }
}
