// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MultiProtocolAdversarialRouterTest} from "./MultiProtocolAdversarialRouter.t.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {ExtendedHistoricalFixtures as F} from "./helpers/multiprotocol/ExtendedHistoricalFixtures.sol";

import {ParameterizedAdversarialRouter as P} from "./mocks/ParameterizedAdversarialRouter.sol";

contract ParameterizedRouterIntegrationTest is MultiProtocolAdversarialRouterTest {
    // =========================================
    // HISTORICAL ROUTE SELECTION
    // =========================================

    function parameterizedPlan(uint256 seed) internal view returns (T.Plan memory) {
        uint256 choice = seed % 7;

        if (choice == 0) {
            return F.aerodromeToSlipstream(deadline());
        }

        if (choice == 1) {
            return F.aerodromeToUniswap(deadline());
        }

        if (choice == 2) {
            return F.slipstreamToAerodrome(deadline());
        }

        if (choice == 3) {
            return F.slipstreamUniswapAerodrome(deadline());
        }

        if (choice == 4) {
            return F.uniswapToAerodrome(deadline());
        }

        if (choice == 5) {
            return F.uniswapAerodromeSlipstream(deadline());
        }

        return F.uniswapToSlipstream(deadline());
    }

    function parameterizedTriangle(uint256 seed) internal view returns (T.Plan memory) {
        if (seed % 2 == 0) {
            return F.slipstreamUniswapAerodrome(deadline());
        }

        return F.uniswapAerodromeSlipstream(deadline());
    }

    function aerodromePlan(uint256 seed) internal view returns (T.Plan memory p, uint256 index) {
        if (seed % 3 == 0) {
            return (F.aerodromeToUniswap(deadline()), 0);
        }

        if (seed % 3 == 1) {
            return (F.uniswapAerodromeSlipstream(deadline()), 1);
        }

        return (F.slipstreamUniswapAerodrome(deadline()), 2);
    }

    // =========================================
    // PROTOCOL-SPECIFIC REVERT MESSAGES
    // =========================================

    function parameterizedPartialReason(T.Hop memory h) internal pure returns (string memory) {
        if (h.protocol == T.Protocol.SLIPSTREAM) {
            return "Incomplete input consumption";
        }

        return "Unexpected input spent";
    }

    function parameterizedMinimumReason(T.Hop memory h) internal pure returns (string memory) {
        if (h.protocol == T.Protocol.SLIPSTREAM) {
            return "Insufficient output";
        }

        return "Insufficient swap output";
    }

    // =========================================
    // PARAMETERIZED ROUTER INSTALLATION
    // =========================================

    function installParameterized(T.Hop memory h, P.Mode mode, uint256 discrepancy) internal returns (address router) {
        router = routerFor(h);

        P mock = new P(h.factory, mode, h.expectedAmountOut, discrepancy);

        vm.etch(router, address(mock).code);

        deal(h.tokenOut, router, h.expectedAmountOut * 10);

        P installed = P(payable(router));

        assertEq(installed.factory(), h.factory);

        assertEq(uint256(installed.mode()), uint256(mode));

        assertEq(installed.configuredOutput(), h.expectedAmountOut);

        assertEq(installed.discrepancy(), discrepancy);
    }

    // =========================================
    // REJECTION AND ATOMIC ROLLBACK
    // =========================================

    function rejectParameterized(T.Plan memory p, uint256 index, P.Mode mode, uint256 discrepancy, string memory reason)
        internal
    {
        installParameterized(p.hops[index], mode, discrepancy);

        Snapshot memory beforeState = snapshot(p);

        vm.expectRevert(bytes(reason));

        harness.simulateCycle(p);

        assertUnchanged(p, beforeState);
    }

    // =========================================
    // SUCCESSFUL EXECUTION ACCOUNTING
    // =========================================

    function assertSuccessfulParameterized(T.Plan memory p) internal {
        Snapshot memory beforeState = snapshot(p);

        T.ReplayResult memory r = harness.simulateCycle(p);

        assertTrue(r.fullInputConsumed);
        assertTrue(r.quoteMatched);

        assertEq(r.amountIn, p.amountIn);

        assertEq(r.amountOut, p.expectedAmountOut);

        assertEq(r.grossProfit, int256(p.expectedAmountOut) - int256(p.amountIn));

        assertGt(r.measuredGas, 0);

        Snapshot memory afterState = snapshot(p);

        assertEq(afterState.usdc, beforeState.usdc - p.amountIn + r.amountOut);

        assertEq(afterState.weth, beforeState.weth);

        assertEq(afterState.aero, beforeState.aero);

        assertEq(afterState.nativeBalance, beforeState.nativeBalance);

        assertEq(r.hops.length, p.hops.length);

        for (uint256 i; i < p.hops.length; ++i) {
            assertEq(afterState.allowances[i], 0);
            assertEq(afterState.usdcAllowances[i], 0);
            assertEq(afterState.wethAllowances[i], 0);
            assertEq(afterState.aeroAllowances[i], 0);

            assertTrue(r.hops[i].fullInputConsumed);

            assertEq(r.hops[i].pool, p.hops[i].pool);

            assertEq(r.hops[i].actualAmountIn, p.hops[i].expectedAmountIn);

            assertEq(r.hops[i].actualAmountOut, p.hops[i].expectedAmountOut);
        }
    }

    // =========================================
    // 1. VARIABLE PARTIAL INPUT
    // =========================================

    function testFuzzParameterizedPartialInput(uint256 routeSeed, uint256 hopSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        T.Hop memory h = p.hops[index];

        uint256 discrepancy = bound(discrepancySeed, 1, h.expectedAmountIn);

        rejectParameterized(p, index, P.Mode.PARTIAL_INPUT, discrepancy, parameterizedPartialReason(h));
    }

    // =========================================
    // 2. VARIABLE EXCESS INPUT
    // =========================================

    function testFuzzParameterizedExcessInput(uint256 routeSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        // All selected routes begin with USDC.
        // This gives a consistent ERC20 revert reason.

        uint256 discrepancy = bound(discrepancySeed, 1, p.hops[0].expectedAmountIn);

        rejectParameterized(p, 0, P.Mode.EXCESS_INPUT, discrepancy, "ERC20: transfer amount exceeds allowance");
    }

    // =========================================
    // 3. VARIABLE OVERREPORTED OUTPUT
    // =========================================

    function testFuzzParameterizedOverreport(uint256 routeSeed, uint256 hopSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        uint256 discrepancy = bound(discrepancySeed, 1, p.hops[index].expectedAmountOut);

        rejectParameterized(p, index, P.Mode.OVERREPORT_OUTPUT, discrepancy, "Router output mismatch");
    }

    // =========================================
    // 4. VARIABLE UNDERREPORTED OUTPUT
    // =========================================

    function testFuzzParameterizedUnderreport(uint256 routeSeed, uint256 hopSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        uint256 discrepancy = bound(discrepancySeed, 1, p.hops[index].expectedAmountOut);

        rejectParameterized(p, index, P.Mode.UNDERREPORT_OUTPUT, discrepancy, "Router output mismatch");
    }

    // =========================================
    // 5. VARIABLE MINIMUM OUTPUT VIOLATION
    // =========================================

    function testFuzzParameterizedBelowMinimum(uint256 routeSeed, uint256 hopSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        T.Hop memory h = p.hops[index];

        uint256 discrepancy = bound(discrepancySeed, 1, h.minAmountOut);

        rejectParameterized(p, index, P.Mode.BELOW_MINIMUM, discrepancy, parameterizedMinimumReason(h));
    }

    // =========================================
    // 6. MALFORMED AERODROME RESPONSE
    // =========================================

    function testFuzzParameterizedMalformed(uint256 routeSeed, uint256 lengthSeed) public {
        (T.Plan memory p, uint256 index) = aerodromePlan(routeSeed);

        uint256 responseLength = bound(lengthSeed, 0, 31);

        // Map onto 0..32 while excluding valid length 2.
        if (responseLength >= 2) {
            ++responseLength;
        }

        rejectParameterized(p, index, P.Mode.MALFORMED_RESPONSE, responseLength, "Invalid router response");
    }

    // =========================================
    // 7. INCORRECT REPORTED INPUT
    // =========================================

    function testFuzzParameterizedWrongInput(uint256 routeSeed, uint256 discrepancySeed) public {
        (T.Plan memory p, uint256 index) = aerodromePlan(routeSeed);

        uint256 discrepancy = bound(discrepancySeed, 1, p.hops[index].expectedAmountIn);

        rejectParameterized(p, index, P.Mode.WRONG_REPORTED_INPUT, discrepancy, "Router input mismatch");
    }

    // =========================================
    // 8. FORCED REVERT
    // =========================================

    function testFuzzParameterizedForcedRevert(uint256 routeSeed, uint256 hopSeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        rejectParameterized(p, index, P.Mode.FORCED_REVERT, 0, "Forced router failure");
    }

    // =========================================
    // 9. VALID PARAMETERIZED EXECUTION
    // =========================================

    function testFuzzParameterizedNormal(uint256 routeSeed, uint256 hopSeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        installParameterized(p.hops[index], P.Mode.NORMAL, 0);

        assertSuccessfulParameterized(p);
    }

    // =========================================
    // 10. SECOND-HOP ATOMIC ROLLBACK
    // =========================================

    function testFuzzParameterizedSecondHop(uint256 routeSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        T.Hop memory h = p.hops[1];

        uint256 discrepancy = bound(discrepancySeed, 1, h.expectedAmountIn);

        rejectParameterized(p, 1, P.Mode.PARTIAL_INPUT, discrepancy, parameterizedPartialReason(h));
    }

    // =========================================
    // 11. THIRD-HOP ATOMIC ROLLBACK
    // =========================================

    function testFuzzParameterizedThirdHop(uint256 routeSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedTriangle(routeSeed);

        uint256 discrepancy = bound(discrepancySeed, 1, p.hops[2].expectedAmountOut);

        rejectParameterized(p, 2, P.Mode.OVERREPORT_OUTPUT, discrepancy, "Router output mismatch");
    }

    // =========================================
    // 12. RETRY AFTER PARAMETERIZED FAILURE
    // =========================================

    function testFuzzParameterizedRetry(uint256 routeSeed, uint256 hopSeed, uint256 discrepancySeed) public {
        T.Plan memory p = parameterizedPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        T.Hop memory h = p.hops[index];

        address router = routerFor(h);

        bytes memory originalCode = router.code;

        assertGt(originalCode.length, 0);

        uint256 originalOutputBalance = IERC20(h.tokenOut).balanceOf(router);

        uint256 discrepancy = bound(discrepancySeed, 1, h.expectedAmountIn);

        rejectParameterized(p, index, P.Mode.PARTIAL_INPUT, discrepancy, parameterizedPartialReason(h));

        // Restore the real historical router.

        vm.etch(router, originalCode);

        deal(h.tokenOut, router, originalOutputBalance);

        assertEq(router.codehash, keccak256(originalCode));

        // Retry without changing the execution harness.

        assertSuccessfulParameterized(p);
    }
}
