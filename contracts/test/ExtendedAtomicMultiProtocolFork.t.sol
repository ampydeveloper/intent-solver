// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {ExtendedHistoricalFixtures as F} from "./helpers/multiprotocol/ExtendedHistoricalFixtures.sol";

import {AtomicMultiProtocolHarness} from "./helpers/multiprotocol/AtomicMultiProtocolHarness.sol";

import {SlipstreamRouterRegistry} from "./helpers/multiprotocol/SlipstreamRouterRegistry.sol";

contract ExtendedAtomicMultiProtocolForkTest is Test {
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address internal constant WETH = 0x4200000000000000000000000000000000000006;

    address internal constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    address internal constant UNI_ROUTER = 0x2626664c2603336E57B271c5C0b26F421741e481;

    address internal constant AERO_ROUTER = 0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43;

    uint256 internal constant HISTORICAL_BLOCK = 66961043;

    bytes32 internal constant HISTORICAL_HASH = 0xa8287c9895da0cde05faa4855329c4d6414e5bbbfe633be7fd2c5b5829ebefa1;

    uint256 internal constant START_USDC = 100_000000;

    uint256 internal constant START_WETH = 0.1 ether;

    uint256 internal constant START_AERO = 10 ether;

    AtomicMultiProtocolHarness internal harness;

    struct PoolSnapshot {
        address pool;
        address tokenIn;
        address tokenOut;
        uint256 inputBalance;
        uint256 outputBalance;
    }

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

        deal(USDC, address(harness), START_USDC);

        deal(WETH, address(harness), START_WETH);

        deal(AERO, address(harness), START_AERO);

        vm.deal(address(harness), 0.01 ether);
    }

    function deadline() internal view returns (uint256) {
        return block.timestamp + 60;
    }

    function routerFor(T.Hop memory hop) internal view returns (address) {
        if (hop.protocol == T.Protocol.UNISWAP_V3) {
            return UNI_ROUTER;
        }

        if (hop.protocol == T.Protocol.AERODROME) {
            return AERO_ROUTER;
        }

        return SlipstreamRouterRegistry.routerFor(hop.factory);
    }

    function assertAllowancesCleared(T.Plan memory plan) internal view {
        for (uint256 i; i < plan.hops.length; ++i) {
            address router = routerFor(plan.hops[i]);

            assertEq(IERC20(USDC).allowance(address(harness), router), 0);

            assertEq(IERC20(WETH).allowance(address(harness), router), 0);

            assertEq(IERC20(AERO).allowance(address(harness), router), 0);
        }
    }

    function assertBalances(uint256 expectedUsdc) internal view {
        assertEq(IERC20(USDC).balanceOf(address(harness)), expectedUsdc);

        assertEq(IERC20(WETH).balanceOf(address(harness)), START_WETH);

        assertEq(IERC20(AERO).balanceOf(address(harness)), START_AERO);

        assertEq(address(harness).balance, 0.01 ether);
    }

    function verifyReplay(T.Plan memory plan, string memory candidate) internal {
        assertEq(plan.blockNumber, HISTORICAL_BLOCK);

        assertEq(plan.blockHash, HISTORICAL_HASH);

        assertEq(plan.amountIn, 1_000000);

        uint256 gasBefore = gasleft();

        T.ReplayResult memory result = harness.simulateCycle(plan);

        uint256 callGas = gasBefore - gasleft();

        assertEq(result.amountIn, plan.amountIn);

        assertEq(result.amountOut, plan.expectedAmountOut);

        assertEq(result.grossProfit, int256(plan.expectedAmountOut) - int256(plan.amountIn));

        assertLt(result.grossProfit, 0);

        assertTrue(result.fullInputConsumed);

        assertTrue(result.quoteMatched);

        assertEq(result.hops.length, plan.hops.length);

        for (uint256 i; i < plan.hops.length; ++i) {
            assertEq(result.hops[i].pool, plan.hops[i].pool);

            assertEq(result.hops[i].actualAmountIn, plan.hops[i].expectedAmountIn);

            assertEq(result.hops[i].actualAmountOut, plan.hops[i].expectedAmountOut);

            assertTrue(result.hops[i].fullInputConsumed);
        }

        assertBalances(START_USDC - plan.amountIn + result.amountOut);

        assertAllowancesCleared(plan);

        assertGt(result.measuredGas, 0);

        emit log_named_string("REPLAY_CANDIDATE", candidate);

        emit log_named_uint("REPLAY_BLOCK", block.number);

        emit log_named_uint("REPLAY_HOPS", plan.hops.length);

        emit log_named_uint("REPLAY_INPUT", result.amountIn);

        emit log_named_uint("REPLAY_EXPECTED_OUTPUT", plan.expectedAmountOut);

        emit log_named_uint("REPLAY_ACTUAL_OUTPUT", result.amountOut);

        emit log_named_int("REPLAY_GROSS", result.grossProfit);

        emit log_named_uint("REPLAY_INTERNAL_GAS", result.measuredGas);

        emit log_named_uint("REPLAY_CALL_GAS", callGas);
    }

    // -----------------------------------------
    // Historical two-hop and three-hop replays
    // -----------------------------------------

    function testAerodromeToSlipstream() public {
        verifyReplay(F.aerodromeToSlipstream(deadline()), "Aerodrome-Slipstream");
    }

    function testAerodromeToUniswap() public {
        verifyReplay(F.aerodromeToUniswap(deadline()), "Aerodrome-Uniswap");
    }

    function testSlipstreamToAerodrome() public {
        verifyReplay(F.slipstreamToAerodrome(deadline()), "Slipstream-Aerodrome");
    }

    function testUniswapToAerodrome() public {
        verifyReplay(F.uniswapToAerodrome(deadline()), "Uniswap-Aerodrome");
    }

    function testUniswapToSlipstream() public {
        verifyReplay(F.uniswapToSlipstream(deadline()), "Uniswap-Slipstream");
    }

    function testSlipstreamUniswapAerodrome() public {
        verifyReplay(F.slipstreamUniswapAerodrome(deadline()), "Slipstream-Uniswap-Aerodrome");
    }

    function testUniswapAerodromeSlipstream() public {
        verifyReplay(F.uniswapAerodromeSlipstream(deadline()), "Uniswap-Aerodrome-Slipstream");
    }

    // -----------------------------------------
    // Atomic rollback verification
    // -----------------------------------------

    function snapshotPools(T.Plan memory plan) internal view returns (PoolSnapshot[] memory snapshots) {
        snapshots = new PoolSnapshot[](plan.hops.length);

        for (uint256 i; i < plan.hops.length; ++i) {
            T.Hop memory hop = plan.hops[i];

            snapshots[i] = PoolSnapshot({
                pool: hop.pool,
                tokenIn: hop.tokenIn,
                tokenOut: hop.tokenOut,
                inputBalance: IERC20(hop.tokenIn).balanceOf(hop.pool),
                outputBalance: IERC20(hop.tokenOut).balanceOf(hop.pool)
            });
        }
    }

    function assertPoolSnapshots(PoolSnapshot[] memory snapshots) internal view {
        for (uint256 i; i < snapshots.length; ++i) {
            PoolSnapshot memory snapshot = snapshots[i];

            assertEq(IERC20(snapshot.tokenIn).balanceOf(snapshot.pool), snapshot.inputBalance);

            assertEq(IERC20(snapshot.tokenOut).balanceOf(snapshot.pool), snapshot.outputBalance);
        }
    }

    function verifyThirdHopRollback(T.Plan memory plan) internal {
        assertEq(plan.hops.length, 3);

        PoolSnapshot[] memory snapshots = snapshotPools(plan);

        // Preserve valid plan structure while making
        // the final historical output unattainable.

        plan.hops[2].expectedAmountOut += 1;

        plan.hops[2].minAmountOut = plan.hops[2].expectedAmountOut;

        plan.expectedAmountOut = plan.hops[2].expectedAmountOut;

        vm.expectRevert();

        harness.simulateCycle(plan);

        assertBalances(START_USDC);

        assertPoolSnapshots(snapshots);

        assertAllowancesCleared(plan);
    }

    function testAerodromeThirdHopRollback() public {
        verifyThirdHopRollback(F.slipstreamUniswapAerodrome(deadline()));
    }

    function testSlipstreamThirdHopRollback() public {
        verifyThirdHopRollback(F.uniswapAerodromeSlipstream(deadline()));
    }

    // -----------------------------------------
    // Invalid route and authorization tests
    // -----------------------------------------

    function testIncorrectStableConfiguration() public {
        T.Plan memory plan = F.aerodromeToUniswap(deadline());

        plan.hops[0].stable = false;

        vm.expectRevert("Aerodrome pool mismatch");

        harness.simulateCycle(plan);

        assertBalances(START_USDC);
    }

    function testIncorrectFactoryRejected() public {
        T.Plan memory plan = F.aerodromeToUniswap(deadline());

        plan.hops[0].factory = plan.hops[1].factory;

        vm.expectRevert("Pool factory mismatch");

        harness.simulateCycle(plan);

        assertBalances(START_USDC);
    }

    function testIncorrectPoolRejected() public {
        T.Plan memory plan = F.aerodromeToUniswap(deadline());

        plan.hops[0].pool = plan.hops[1].pool;

        vm.expectRevert("Pool factory mismatch");

        harness.simulateCycle(plan);

        assertBalances(START_USDC);
    }

    function testRepeatedIntermediateTokenRejected() public {
        T.Plan memory plan = F.uniswapAerodromeSlipstream(deadline());

        plan.hops[1].tokenOut = plan.hops[0].tokenOut;

        vm.expectRevert("Repeated intermediate token");

        harness.simulateCycle(plan);

        assertBalances(START_USDC);
    }

    function testUnauthorizedExtendedExecution() public {
        T.Plan memory plan = F.uniswapAerodromeSlipstream(deadline());

        vm.expectRevert("Unauthorized");

        vm.prank(address(0x1234));

        harness.simulateCycle(plan);

        assertBalances(START_USDC);
    }
}
