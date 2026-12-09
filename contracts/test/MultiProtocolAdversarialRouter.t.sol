// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {ExtendedHistoricalFixtures as F} from "./helpers/multiprotocol/ExtendedHistoricalFixtures.sol";

import {AtomicMultiProtocolHarness} from "./helpers/multiprotocol/AtomicMultiProtocolHarness.sol";

import {SlipstreamRouterRegistry} from "./helpers/multiprotocol/SlipstreamRouterRegistry.sol";

import {AdversarialMultiProtocolRouter as M} from "./mocks/AdversarialMultiProtocolRouter.sol";

import {PoolStateFingerprint} from "./helpers/multiprotocol/PoolStateFingerprint.sol";

contract MultiProtocolAdversarialRouterTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address constant WETH = 0x4200000000000000000000000000000000000006;

    address constant AERO = 0x940181a94A35A4569E4529A3CDfB74e38FD98631;

    address constant UNI_ROUTER = 0x2626664c2603336E57B271c5C0b26F421741e481;

    address constant AERO_ROUTER = 0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43;

    uint256 constant HISTORICAL_BLOCK = 66961043;

    AtomicMultiProtocolHarness harness;

    struct Snapshot {
        uint256 usdc;
        uint256 weth;
        uint256 aero;
        uint256 nativeBalance;
        uint256[] poolInput;
        uint256[] poolOutput;
        uint256[] routerInput;
        uint256[] routerOutput;
        uint256[] allowances;
        uint256[] usdcAllowances;
        uint256[] wethAllowances;
        uint256[] aeroAllowances;
        bytes32[] poolFingerprints;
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

    function routerFor(T.Hop memory h) internal pure returns (address) {
        if (h.protocol == T.Protocol.UNISWAP_V3) {
            return UNI_ROUTER;
        }

        if (h.protocol == T.Protocol.AERODROME) {
            return AERO_ROUTER;
        }

        return SlipstreamRouterRegistry.routerFor(h.factory);
    }

    function installMock(T.Hop memory h, M.Mode mode) internal returns (address router) {
        router = routerFor(h);

        M mock = new M(h.factory, mode, h.expectedAmountOut);

        vm.etch(router, address(mock).code);

        // Fund the mock with real fork tokens.
        deal(h.tokenOut, router, h.expectedAmountOut * 10);

        assertEq(M(payable(router)).factory(), h.factory);

        assertEq(uint256(M(payable(router)).mode()), uint256(mode));
    }

    function snapshot(T.Plan memory p) internal view returns (Snapshot memory s) {
        address target = address(harness);

        s.usdc = IERC20(USDC).balanceOf(target);
        s.weth = IERC20(WETH).balanceOf(target);
        s.aero = IERC20(AERO).balanceOf(target);
        s.nativeBalance = target.balance;

        uint256 n = p.hops.length;

        s.poolInput = new uint256[](n);
        s.poolOutput = new uint256[](n);
        s.routerInput = new uint256[](n);
        s.routerOutput = new uint256[](n);
        s.allowances = new uint256[](n);
        s.usdcAllowances = new uint256[](n);
        s.wethAllowances = new uint256[](n);
        s.aeroAllowances = new uint256[](n);
        s.poolFingerprints = new bytes32[](n);

        for (uint256 i; i < n; ++i) {
            T.Hop memory h = p.hops[i];

            address router = routerFor(h);

            s.poolInput[i] = IERC20(h.tokenIn).balanceOf(h.pool);

            s.poolOutput[i] = IERC20(h.tokenOut).balanceOf(h.pool);

            s.routerInput[i] = IERC20(h.tokenIn).balanceOf(router);

            s.routerOutput[i] = IERC20(h.tokenOut).balanceOf(router);

            s.allowances[i] = IERC20(h.tokenIn).allowance(target, router);

            s.usdcAllowances[i] = IERC20(USDC).allowance(target, router);

            s.wethAllowances[i] = IERC20(WETH).allowance(target, router);

            s.aeroAllowances[i] = IERC20(AERO).allowance(target, router);

            s.poolFingerprints[i] = PoolStateFingerprint.fingerprint(h);
        }
    }

    function assertUnchanged(T.Plan memory p, Snapshot memory beforeState) internal view {
        Snapshot memory afterState = snapshot(p);

        assertEq(afterState.usdc, beforeState.usdc);
        assertEq(afterState.weth, beforeState.weth);
        assertEq(afterState.aero, beforeState.aero);

        assertEq(afterState.nativeBalance, beforeState.nativeBalance);

        for (uint256 i; i < p.hops.length; ++i) {
            assertEq(afterState.poolInput[i], beforeState.poolInput[i], "Pool input balance changed");

            assertEq(afterState.poolOutput[i], beforeState.poolOutput[i], "Pool output balance changed");

            assertEq(afterState.routerInput[i], beforeState.routerInput[i], "Router input balance changed");

            assertEq(afterState.routerOutput[i], beforeState.routerOutput[i], "Router output balance changed");

            assertEq(afterState.allowances[i], beforeState.allowances[i], "Allowance changed");

            assertEq(afterState.usdcAllowances[i], beforeState.usdcAllowances[i], "USDC allowance changed");

            assertEq(afterState.wethAllowances[i], beforeState.wethAllowances[i], "WETH allowance changed");

            assertEq(afterState.aeroAllowances[i], beforeState.aeroAllowances[i], "AERO allowance changed");

            assertEq(afterState.poolFingerprints[i], beforeState.poolFingerprints[i], "Internal pool state changed");
        }
    }

    function reject(T.Plan memory p, uint256 hopIndex, M.Mode mode, string memory reason) internal {
        installMock(p.hops[hopIndex], mode);

        Snapshot memory beforeState = snapshot(p);

        vm.expectRevert(bytes(reason));

        harness.simulateCycle(p);

        assertUnchanged(p, beforeState);
    }

    function rejectAny(T.Plan memory p, uint256 hopIndex, M.Mode mode) internal {
        installMock(p.hops[hopIndex], mode);

        Snapshot memory beforeState = snapshot(p);

        vm.expectRevert();

        harness.simulateCycle(p);

        assertUnchanged(p, beforeState);
    }

    function verifyNormal(T.Plan memory p, uint256 hopIndex) internal {
        installMock(p.hops[hopIndex], M.Mode.NORMAL);

        Snapshot memory beforeState = snapshot(p);

        T.ReplayResult memory r = harness.simulateCycle(p);

        assertTrue(r.fullInputConsumed);
        assertTrue(r.quoteMatched);

        assertEq(r.amountIn, p.amountIn);
        assertEq(r.amountOut, p.expectedAmountOut);

        assertEq(r.grossProfit, int256(p.expectedAmountOut) - int256(p.amountIn));

        Snapshot memory afterState = snapshot(p);

        assertEq(afterState.usdc, beforeState.usdc - p.amountIn + r.amountOut);

        assertEq(afterState.weth, beforeState.weth);
        assertEq(afterState.aero, beforeState.aero);

        assertEq(afterState.nativeBalance, beforeState.nativeBalance);

        for (uint256 i; i < p.hops.length; ++i) {
            assertEq(afterState.allowances[i], 0);
            assertEq(afterState.usdcAllowances[i], 0);
            assertEq(afterState.wethAllowances[i], 0);
            assertEq(afterState.aeroAllowances[i], 0);

            assertTrue(r.hops[i].fullInputConsumed);

            assertEq(r.hops[i].actualAmountIn, p.hops[i].expectedAmountIn);

            assertEq(r.hops[i].actualAmountOut, p.hops[i].expectedAmountOut);
        }
    }

    // =========================================
    // UNISWAP V3
    // =========================================

    function testUniswapHalfInput() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.HALF_INPUT, "Unexpected input spent");
    }

    function testUniswapZeroInput() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.ZERO_INPUT, "Unexpected input spent");
    }

    function testUniswapOneUnitShort() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.ONE_UNIT_SHORT, "Unexpected input spent");
    }

    function testUniswapExcessInput() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.EXCESS_INPUT, "ERC20: transfer amount exceeds allowance");
    }

    function testUniswapMissingOutput() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.NO_OUTPUT, "Router output mismatch");
    }

    function testUniswapOverreportedOutput() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.OVERREPORT_OUTPUT, "Router output mismatch");
    }

    function testUniswapUnderreportedOutput() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.UNDERREPORT_OUTPUT, "Router output mismatch");
    }

    function testUniswapBelowMinimum() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.BELOW_MINIMUM, "Insufficient swap output");
    }

    function testUniswapForcedRevert() public {
        reject(F.uniswapToAerodrome(deadline()), 0, M.Mode.FORCED_REVERT, "Forced router failure");
    }

    function testUniswapNormalResponse() public {
        verifyNormal(F.uniswapToAerodrome(deadline()), 0);
    }

    // =========================================
    // STANDARD AERODROME
    // =========================================

    function testAerodromeHalfInput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.HALF_INPUT, "Unexpected input spent");
    }

    function testAerodromeZeroInput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.ZERO_INPUT, "Unexpected input spent");
    }

    function testAerodromeOneUnitShort() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.ONE_UNIT_SHORT, "Unexpected input spent");
    }

    function testAerodromeExcessInput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.EXCESS_INPUT, "ERC20: transfer amount exceeds allowance");
    }

    function testAerodromeMissingOutput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.NO_OUTPUT, "Router output mismatch");
    }

    function testAerodromeOverreportedOutput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.OVERREPORT_OUTPUT, "Router output mismatch");
    }

    function testAerodromeUnderreportedOutput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.UNDERREPORT_OUTPUT, "Router output mismatch");
    }

    function testAerodromeBelowMinimum() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.BELOW_MINIMUM, "Insufficient swap output");
    }

    function testAerodromeMalformedResponse() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.MALFORMED_RESPONSE, "Invalid router response");
    }

    function testAerodromeWrongReportedInput() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.WRONG_REPORTED_INPUT, "Router input mismatch");
    }

    function testAerodromeForcedRevert() public {
        reject(F.aerodromeToUniswap(deadline()), 0, M.Mode.FORCED_REVERT, "Forced router failure");
    }

    function testAerodromeNormalResponse() public {
        verifyNormal(F.aerodromeToUniswap(deadline()), 0);
    }

    // =========================================
    // SLIPSTREAM
    // =========================================

    function testSlipstreamHalfInput() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.HALF_INPUT, "Incomplete input consumption");
    }

    function testSlipstreamZeroInput() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.ZERO_INPUT, "Incomplete input consumption");
    }

    function testSlipstreamOneUnitShort() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.ONE_UNIT_SHORT, "Incomplete input consumption");
    }

    function testSlipstreamExcessInput() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.EXCESS_INPUT, "ERC20: transfer amount exceeds allowance");
    }

    function testSlipstreamMissingOutput() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.NO_OUTPUT, "Router output mismatch");
    }

    function testSlipstreamOverreportedOutput() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.OVERREPORT_OUTPUT, "Router output mismatch");
    }

    function testSlipstreamUnderreportedOutput() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.UNDERREPORT_OUTPUT, "Router output mismatch");
    }

    function testSlipstreamBelowMinimum() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.BELOW_MINIMUM, "Insufficient output");
    }

    function testSlipstreamForcedRevert() public {
        reject(F.slipstreamToAerodrome(deadline()), 0, M.Mode.FORCED_REVERT, "Forced router failure");
    }

    function testSlipstreamSecondFactoryNormal() public {
        verifyNormal(F.slipstreamToAerodrome(deadline()), 0);
    }

    function testSlipstreamInitialFactoryNormal() public {
        verifyNormal(F.slipstreamUniswapAerodrome(deadline()), 0);
    }

    function testSlipstreamThirdFactoryNormal() public {
        verifyNormal(F.aerodromeToSlipstream(deadline()), 1);
    }

    // =========================================
    // MULTI-HOP ATOMIC ROLLBACK
    // =========================================

    function testUniswapSecondHopPartialRollback() public {
        reject(F.aerodromeToUniswap(deadline()), 1, M.Mode.HALF_INPUT, "Unexpected input spent");
    }

    function testAerodromeSecondHopPartialRollback() public {
        reject(F.slipstreamToAerodrome(deadline()), 1, M.Mode.HALF_INPUT, "Unexpected input spent");
    }

    function testSlipstreamSecondHopPartialRollback() public {
        reject(F.aerodromeToSlipstream(deadline()), 1, M.Mode.HALF_INPUT, "Incomplete input consumption");
    }

    function testAerodromeThirdHopFalseOutputRollback() public {
        reject(F.slipstreamUniswapAerodrome(deadline()), 2, M.Mode.OVERREPORT_OUTPUT, "Router output mismatch");
    }

    function testSlipstreamThirdHopFalseOutputRollback() public {
        reject(F.uniswapAerodromeSlipstream(deadline()), 2, M.Mode.OVERREPORT_OUTPUT, "Router output mismatch");
    }

    function testSlipstreamThirdHopPartialRollback() public {
        reject(F.uniswapAerodromeSlipstream(deadline()), 2, M.Mode.ONE_UNIT_SHORT, "Incomplete input consumption");
    }

    function testAerodromeThirdHopMalformedRollback() public {
        reject(F.slipstreamUniswapAerodrome(deadline()), 2, M.Mode.MALFORMED_RESPONSE, "Invalid router response");
    }

    function testSlipstreamThirdHopForcedRevertRollback() public {
        reject(F.uniswapAerodromeSlipstream(deadline()), 2, M.Mode.FORCED_REVERT, "Forced router failure");
    }

    function verifyRetryAfterFailure(T.Plan memory p, uint256 hopIndex) internal {
        address router = routerFor(p.hops[hopIndex]);

        bytes memory originalCode = router.code;

        assertGt(originalCode.length, 0);

        uint256 originalRouterOutputBalance = IERC20(p.hops[hopIndex].tokenOut).balanceOf(router);

        installMock(p.hops[hopIndex], M.Mode.FORCED_REVERT);

        Snapshot memory beforeState = snapshot(p);

        vm.expectRevert(bytes("Forced router failure"));

        harness.simulateCycle(p);

        assertUnchanged(p, beforeState);

        // Restore the real historical router.
        vm.etch(router, originalCode);

        // Undo artificial mock funding.
        deal(p.hops[hopIndex].tokenOut, router, originalRouterOutputBalance);

        assertEq(router.codehash, keccak256(originalCode));

        Snapshot memory retryBefore = snapshot(p);

        T.ReplayResult memory result = harness.simulateCycle(p);

        assertTrue(result.fullInputConsumed);
        assertTrue(result.quoteMatched);

        assertEq(result.amountOut, p.expectedAmountOut);

        assertEq(result.grossProfit, int256(p.expectedAmountOut) - int256(p.amountIn));

        Snapshot memory retryAfter = snapshot(p);

        assertEq(retryAfter.usdc, retryBefore.usdc - p.amountIn + result.amountOut);

        assertEq(retryAfter.weth, retryBefore.weth);

        assertEq(retryAfter.aero, retryBefore.aero);

        assertEq(retryAfter.nativeBalance, retryBefore.nativeBalance);

        for (uint256 i; i < p.hops.length; ++i) {
            assertEq(retryAfter.usdcAllowances[i], 0);

            assertEq(retryAfter.wethAllowances[i], 0);

            assertEq(retryAfter.aeroAllowances[i], 0);
        }
    }

    function testUniswapRetryAfterFailure() public {
        verifyRetryAfterFailure(F.uniswapToAerodrome(deadline()), 0);
    }

    function testAerodromeRetryAfterFailure() public {
        verifyRetryAfterFailure(F.slipstreamUniswapAerodrome(deadline()), 2);
    }

    function testSlipstreamRetryAfterFailure() public {
        verifyRetryAfterFailure(F.uniswapAerodromeSlipstream(deadline()), 2);
    }
}
