// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MultiProtocolTypes} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {AtomicMultiProtocolHarness} from "./helpers/multiprotocol/AtomicMultiProtocolHarness.sol";

contract AtomicMultiProtocolForkTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address constant WETH = 0x4200000000000000000000000000000000000006;

    address constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    address constant INITIAL_FACTORY = 0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A;

    address constant SECOND_FACTORY = 0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a;

    address constant THIRD_FACTORY = 0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef;

    address constant UNI_FACTORY = 0x33128a8fC17869897dcE68Ed026d694621f6FDfD;

    address constant INITIAL_POOL = 0xb2cc224c1c9feE385f8ad6a55b4d94E92359DC59;

    address constant SECOND_POOL = 0xc758d81B9b81A6FCDAd075bD471874A2c46B54e0;

    address constant THIRD_POOL = 0x3FE04A59Ebd38cF06080a6F60a98D124eb59392A;

    address constant UNI_POOL = 0xb4CB800910B228ED3d0834cF79D697127BBB00e5;

    uint256 constant HISTORICAL_BLOCK = 66961043;

    bytes32 constant HISTORICAL_HASH = 0xa8287c9895da0cde05faa4855329c4d6414e5bbbfe633be7fd2c5b5829ebefa1;

    uint256 constant INPUT = 1_000000;

    uint256 constant INTERMEDIATE_OUTPUT = 692793639688004;

    AtomicMultiProtocolHarness harness;

    function setUp() public {
        require(
            keccak256(bytes(vm.envString("EXECUTION_MODE"))) == keccak256(bytes("simulation")), "Simulation required"
        );

        require(!vm.envBool("ENABLE_AUTO_EXECUTION"), "Auto execution disabled");

        require(!vm.envBool("ENABLE_FLASH_LOANS"), "Flash loans disabled");

        vm.createSelectFork(vm.envString("BASE_RPC_URL"), HISTORICAL_BLOCK);

        assertEq(block.chainid, 8453);

        assertEq(block.number, HISTORICAL_BLOCK);

        harness = new AtomicMultiProtocolHarness();
    }

    function firstHop() internal pure returns (MultiProtocolTypes.Hop memory hop) {
        hop.protocol = MultiProtocolTypes.Protocol.SLIPSTREAM;

        hop.factory = SECOND_FACTORY;

        hop.pool = SECOND_POOL;

        hop.tokenIn = USDC;

        hop.tokenOut = WETH;

        hop.tickSpacing = 50;

        hop.expectedAmountIn = INPUT;

        hop.expectedAmountOut = INTERMEDIATE_OUTPUT;

        hop.minAmountOut = INTERMEDIATE_OUTPUT - INTERMEDIATE_OUTPUT * 50 / 10000;
    }

    function buildPlan(uint256 candidate) internal view returns (MultiProtocolTypes.Plan memory plan) {
        plan.chainId = 8453;

        plan.blockNumber = HISTORICAL_BLOCK;

        plan.blockHash = HISTORICAL_HASH;

        plan.baseToken = USDC;

        plan.amountIn = INPUT;

        plan.deadline = block.timestamp + 60;

        plan.hops = new MultiProtocolTypes.Hop[](2);

        plan.hops[0] = firstHop();

        MultiProtocolTypes.Hop memory second;

        second.tokenIn = WETH;

        second.tokenOut = USDC;

        second.expectedAmountIn = INTERMEDIATE_OUTPUT;

        if (candidate == 1) {
            second.protocol = MultiProtocolTypes.Protocol.SLIPSTREAM;

            second.factory = INITIAL_FACTORY;

            second.pool = INITIAL_POOL;

            second.tickSpacing = 100;

            second.expectedAmountOut = 1_000022;
        } else if (candidate == 2) {
            second.protocol = MultiProtocolTypes.Protocol.SLIPSTREAM;

            second.factory = THIRD_FACTORY;

            second.pool = THIRD_POOL;

            second.tickSpacing = 50;

            second.expectedAmountOut = 1_000039;
        } else if (candidate == 3) {
            second.protocol = MultiProtocolTypes.Protocol.UNISWAP_V3;

            second.factory = UNI_FACTORY;

            second.pool = UNI_POOL;

            second.fee = 100;

            second.expectedAmountOut = 1_000044;
        } else {
            revert("Invalid candidate");
        }

        second.minAmountOut = second.expectedAmountOut - second.expectedAmountOut * 50 / 10000;

        plan.hops[1] = second;

        plan.expectedAmountOut = second.expectedAmountOut;
    }

    function fundHarness() internal {
        deal(USDC, address(harness), 100_000000);

        deal(WETH, address(harness), 0.1 ether);

        deal(AERO, address(harness), 10 ether);
    }

    function verifyCandidate(uint256 candidate) internal {
        MultiProtocolTypes.Plan memory plan = buildPlan(candidate);

        fundHarness();

        uint256 gasBefore = gasleft();

        MultiProtocolTypes.ReplayResult memory result = harness.simulateCycle(plan);

        uint256 externalCallGas = gasBefore - gasleft();

        assertEq(result.amountIn, INPUT);

        assertEq(result.amountOut, plan.expectedAmountOut);

        assertTrue(result.fullInputConsumed);

        assertTrue(result.quoteMatched);

        assertEq(result.grossProfit, int256(plan.expectedAmountOut) - int256(INPUT));

        assertEq(result.hops.length, 2);

        assertTrue(result.hops[0].fullInputConsumed);

        assertTrue(result.hops[1].fullInputConsumed);

        assertEq(result.hops[0].actualAmountIn, INPUT);

        assertEq(result.hops[0].actualAmountOut, INTERMEDIATE_OUTPUT);

        assertEq(result.hops[1].actualAmountIn, INTERMEDIATE_OUTPUT);

        assertEq(result.hops[1].actualAmountOut, result.amountOut);

        assertEq(IERC20(USDC).balanceOf(address(harness)), 100_000000 - INPUT + result.amountOut);

        assertEq(IERC20(WETH).balanceOf(address(harness)), 0.1 ether);

        assertEq(IERC20(AERO).balanceOf(address(harness)), 10 ether);

        assertGt(result.measuredGas, 0);

        emit log_named_uint("CANDIDATE", candidate);

        emit log_named_uint("REPLAY_BLOCK", block.number);

        emit log_named_uint("REPLAY_INPUT", result.amountIn);

        emit log_named_uint("REPLAY_EXPECTED_OUTPUT", plan.expectedAmountOut);

        emit log_named_uint("REPLAY_ACTUAL_OUTPUT", result.amountOut);

        emit log_named_int("REPLAY_GROSS", result.grossProfit);

        emit log_named_uint("REPLAY_INTERNAL_GAS", result.measuredGas);

        emit log_named_uint("REPLAY_CALL_GAS", externalCallGas);
    }

    function testCandidateSecondToInitial() public {
        verifyCandidate(1);
    }

    function testCandidateSecondToThird() public {
        verifyCandidate(2);
    }

    function testCandidateSecondToUniswap() public {
        verifyCandidate(3);
    }

    function testUnauthorizedCaller() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        vm.expectRevert("Unauthorized");

        vm.prank(address(0x1234));

        harness.simulateCycle(plan);
    }

    function testWrongChain() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.chainId = 1;

        vm.expectRevert("Wrong chain");

        harness.simulateCycle(plan);
    }

    function testWrongHistoricalBlock() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.blockNumber += 1;

        vm.expectRevert("Historical block mismatch");

        harness.simulateCycle(plan);
    }

    function testMissingBlockHash() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.blockHash = bytes32(0);

        vm.expectRevert("Missing block hash");

        harness.simulateCycle(plan);
    }

    function testExpiredPlan() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.deadline = block.timestamp - 1;

        vm.expectRevert("Execution expired");

        harness.simulateCycle(plan);
    }

    function testInsufficientCapital() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        vm.expectRevert("Insufficient capital");

        harness.simulateCycle(plan);
    }

    function testExcessiveCapital() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.amountIn = 10_001_000000;

        vm.expectRevert("Invalid capital");

        harness.simulateCycle(plan);
    }

    function testDisconnectedAmounts() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.hops[1].expectedAmountIn += 1;

        vm.expectRevert("Disconnected quoted amounts");

        harness.simulateCycle(plan);
    }

    function testDisconnectedRoute() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.hops[1].tokenIn = AERO;

        vm.expectRevert("Disconnected route");

        harness.simulateCycle(plan);
    }

    function testRepeatedPool() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.hops[1].pool = SECOND_POOL;

        vm.expectRevert("Repeated pool");

        harness.simulateCycle(plan);
    }

    function testInvalidSlippage() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.hops[0].minAmountOut = 1;

        vm.expectRevert("Invalid slippage protection");

        harness.simulateCycle(plan);
    }

    function testFinalQuoteMismatch() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        plan.expectedAmountOut += 1;

        vm.expectRevert("Final quote mismatch");

        harness.simulateCycle(plan);
    }

    function testSecondHopRollback() public {
        MultiProtocolTypes.Plan memory plan = buildPlan(3);

        fundHarness();

        plan.hops[1].expectedAmountOut += 1;

        plan.hops[1].minAmountOut = plan.hops[1].expectedAmountOut;

        plan.expectedAmountOut = plan.hops[1].expectedAmountOut;

        uint256 usdcBefore = IERC20(USDC).balanceOf(address(harness));

        uint256 wethBefore = IERC20(WETH).balanceOf(address(harness));

        uint256 aeroBefore = IERC20(AERO).balanceOf(address(harness));

        uint256 poolUsdcBefore = IERC20(USDC).balanceOf(SECOND_POOL);

        uint256 poolWethBefore = IERC20(WETH).balanceOf(SECOND_POOL);

        vm.expectRevert();

        harness.simulateCycle(plan);

        assertEq(IERC20(USDC).balanceOf(address(harness)), usdcBefore);

        assertEq(IERC20(WETH).balanceOf(address(harness)), wethBefore);

        assertEq(IERC20(AERO).balanceOf(address(harness)), aeroBefore);

        assertEq(IERC20(USDC).balanceOf(SECOND_POOL), poolUsdcBefore);

        assertEq(IERC20(WETH).balanceOf(SECOND_POOL), poolWethBefore);

        assertEq(IERC20(USDC).allowance(address(harness), 0xcbBb8035cAc7D4B3Ca7aBb74cF7BdF900215Ce0D), 0);

        assertEq(IERC20(WETH).allowance(address(harness), 0x2626664c2603336E57B271c5C0b26F421741e481), 0);
    }
}
