// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IntentExecutor} from "../src/IntentExecutor.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {IUniswapXReactor} from "../src/interfaces/IUniswapXReactor.sol";

contract IntentExecutorTest is Test {
    address constant REACTOR = address(0x1001);

    address constant SWAPPER = address(0x1002);

    address constant TOKEN_IN = address(0x1003);

    address constant TOKEN_OUT = address(0x1004);

    bytes32 constant ORDER_HASH = keccak256("test-order");

    function validate(uint256 orderAmount, uint256 planAmount, uint256 minimumOutput, bytes32 expectedHash)
        external
        view
        returns (uint256)
    {
        IUniswapXReactor.ResolvedOrder memory order;

        order.info.reactor = REACTOR;

        order.info.swapper = SWAPPER;

        order.info.deadline = block.timestamp + 60;

        order.hash = ORDER_HASH;

        order.input = IUniswapXReactor.InputToken({token: TOKEN_IN, amount: orderAmount, maxAmount: orderAmount});

        order.outputs = new IUniswapXReactor.OutputToken[](2);

        order.outputs[0] = IUniswapXReactor.OutputToken({token: TOKEN_OUT, amount: 990 ether, recipient: SWAPPER});

        order.outputs[1] =
            IUniswapXReactor.OutputToken({token: TOKEN_OUT, amount: 10 ether, recipient: address(0x1005)});

        ExecutionTypes.ExecutionPlan memory plan;

        plan.tokenIn = TOKEN_IN;

        plan.tokenOut = TOKEN_OUT;

        plan.amountIn = planAmount;

        plan.minAmountOut = minimumOutput;

        return IntentExecutor.validateResolvedOrder(order, plan, REACTOR, expectedHash);
    }

    function testValidOrderAccounting() public view {
        assertEq(this.validate(1000 ether, 1000 ether, 1010 ether, ORDER_HASH), 1000 ether);
    }

    function testRejectModifiedInput() public {
        vm.expectRevert(bytes("Input amount mismatch"));

        this.validate(1000 ether, 1100 ether, 1010 ether, ORDER_HASH);
    }

    function testRejectWrongOrderHash() public {
        vm.expectRevert(bytes("Unexpected order hash"));

        this.validate(1000 ether, 1000 ether, 1010 ether, bytes32(0));
    }

    function testRejectInsufficientSettlement() public {
        vm.expectRevert(bytes("Insufficient settlement minimum"));

        this.validate(1000 ether, 1000 ether, 999 ether, ORDER_HASH);
    }
}
