// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {StatefulAllowanceHandler} from "./StatefulAllowanceHandler.sol";
import {StatefulAccounting} from "./StatefulAccounting.sol";

import {MultiProtocolTypes as T} from "../multiprotocol/MultiProtocolTypes.sol";
import {ExtendedHistoricalFixtures as F} from "../multiprotocol/ExtendedHistoricalFixtures.sol";

import {ParameterizedAdversarialRouter as P} from "../../mocks/ParameterizedAdversarialRouter.sol";

contract StatefulRollbackHandler is StatefulAllowanceHandler {
    using StatefulAccounting for StatefulAccounting.Ledger;

    uint256 public adversarialRejections;
    uint256 public rollbackChecks;
    uint256 public adversarialRetries;

    uint256 public firstHopFailures;
    uint256 public secondHopFailures;
    uint256 public thirdHopFailures;

    uint256 public uniswapFailures;
    uint256 public aerodromeFailures;
    uint256 public slipstreamFailures;

    uint256 public zeroInputFailures;
    uint256 public repeatedFailureSequences;

    mapping(uint256 => uint256) public modeFailures;

    struct Fault {
        P.Mode mode;
        uint256 discrepancy;
        string reason;
    }

    // =========================================
    // PROTOCOL-SPECIFIC REVERT REASONS
    // =========================================

    function partialReason(T.Hop memory hop) internal pure returns (string memory) {
        if (hop.protocol == T.Protocol.SLIPSTREAM) {
            return "Incomplete input consumption";
        }

        return "Unexpected input spent";
    }

    function minimumReason(T.Hop memory hop) internal pure returns (string memory) {
        if (hop.protocol == T.Protocol.SLIPSTREAM) {
            return "Insufficient output";
        }

        return "Insufficient swap output";
    }

    // =========================================
    // ROUTE SELECTION
    // =========================================

    function selectAerodromePlan(uint256 seed) internal view returns (T.Plan memory plan, uint256 index) {
        uint256 deadline = block.timestamp + 60;

        if (seed % 3 == 0) {
            return (F.aerodromeToUniswap(deadline), 0);
        }

        if (seed % 3 == 1) {
            return (F.uniswapAerodromeSlipstream(deadline), 1);
        }

        return (F.slipstreamUniswapAerodrome(deadline), 2);
    }

    function selectTriangle(uint256 seed) internal view returns (T.Plan memory) {
        uint256 deadline = block.timestamp + 60;

        if (seed % 2 == 0) {
            return F.slipstreamUniswapAerodrome(deadline);
        }

        return F.uniswapAerodromeSlipstream(deadline);
    }

    // =========================================
    // PARAMETERIZED FAULT CONSTRUCTION
    // =========================================

    function buildFault(T.Hop memory hop, P.Mode mode, uint256 seed) internal pure returns (Fault memory fault) {
        fault.mode = mode;

        if (mode == P.Mode.PARTIAL_INPUT) {
            fault.discrepancy = bound(seed, 1, hop.expectedAmountIn);

            fault.reason = partialReason(hop);
        } else if (mode == P.Mode.EXCESS_INPUT) {
            require(hop.tokenIn == USDC, "USDC input required");

            fault.discrepancy = bound(seed, 1, hop.expectedAmountIn);

            fault.reason = "ERC20: transfer amount exceeds allowance";
        } else if (mode == P.Mode.OVERREPORT_OUTPUT || mode == P.Mode.UNDERREPORT_OUTPUT) {
            fault.discrepancy = bound(seed, 1, hop.expectedAmountOut);

            fault.reason = "Router output mismatch";
        } else if (mode == P.Mode.BELOW_MINIMUM) {
            fault.discrepancy = bound(seed, 1, hop.minAmountOut);

            fault.reason = minimumReason(hop);
        } else if (mode == P.Mode.MALFORMED_RESPONSE) {
            require(hop.protocol == T.Protocol.AERODROME, "Aerodrome required");

            fault.discrepancy = bound(seed, 0, 31);

            if (fault.discrepancy >= 2) {
                fault.discrepancy++;
            }

            fault.reason = "Invalid router response";
        } else if (mode == P.Mode.WRONG_REPORTED_INPUT) {
            require(hop.protocol == T.Protocol.AERODROME, "Aerodrome required");

            fault.discrepancy = bound(seed, 1, hop.expectedAmountIn);

            fault.reason = "Router input mismatch";
        } else if (mode == P.Mode.FORCED_REVERT) {
            fault.discrepancy = 0;
            fault.reason = "Forced router failure";
        } else {
            revert("Unsupported fault");
        }
    }

    // =========================================
    // ADVERSARIAL ROUTER INSTALLATION
    // =========================================

    function installFault(T.Hop memory hop, Fault memory fault) internal {
        address router = routerFor(hop);

        P mock = new P(hop.factory, fault.mode, hop.expectedAmountOut, fault.discrepancy);

        vm.etch(router, address(mock).code);

        uint256 available = IERC20(hop.tokenOut).balanceOf(router);

        if (available < hop.expectedAmountOut) {
            deal(hop.tokenOut, router, hop.expectedAmountOut * 10);
        }

        P installed = P(payable(router));

        assertEq(installed.factory(), hop.factory);

        assertEq(uint256(installed.mode()), uint256(fault.mode));

        assertEq(installed.configuredOutput(), hop.expectedAmountOut);

        assertEq(installed.discrepancy(), fault.discrepancy);
    }

    // =========================================
    // EXTENDED STATE FINGERPRINT
    // =========================================

    function rollbackFingerprint(T.Plan memory plan) internal view returns (bytes32 digest) {
        digest = stateFingerprint(plan);

        for (uint256 i; i < routers.length; ++i) {
            address router = routers[i];

            digest = keccak256(abi.encode(digest, router, router.codehash, router.balance));
        }

        digest = keccak256(
            abi.encode(
                digest,
                IERC20(USDC).totalSupply(),
                IERC20(WETH).totalSupply(),
                IERC20(AERO).totalSupply(),
                address(harness).codehash
            )
        );
    }

    // =========================================
    // FAILURE ACCOUNTING
    // =========================================

    function recordAdversarialFailure(T.Hop memory hop, uint256 index, Fault memory fault) internal {
        adversarialRejections++;
        rollbackChecks++;

        modeFailures[uint256(fault.mode)]++;

        if (index == 0) {
            firstHopFailures++;
        } else if (index == 1) {
            secondHopFailures++;
        } else {
            thirdHopFailures++;
        }

        if (hop.protocol == T.Protocol.UNISWAP_V3) {
            uniswapFailures++;
        } else if (hop.protocol == T.Protocol.AERODROME) {
            aerodromeFailures++;
        } else {
            slipstreamFailures++;
        }

        if (fault.mode == P.Mode.PARTIAL_INPUT && fault.discrepancy == hop.expectedAmountIn) {
            zeroInputFailures++;
        }
    }

    // =========================================
    // EXACT REVERT AND ROLLBACK VERIFICATION
    // =========================================

    function verifyFault(T.Plan memory plan, uint256 index, Fault memory fault) internal {
        // Remove only allowances that would prevent
        // the selected router fault from being reached.
        clearRouteAllowances(plan);

        assertFalse(routeContaminated(plan));

        configureRouters(plan, false, 0);

        installFault(plan.hops[index], fault);

        assertAllowanceModel();

        uint256 beforeBalance = capital();

        bytes32 beforeState = rollbackFingerprint(plan);

        (bool success, bytes memory returnData) = address(harness).call(abi.encodeCall(harness.simulateCycle, (plan)));

        assertFalse(success, "Adversarial route unexpectedly succeeded");

        bytes memory expectedRevert = abi.encodeWithSignature("Error(string)", fault.reason);

        assertEq(keccak256(returnData), keccak256(expectedRevert), "Unexpected adversarial revert reason");

        assertEq(rollbackFingerprint(plan), beforeState, "Adversarial execution changed monitored state");

        ledger.recordFailure(beforeBalance, capital());

        failedCalls++;

        recordAdversarialFailure(plan.hops[index], index, fault);

        assertPreservedBalances();
        assertAllowanceModel();

        assertEq(capital(), ledger.expectedCapital());
    }

    // =========================================
    // GENERAL ADVERSARIAL ACTION
    // =========================================

    function attemptAdversarial(uint256 routeSeed, uint256 hopSeed, uint256 modeSeed, uint256 discrepancySeed)
        external
    {
        P.Mode mode = P.Mode(1 + modeSeed % 8);

        T.Plan memory plan;
        uint256 index;

        if (mode == P.Mode.MALFORMED_RESPONSE || mode == P.Mode.WRONG_REPORTED_INPUT) {
            (plan, index) = selectAerodromePlan(routeSeed);
        } else {
            plan = selectPlan(routeSeed);

            index = hopSeed % plan.hops.length;

            if (mode == P.Mode.EXCESS_INPUT) {
                index = 0;
            }
        }

        Fault memory fault = buildFault(plan.hops[index], mode, discrepancySeed);

        verifyFault(plan, index, fault);
    }

    // =========================================
    // ZERO INPUT CONSUMPTION
    // =========================================

    function attemptZeroInput(uint256 routeSeed, uint256 hopSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 index = hopSeed % plan.hops.length;

        Fault memory fault = Fault({
            mode: P.Mode.PARTIAL_INPUT,
            discrepancy: plan.hops[index].expectedAmountIn,
            reason: partialReason(plan.hops[index])
        });

        verifyFault(plan, index, fault);
    }

    // =========================================
    // SECOND-HOP ROLLBACK
    // =========================================

    function attemptSecondHopFailure(uint256 routeSeed, uint256 discrepancySeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        Fault memory fault = buildFault(plan.hops[1], P.Mode.PARTIAL_INPUT, discrepancySeed);

        verifyFault(plan, 1, fault);
    }

    // =========================================
    // THIRD-HOP ROLLBACK
    // =========================================

    function attemptThirdHopFailure(uint256 routeSeed, uint256 discrepancySeed) external {
        T.Plan memory plan = selectTriangle(routeSeed);

        Fault memory fault = buildFault(plan.hops[2], P.Mode.OVERREPORT_OUTPUT, discrepancySeed);

        verifyFault(plan, 2, fault);
    }

    // =========================================
    // ADVERSARIAL FAILURE AND RECOVERY
    // =========================================

    function adversarialRejectAndRetry(uint256 routeSeed, uint256 hopSeed, uint256 discrepancySeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        setFinalOutput(plan, plan.amountIn);

        uint256 index = hopSeed % plan.hops.length;

        Fault memory fault = buildFault(plan.hops[index], P.Mode.PARTIAL_INPUT, discrepancySeed);

        uint256 beforeBalance = capital();

        verifyFault(plan, index, fault);

        verifyAllowedExecution(plan);

        adversarialRetries++;

        assertEq(capital(), beforeBalance, "Break-even recovery changed capital");

        assertAllowanceModel();
    }

    // =========================================
    // REPEATED FAILURE SEQUENCE
    // =========================================

    function repeatedFailures(uint256 routeSeed, uint256 hopSeed, uint256 countSeed) external {
        T.Plan memory plan = selectPlan(routeSeed);

        uint256 index = hopSeed % plan.hops.length;

        uint256 count = bound(countSeed, 2, 4);

        uint256 beforeBalance = capital();

        Fault memory fault = buildFault(plan.hops[index], P.Mode.FORCED_REVERT, 0);

        for (uint256 i; i < count; ++i) {
            verifyFault(plan, index, fault);

            assertEq(capital(), beforeBalance);
        }

        repeatedFailureSequences++;

        assertAllowanceModel();
    }

    // =========================================
    // AGGREGATE SECURITY COUNTERS
    // =========================================

    function totalModeFailures() external view returns (uint256 count) {
        for (uint256 i = 1; i <= 8; ++i) {
            count += modeFailures[i];
        }
    }
}
