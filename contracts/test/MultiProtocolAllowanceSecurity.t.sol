// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {AtomicMultiProtocolHarness} from "./helpers/multiprotocol/AtomicMultiProtocolHarness.sol";

import {ExtendedHistoricalFixtures as F} from "./helpers/multiprotocol/ExtendedHistoricalFixtures.sol";

import {SlipstreamRouterRegistry} from "./helpers/multiprotocol/SlipstreamRouterRegistry.sol";

contract MultiProtocolAllowanceSecurityTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address constant WETH = 0x4200000000000000000000000000000000000006;

    address constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    address constant UNI_ROUTER = 0x2626664c2603336E57B271c5C0b26F421741e481;

    address constant AERO_ROUTER = 0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43;

    uint256 constant HISTORICAL_BLOCK = 66961043;

    uint256 constant EXISTING_ALLOWANCE = 123;

    AtomicMultiProtocolHarness harness;

    struct Snapshot {
        uint256 usdc;
        uint256 weth;
        uint256 aero;
        uint256 nativeBalance;
        uint256[] poolInputBalances;
        uint256[] poolOutputBalances;
        uint256[] allowances;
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

        deal(USDC, address(harness), 100_000000);
        deal(WETH, address(harness), 0.1 ether);
        deal(AERO, address(harness), 10 ether);
        deal(address(harness), 1 ether);
    }

    function deadline() internal view returns (uint256) {
        return block.timestamp + 60;
    }

    function routerFor(T.Hop memory hop) internal pure returns (address) {
        if (hop.protocol == T.Protocol.UNISWAP_V3) {
            return UNI_ROUTER;
        }

        if (hop.protocol == T.Protocol.AERODROME) {
            return AERO_ROUTER;
        }

        return SlipstreamRouterRegistry.routerFor(hop.factory);
    }

    function snapshot(T.Plan memory p) internal view returns (Snapshot memory s) {
        address target = address(harness);

        s.usdc = IERC20(USDC).balanceOf(target);
        s.weth = IERC20(WETH).balanceOf(target);
        s.aero = IERC20(AERO).balanceOf(target);
        s.nativeBalance = target.balance;

        uint256 length = p.hops.length;

        s.poolInputBalances = new uint256[](length);
        s.poolOutputBalances = new uint256[](length);
        s.allowances = new uint256[](length);

        for (uint256 i; i < length; ++i) {
            T.Hop memory h = p.hops[i];

            s.poolInputBalances[i] = IERC20(h.tokenIn).balanceOf(h.pool);

            s.poolOutputBalances[i] = IERC20(h.tokenOut).balanceOf(h.pool);

            s.allowances[i] = IERC20(h.tokenIn).allowance(target, routerFor(h));
        }
    }

    function assertUnchanged(T.Plan memory p, Snapshot memory beforeState) internal view {
        Snapshot memory afterState = snapshot(p);

        assertEq(afterState.usdc, beforeState.usdc);
        assertEq(afterState.weth, beforeState.weth);
        assertEq(afterState.aero, beforeState.aero);

        assertEq(afterState.nativeBalance, beforeState.nativeBalance);

        for (uint256 i; i < p.hops.length; ++i) {
            assertEq(afterState.poolInputBalances[i], beforeState.poolInputBalances[i], "Pool input balance changed");

            assertEq(afterState.poolOutputBalances[i], beforeState.poolOutputBalances[i], "Pool output balance changed");

            assertEq(afterState.allowances[i], beforeState.allowances[i], "Original allowance changed");
        }
    }

    function injectAllowance(T.Hop memory h, uint256 amount) internal {
        address router = routerFor(h);

        vm.prank(address(harness));

        bool approved = IERC20(h.tokenIn).approve(router, amount);

        assertTrue(approved);

        assertEq(IERC20(h.tokenIn).allowance(address(harness), router), amount);
    }

    function assertAllowancesCleared(T.Plan memory p) internal view {
        for (uint256 i; i < p.hops.length; ++i) {
            T.Hop memory h = p.hops[i];

            assertEq(IERC20(h.tokenIn).allowance(address(harness), routerFor(h)), 0, "Residual allowance");
        }
    }

    function verifyRejection(T.Plan memory p, uint256 hopIndex, uint256 allowanceAmount) internal {
        injectAllowance(p.hops[hopIndex], allowanceAmount);

        Snapshot memory beforeState = snapshot(p);

        vm.expectRevert(bytes("Unexpected existing allowance"));

        harness.simulateCycle(p);

        assertUnchanged(p, beforeState);
    }

    function verifySuccess(T.Plan memory p) internal {
        uint256 beforeUsdc = IERC20(USDC).balanceOf(address(harness));

        uint256 beforeWeth = IERC20(WETH).balanceOf(address(harness));

        uint256 beforeAero = IERC20(AERO).balanceOf(address(harness));

        uint256 beforeNative = address(harness).balance;

        T.ReplayResult memory result = harness.simulateCycle(p);

        assertTrue(result.fullInputConsumed);
        assertTrue(result.quoteMatched);

        assertEq(result.amountIn, p.amountIn);

        assertEq(result.amountOut, p.expectedAmountOut);

        assertEq(IERC20(USDC).balanceOf(address(harness)), beforeUsdc - p.amountIn + result.amountOut);

        assertEq(IERC20(WETH).balanceOf(address(harness)), beforeWeth);

        assertEq(IERC20(AERO).balanceOf(address(harness)), beforeAero);

        assertEq(address(harness).balance, beforeNative);

        assertAllowancesCleared(p);
    }

    function testUniswapExistingAllowance() public {
        verifyRejection(F.uniswapToAerodrome(deadline()), 0, EXISTING_ALLOWANCE);
    }

    function testAerodromeExistingAllowance() public {
        verifyRejection(F.aerodromeToUniswap(deadline()), 0, EXISTING_ALLOWANCE);
    }

    function testSlipstreamInitialExistingAllowance() public {
        verifyRejection(F.slipstreamUniswapAerodrome(deadline()), 0, EXISTING_ALLOWANCE);
    }

    function testSlipstreamSecondExistingAllowance() public {
        verifyRejection(F.slipstreamToAerodrome(deadline()), 0, EXISTING_ALLOWANCE);
    }

    function testSlipstreamThirdExistingAllowance() public {
        verifyRejection(F.aerodromeToSlipstream(deadline()), 1, EXISTING_ALLOWANCE);
    }

    function testUniswapSecondHopRollback() public {
        verifyRejection(F.aerodromeToUniswap(deadline()), 1, EXISTING_ALLOWANCE);
    }

    function testAerodromeSecondHopRollback() public {
        verifyRejection(F.slipstreamToAerodrome(deadline()), 1, EXISTING_ALLOWANCE);
    }

    function testUniswapMiddleHopRollback() public {
        verifyRejection(F.slipstreamUniswapAerodrome(deadline()), 1, EXISTING_ALLOWANCE);
    }

    function testAerodromeThirdHopRollback() public {
        verifyRejection(F.slipstreamUniswapAerodrome(deadline()), 2, EXISTING_ALLOWANCE);
    }

    function testSlipstreamThirdHopRollback() public {
        verifyRejection(F.uniswapAerodromeSlipstream(deadline()), 2, EXISTING_ALLOWANCE);
    }

    function testMaximumExistingAllowance() public {
        verifyRejection(F.uniswapToAerodrome(deadline()), 0, type(uint256).max);
    }

    function testSingleUnitExistingAllowance() public {
        verifyRejection(F.slipstreamToAerodrome(deadline()), 0, 1);
    }

    function testRetryAfterAllowanceRemoved() public {
        T.Plan memory p = F.slipstreamToAerodrome(deadline());

        verifyRejection(p, 1, EXISTING_ALLOWANCE);

        injectAllowance(p.hops[1], 0);

        verifySuccess(p);
    }

    function testUniswapAerodromeCleanup() public {
        verifySuccess(F.uniswapToAerodrome(deadline()));
    }

    function testSlipstreamAerodromeCleanup() public {
        verifySuccess(F.slipstreamToAerodrome(deadline()));
    }

    function testThreeProtocolCleanup() public {
        verifySuccess(F.slipstreamUniswapAerodrome(deadline()));
    }

    function testReverseThreeProtocolCleanup() public {
        verifySuccess(F.uniswapAerodromeSlipstream(deadline()));
    }
}
