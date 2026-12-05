// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {RouteExecutorTest} from "./RouteExecutor.t.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

contract SecurityTest is RouteExecutorTest {
    function testUnauthorizedExecution() public {
        address stranger = makeAddr("stranger");

        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        executor.executeRoute(plan);
    }

    function testExpiredExecution() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        vm.warp(plan.deadline + 1);

        vm.expectRevert(bytes("Execution expired"));

        executor.executeRoute(plan);
    }

    function testRejectInvalidAllocation() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.routes[0].amountIn = 999 ether;

        vm.expectRevert(bytes("Allocation mismatch"));

        executor.executeRoute(plan);
    }

    function testRejectDisconnectedRoute() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.routes[0].hops[0].tokenIn = address(tokenC);

        vm.expectRevert(bytes("Disconnected route"));

        executor.executeRoute(plan);
    }

    function testRejectUnsupportedToken() public {
        executor.setAllowedToken(address(tokenB), false);

        vm.expectRevert(bytes("Token not allowed"));

        executor.executeRoute(makePlan());
    }

    function testRejectMissingSlippageProtection() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.routes[0].hops[0].minAmountOut = 0;

        vm.expectRevert(bytes("Missing slippage protection"));

        executor.executeRoute(plan);
    }

    function testRejectSlippage() public {
        uniswap.setRate(9000);

        vm.expectRevert(bytes("Mock slippage"));

        executor.executeRoute(makePlan());
    }

    function testAtomicRollback() public {
        uint256 beforeBalance = tokenA.balanceOf(address(this));

        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.minAmountOut = 1100 ether;

        vm.expectRevert();

        executor.executeRoute(plan);

        assertEq(tokenA.balanceOf(address(this)), beforeBalance);

        assertEq(tokenB.balanceOf(address(this)), 0);

        assertEq(tokenA.allowance(address(executor), address(uniswap)), 0);
    }

    function testRejectUnauthorizedWithdrawal() public {
        address stranger = makeAddr("stranger");

        tokenA.mint(address(executor), 100 ether);

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        executor.withdrawToken(address(tokenA), 100 ether);
    }
}
